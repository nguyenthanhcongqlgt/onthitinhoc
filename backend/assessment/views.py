from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from django.shortcuts import get_object_or_404
from django.utils import timezone
from authentication.models import User
from exams.models import Exam, Question
from exams.services import ExamSecurityService
from .models import ExamSession, StudentAnswer, ViolationLog, ExamBroadcast, ProctorActionLog
from .matrix_engine import ScoringMatrixEngine
from .serializers import (
    ExamSessionSerializer,
    ExamSessionDetailSerializer,
    ViolationLogSerializer
)


def _extract_draft_submissions(session):
    draft = session.draft_answers or {}
    p1_dict = draft.get('part1', {}) or {}
    p2_dict = draft.get('part2', {}) or {}
    part1_submissions = [
        {'question_id': int(qid), 'selected_option_id': opt_id}
        for qid, opt_id in p1_dict.items()
    ]
    part2_submissions = [
        {'question_id': int(qid), 'sub_answers': sub}
        for qid, sub in p2_dict.items()
    ]
    return part1_submissions, part2_submissions


def _resolve_submission_branch(session, part2_submissions, requested_branch=None):
    if (
        session.exam.branch_mode == Exam.BranchMode.BOTH
        or session.selected_branch == ExamSession.BranchSelected.BOTH
        or requested_branch == ExamSession.BranchSelected.BOTH
    ):
        return ExamSession.BranchSelected.BOTH

    if session.selected_branch in (ExamSession.BranchSelected.CS, ExamSession.BranchSelected.ICT):
        return session.selected_branch

    if requested_branch in (ExamSession.BranchSelected.CS, ExamSession.BranchSelected.ICT):
        return requested_branch

    # Infer only if student actually answered a CS or ICT question; otherwise keep NONE
    answered_q_ids = [
        item.get('question_id')
        for item in (part2_submissions or [])
        if item.get('question_id') is not None
        and isinstance(item.get('sub_answers'), dict)
        and any(v is not None for v in item['sub_answers'].values())
    ]
    if answered_q_ids:
        branch_set = set(
            session.exam.questions.filter(
                id__in=answered_q_ids,
                part_type=Question.PartType.PART_II,
                branch__in=[Question.Branch.CS, Question.Branch.ICT],
            ).values_list('branch', flat=True)
        )
        if branch_set == {Question.Branch.CS}:
            return ExamSession.BranchSelected.CS
        if branch_set == {Question.Branch.ICT}:
            return ExamSession.BranchSelected.ICT
        if len(branch_set) > 1:
            return ExamSession.BranchSelected.BOTH

    return ExamSession.BranchSelected.NONE

class ExamLobbyView(APIView):
    """
    Phòng chờ trực tuyến (Pre-Exam Lobby):
    Trả về thông tin thí sinh, cấu trúc đề thi, đồng hồ đếm ngược tới giờ mở đề
    và trạng thái phiên thi đang dở (KHÔNG tạo ExamSession mới).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, exam_id):
        from exams.access_policy import is_student_eligible_for_exam, get_active_sitting_assignment

        exam = get_object_or_404(Exam.objects.select_related('creator'), id=exam_id, is_active=True)
        user = request.user
        now = timezone.now()

        active_assign = get_active_sitting_assignment(user, exam) if user.role == User.Role.STUDENT else None
        active_sitting = active_assign.sitting if active_assign else None

        eff_start = active_sitting.start_time if active_sitting else exam.assigned_start_time
        eff_end = active_sitting.end_time if active_sitting else exam.assigned_end_time
        eff_max_attempts = active_sitting.max_attempts if active_sitting else exam.max_attempts
        eff_allow_run_code = active_sitting.allow_run_code if active_sitting else exam.allow_run_code
        eff_result_release_at = active_sitting.result_release_at if active_sitting else exam.result_release_at

        in_prog_session = ExamSession.objects.filter(
            student=user,
            exam=exam,
            status=ExamSession.Status.IN_PROGRESS
        ).first()
        completed_attempts = ExamSession.objects.filter(
            student=user,
            exam=exam,
            status__in=[ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]
        ).count()

        if user.role == User.Role.STUDENT:
            eligible, reason = is_student_eligible_for_exam(user, exam)
            if not eligible and not in_prog_session:
                return Response({"detail": reason}, status=status.HTTP_403_FORBIDDEN)

            if eff_end and now > eff_end and not in_prog_session:
                end_str = eff_end.strftime('%H:%M ngày %d/%m/%Y')
                return Response({
                    "detail": f"Đã quá hạn làm bài! Hạn chót nộp bài thi này là {end_str}.",
                    "assigned_end_time": eff_end,
                    "is_expired": True
                }, status=status.HTTP_403_FORBIDDEN)

        is_open_now = True
        seconds_until_open = 0
        if user.role == User.Role.STUDENT and eff_start and now < eff_start:
            is_open_now = False
            seconds_until_open = max(0, int((eff_start - now).total_seconds()))

        q_counts = {
            'part1': exam.questions.filter(part_type=Question.PartType.PART_I).count(),
            'part2_common': exam.questions.filter(part_type=Question.PartType.PART_II, branch=Question.Branch.COMMON).count(),
            'part2_cs': exam.questions.filter(part_type=Question.PartType.PART_II, branch=Question.Branch.CS).count(),
            'part2_ict': exam.questions.filter(part_type=Question.PartType.PART_II, branch=Question.Branch.ICT).count(),
        }

        return Response({
            "server_time": now.isoformat(),
            "is_open_now": is_open_now,
            "seconds_until_open": seconds_until_open,
            "existing_in_progress_session_id": in_prog_session.id if in_prog_session else None,
            "completed_attempts": completed_attempts,
            "max_attempts": eff_max_attempts,
            "sitting": (
                {
                    "id": active_sitting.id,
                    "name": active_sitting.name,
                    "room_code": active_sitting.room_code,
                }
                if active_sitting
                else None
            ),
            "exam": {
                "id": exam.id,
                "title": exam.title,
                "description": exam.description,
                "exam_type": exam.exam_type,
                "exam_scope": active_sitting.sitting_scope if active_sitting else exam.exam_scope,
                "duration_minutes": exam.duration_minutes,
                "branch_mode": exam.branch_mode,
                "max_tab_violations": exam.max_tab_violations,
                "allow_run_code": eff_allow_run_code,
                "assigned_start_time": eff_start.isoformat() if eff_start else None,
                "assigned_end_time": eff_end.isoformat() if eff_end else None,
                "result_release_at": eff_result_release_at.isoformat() if eff_result_release_at else None,
                "total_points": float(exam.total_points),
                "part1_total_points": float(exam.part1_total_points),
                "part2_total_points": float(exam.part2_total_points),
                "questions_count": q_counts,
            },
            "student": {
                "id": user.id,
                "username": user.username,
                "full_name": user.full_name or user.username,
                "school": user.school or '',
                "province": user.province or '',
                "class_name": user.class_name or '',
                "student_id": user.student_id or '',
            }
        })


class StartExamSessionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, exam_id):
        from exams.access_policy import is_student_eligible_for_exam, get_active_sitting_assignment

        exam = get_object_or_404(Exam.objects.select_related('creator'), id=exam_id, is_active=True)
        student = request.user

        active_assign = get_active_sitting_assignment(student, exam) if student.role == User.Role.STUDENT else None
        active_sitting = active_assign.sitting if active_assign else None
        eff_start = active_sitting.start_time if active_sitting else exam.assigned_start_time
        eff_end = active_sitting.end_time if active_sitting else exam.assigned_end_time
        eff_max_attempts = active_sitting.max_attempts if active_sitting else exam.max_attempts

        # Check existing in-progress session
        session = ExamSession.objects.filter(
            student=student,
            exam=exam,
            status=ExamSession.Status.IN_PROGRESS
        ).first()

        # Multi-school, classroom & schedule eligibility check
        if student.role == User.Role.STUDENT:
            eligible, reason = is_student_eligible_for_exam(student, exam)
            if not eligible and not session:
                return Response({"detail": reason}, status=status.HTTP_403_FORBIDDEN)

            now = timezone.now()
            if eff_start and now < eff_start and not session:
                start_str = eff_start.strftime('%H:%M ngày %d/%m/%Y')
                return Response({
                    "detail": f"Chưa đến giờ làm bài! Đề thi sẽ mở lúc {start_str}.",
                    "assigned_start_time": eff_start,
                    "is_not_started_yet": True
                }, status=status.HTTP_403_FORBIDDEN)

            if eff_end and now > eff_end and not session:
                end_str = eff_end.strftime('%H:%M ngày %d/%m/%Y')
                return Response({
                    "detail": f"Đã quá hạn làm bài! Hạn chót nộp bài thi này là {end_str}.",
                    "assigned_end_time": eff_end,
                    "is_expired": True
                }, status=status.HTTP_403_FORBIDDEN)

        if not session:
            # Check max_attempts limit
            completed_count = ExamSession.objects.filter(
                student=student,
                exam=exam,
                status__in=[ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]
            ).count()

            if eff_max_attempts > 0 and completed_count >= eff_max_attempts:
                last_session = ExamSession.objects.filter(
                    student=student, exam=exam,
                    status__in=[ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]
                ).order_by('-submit_time').first()
                return Response({
                    "detail": f"Bạn đã sử dụng hết {eff_max_attempts} lượt làm bài cho đề thi này.",
                    "session_id": last_session.id if last_session else None,
                    "is_completed": True,
                    "attempts_used": completed_count,
                    "max_attempts": eff_max_attempts
                }, status=status.HTTP_400_BAD_REQUEST)

            # Create new session
            session = ExamSession.objects.create(
                student=student,
                exam=exam,
                selected_branch=ExamSession.BranchSelected.BOTH if exam.branch_mode == Exam.BranchMode.BOTH else ExamSession.BranchSelected.NONE,
                status=ExamSession.Status.IN_PROGRESS,
                last_activity_at=timezone.now(),
            )
        else:
            update_fields = ['last_activity_at']
            session.last_activity_at = timezone.now()
            if exam.branch_mode == Exam.BranchMode.BOTH and session.selected_branch != ExamSession.BranchSelected.BOTH:
                session.selected_branch = ExamSession.BranchSelected.BOTH
                update_fields.append('selected_branch')
            session.save(update_fields=update_fields)

        # Prepare secure zero-trust payload
        payload = ExamSecurityService.prepare_exam_payload_for_student(
            exam=exam,
            session_id=session.id,
            user_id=student.id
        )

        from exams.models import SittingAssignment
        has_sitting = SittingAssignment.objects.filter(student=student, exam=exam).exists()

        return Response({
            'session_id': session.id,
            'start_time': session.start_time,
            'server_time': timezone.now(),
            'extra_time_minutes': session.extra_time_minutes,
            'selected_branch': session.selected_branch,
            'violation_count': session.violation_count,
            'max_tab_violations': exam.max_tab_violations,
            'has_sitting': has_sitting,
            'data': payload
        })


class SelectBranchView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, session_id):
        session = get_object_or_404(
            ExamSession,
            id=session_id,
            student=request.user,
            status=ExamSession.Status.IN_PROGRESS
        )

        if session.exam.branch_mode == Exam.BranchMode.BOTH:
            return Response(
                {"detail": "Đề thi này được cấu hình làm cả hai chuyên đề CS và ICT, không cần chọn nhánh riêng."},
                status=status.HTTP_400_BAD_REQUEST
            )

        branch = request.data.get('branch', '').upper()
        if branch not in [Question.Branch.CS, Question.Branch.ICT]:
            return Response(
                {"detail": "Vui lòng chọn nhánh hợp lệ (CS hoặc ICT)."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if session.selected_branch != ExamSession.BranchSelected.NONE and session.selected_branch != branch:
            return Response(
                {"detail": f"Bạn đã chọn và khóa cứng nhánh {session.get_selected_branch_display()}. Không thể thay đổi!"},
                status=status.HTTP_400_BAD_REQUEST
            )

        session.selected_branch = branch
        session.last_activity_at = timezone.now()
        session.save(update_fields=['selected_branch', 'last_activity_at'])
        return Response({
            "message": f"Đã khóa lựa chọn nhánh {session.get_selected_branch_display()} thành công.",
            "selected_branch": session.selected_branch
        })


class LogViolationView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, session_id):
        session = get_object_or_404(ExamSession, id=session_id, student=request.user)

        if session.status != ExamSession.Status.IN_PROGRESS:
            return Response({"detail": "Phiên làm bài đã kết thúc hoặc đã bị khóa."}, status=status.HTTP_400_BAD_REQUEST)

        v_type = request.data.get('violation_type', ViolationLog.ViolationType.TAB_SWITCH)
        details = request.data.get('details', '')

        session.violation_count += 1
        session.last_activity_at = timezone.now()
        v_num = session.violation_count

        # Save violation log
        ViolationLog.objects.create(
            session=session,
            violation_type=v_type,
            violation_number=v_num,
            details=details
        )

        is_auto_locked = False
        if session.violation_count >= session.exam.max_tab_violations:
            session.status = ExamSession.Status.LOCKED_VIOLATION
            session.is_locked = True
            session.lock_reason = f"Vi phạm chuyển tab / cửa sổ quá {session.exam.max_tab_violations} lần quy định."
            session.submit_time = timezone.now()
            session.submission_type = ExamSession.SubmissionType.AUTO_VIOLATION
            session.save()
            is_auto_locked = True

            # Perform auto-grading on whatever was submitted (fallback to draft_answers)
            part1_submissions = request.data.get('part1_answers', [])
            part2_submissions = request.data.get('part2_answers', [])
            if not part1_submissions and not part2_submissions and session.draft_answers:
                part1_submissions, part2_submissions = _extract_draft_submissions(session)
            selected_branch = _resolve_submission_branch(session, part2_submissions)
            ScoringMatrixEngine.grade_exam_session(
                session=session,
                part1_submissions=part1_submissions,
                part2_submissions=part2_submissions,
                selected_branch=selected_branch
            )
        else:
            session.save()

        return Response({
            "violation_count": session.violation_count,
            "max_allowed": session.exam.max_tab_violations,
            "is_auto_locked": is_auto_locked,
            "message": f"Cảnh báo vi phạm #{session.violation_count}/{session.exam.max_tab_violations}."
        })


class SubmitExamView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, session_id):
        session = get_object_or_404(ExamSession, id=session_id, student=request.user)

        if session.status in [ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]:
            return Response({"detail": "Bài thi đã được nộp trước đó."}, status=status.HTTP_400_BAD_REQUEST)

        # Anti-Cheat: Time Manipulation Check
        from datetime import timedelta
        duration = getattr(session.exam, 'duration_minutes', 50) or 50
        max_duration = timedelta(minutes=duration + session.extra_time_minutes)
        grace_period = timedelta(minutes=3) # Allow 3 minutes for network latency
        
        now = timezone.now()
        if now > session.start_time + max_duration + grace_period:
            # Chấm tự động từ bản nháp để thí sinh không bị mất bài khi rớt mạng cuối giờ
            if session.draft_answers:
                p1_sub, p2_sub = _extract_draft_submissions(session)
                timeout_branch = _resolve_submission_branch(session, p2_sub)
                ScoringMatrixEngine.grade_exam_session(
                    session=session,
                    part1_submissions=p1_sub,
                    part2_submissions=p2_sub,
                    selected_branch=timeout_branch
                )
            session.status = ExamSession.Status.LOCKED_VIOLATION
            session.is_locked = True
            session.lock_reason = "Quá thời gian làm bài quy định (Hệ thống tự động thu bài từ bản nháp)."
            session.submit_time = now
            session.submission_type = ExamSession.SubmissionType.AUTO_TIMEOUT
            session.save()
            return Response({"detail": "Đã quá thời gian làm bài cho phép. Hệ thống đã khóa và ghi nhận bài từ bản nháp gần nhất."}, status=status.HTTP_403_FORBIDDEN)

        part1_submissions = request.data.get('part1_answers', [])
        part2_submissions = request.data.get('part2_answers', [])
        if not part1_submissions and not part2_submissions and session.draft_answers:
            part1_submissions, part2_submissions = _extract_draft_submissions(session)
        selected_branch = _resolve_submission_branch(
            session,
            part2_submissions,
            requested_branch=request.data.get('selected_branch'),
        )

        # Grade session
        results = ScoringMatrixEngine.grade_exam_session(
            session=session,
            part1_submissions=part1_submissions,
            part2_submissions=part2_submissions,
            selected_branch=selected_branch
        )

        is_auto = bool(request.data.get('is_auto_submit')) or str(request.data.get('submission_type', '')).upper() == 'AUTO_TIMEOUT'
        session.status = ExamSession.Status.SUBMITTED
        session.submit_time = timezone.now()
        session.submission_type = ExamSession.SubmissionType.AUTO_TIMEOUT if is_auto else ExamSession.SubmissionType.MANUAL
        session.save()

        from exams.access_policy import are_results_released_for_student
        is_student = request.user.role == User.Role.STUDENT and not request.user.is_superuser
        score_released, _, eff_release_at = are_results_released_for_student(session.exam, session.student)
        visible_results = results if (not is_student or score_released) else None

        return Response({
            "message": "Nộp bài thi thành công!",
            "session_id": session.id,
            "results": visible_results,
            "results_released": score_released,
            "result_release_at": eff_release_at.isoformat() if eff_release_at else None,
        })


class ExamSessionListView(generics.ListAPIView):
    serializer_class = ExamSessionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.role == User.Role.ADMIN or user.is_superuser:
            qs = ExamSession.objects.all()
        elif user.role == User.Role.TEACHER:
            from django.db.models import Q
            from exams.models import ExamSitting
            from exams.access_policy import normalize_school_key
            u_sk = normalize_school_key(user.school or 'THPT Quất Lâm')
            inter_exam_ids = [
                eid for eid, ps in Exam.objects.filter(exam_scope=Exam.ExamScope.INTER_SCHOOL).values_list('id', 'participating_schools')
                if not ps or any(normalize_school_key(s) == u_sk for s in ps)
            ]
            inter_sitting_ids = [
                sid for sid, ps in ExamSitting.objects.filter(sitting_scope=Exam.ExamScope.INTER_SCHOOL).values_list('id', 'participating_schools')
                if not ps or any(normalize_school_key(s) == u_sk for s in ps)
            ]
            qs = ExamSession.objects.filter(
                Q(exam__creator=user) |
                Q(exam__shared_teachers=user) |
                Q(exam__is_shared_with_all_teachers=True) |
                Q(exam__sittings__creator=user) |
                Q(exam__sittings__participating_teachers=user) |
                Q(exam__sittings__id__in=inter_sitting_ids) |
                Q(exam_id__in=inter_exam_ids)
            ).distinct()
        else:
            qs = ExamSession.objects.filter(student=user)
            
        exam_id = self.request.query_params.get('exam_id')
        if exam_id:
            qs = qs.filter(exam_id=exam_id)

        qs = qs.select_related('student', 'exam').defer(
            'draft_answers',
            'exam__description',
            'exam__part2_matrix_rules',
            'exam__assigned_classes',
            'exam__allowed_classes',
            'student__password',
        )

        limit_param = self.request.query_params.get('limit')
        if limit_param:
            try:
                limit = max(1, min(int(limit_param), 2000))
                qs = qs[:limit]
            except (TypeError, ValueError):
                pass

        return qs


class ExamSessionDetailView(generics.RetrieveAPIView):
    serializer_class = ExamSessionDetailSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.role == User.Role.ADMIN or user.is_superuser:
            qs = ExamSession.objects.all()
        elif user.role == User.Role.TEACHER:
            from django.db.models import Q
            from exams.models import ExamSitting
            from exams.access_policy import normalize_school_key
            u_sk = normalize_school_key(user.school or 'THPT Quất Lâm')
            inter_exam_ids = [
                eid for eid, ps in Exam.objects.filter(exam_scope=Exam.ExamScope.INTER_SCHOOL).values_list('id', 'participating_schools')
                if not ps or any(normalize_school_key(s) == u_sk for s in ps)
            ]
            inter_sitting_ids = [
                sid for sid, ps in ExamSitting.objects.filter(sitting_scope=Exam.ExamScope.INTER_SCHOOL).values_list('id', 'participating_schools')
                if not ps or any(normalize_school_key(s) == u_sk for s in ps)
            ]
            qs = ExamSession.objects.filter(
                Q(exam__creator=user) |
                Q(exam__shared_teachers=user) |
                Q(exam__is_shared_with_all_teachers=True) |
                Q(exam__sittings__creator=user) |
                Q(exam__sittings__participating_teachers=user) |
                Q(exam__sittings__id__in=inter_sitting_ids) |
                Q(exam_id__in=inter_exam_ids)
            ).distinct()
        else:
            qs = ExamSession.objects.filter(student=user)
        return qs.select_related('student', 'exam').prefetch_related(
            'answers__question',
            'answers__question__options',
            'answers__selected_option',
            'violations'
        )


class SimulateScoringView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, exam_id):
        if not (request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser):
            return Response({"detail": "Chỉ có Giáo viên hoặc Super Admin mới có quyền mô phỏng chấm điểm."}, status=status.HTTP_403_FORBIDDEN)
        exam = get_object_or_404(Exam, id=exam_id)
        part1_submissions = request.data.get('part1_answers', [])
        part2_submissions = request.data.get('part2_answers', [])
        selected_branch = request.data.get('selected_branch', 'CS')
        custom_matrix = request.data.get('custom_matrix', None)

        sim_results = ScoringMatrixEngine.simulate_matrix_grading(
            exam=exam,
            part1_submissions=part1_submissions,
            part2_submissions=part2_submissions,
            selected_branch=selected_branch,
            custom_matrix=custom_matrix
        )

        return Response({
            "exam_id": exam.id,
            "exam_title": exam.title,
            "selected_branch": selected_branch,
            "simulation": sim_results
        })


class RegradeExamSessionsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, exam_id):
        from exams.access_policy import can_teacher_control_exam
        if not (request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser):
            return Response({"detail": "Chỉ có Giáo viên hoặc Super Admin mới có quyền chấm lại bài thi."}, status=status.HTTP_403_FORBIDDEN)

        exam = get_object_or_404(Exam, id=exam_id)
        if not can_teacher_control_exam(request.user, exam):
            return Response({"detail": "Bạn chỉ có quyền chấm lại đề thi do chính mình phụ trách."}, status=status.HTTP_403_FORBIDDEN)
        result = ScoringMatrixEngine.regrade_all_sessions_for_exam(exam.id)

        msg = f"Đã chấm lại thành công {result['regraded_sessions_count']} bài làm của học sinh cho đề thi '{exam.title}'."
        if result['score_changed_count'] > 0:
            msg += f" Có {result['score_changed_count']} học sinh được cập nhật điểm số và bảng phân tích năng lực mới."
        else:
            msg += " Điểm số của các học sinh không thay đổi."

        return Response({
            "message": msg,
            "details": result
        })


def _build_exam_question_meta(exam_ids):
    """Build per-exam question id sets and counts in a single DB query."""
    meta_by_exam = {
        eid: {
            'p1_q_ids': set(),
            'p2_common_ids': set(),
            'p2_cs_ids': set(),
            'p2_ict_ids': set(),
            'p2_all_ids': set(),
            'p1_count': 0,
            'p2_common_count': 0,
            'p2_cs_count': 0,
            'p2_ict_count': 0,
        }
        for eid in exam_ids
    }
    if not exam_ids:
        return meta_by_exam

    rows = Question.objects.filter(exam_id__in=exam_ids).values('id', 'exam_id', 'part_type', 'branch')
    for q in rows:
        m = meta_by_exam.get(q['exam_id'])
        if not m:
            continue
        qid = q['id']
        if q['part_type'] == Question.PartType.PART_I:
            m['p1_q_ids'].add(qid)
        elif q['part_type'] == Question.PartType.PART_II:
            m['p2_all_ids'].add(qid)
            if q['branch'] == Question.Branch.COMMON:
                m['p2_common_ids'].add(qid)
            elif q['branch'] == Question.Branch.CS:
                m['p2_cs_ids'].add(qid)
            elif q['branch'] == Question.Branch.ICT:
                m['p2_ict_ids'].add(qid)

    for m in meta_by_exam.values():
        m['p1_count'] = len(m['p1_q_ids'])
        m['p2_common_count'] = len(m['p2_common_ids'])
        m['p2_cs_count'] = len(m['p2_cs_ids'])
        m['p2_ict_count'] = len(m['p2_ict_ids'])
    return meta_by_exam


def _compute_session_progress(session, exam_meta):
    """Compute (answered_total, student_total_questions, progress_pct) for a session."""
    p1_q_ids = exam_meta['p1_q_ids']
    p2_all_ids = exam_meta['p2_all_ids']
    p2_cs_ids = exam_meta['p2_cs_ids']
    p2_ict_ids = exam_meta['p2_ict_ids']
    p1_count = exam_meta['p1_count']
    p2_common_count = exam_meta['p2_common_count']
    p2_cs_count = exam_meta['p2_cs_count']
    p2_ict_count = exam_meta['p2_ict_count']

    answered_p2_q_ids = set()
    if session.status in [ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]:
        answered_p1_cnt = 0
        for ans in session.answers.all():
            if ans.question_id in p1_q_ids and (ans.selected_option_id is not None or bool(ans.selected_option_label)):
                answered_p1_cnt += 1
            elif ans.question_id in p2_all_ids and isinstance(ans.part2_answers, dict) and len(ans.part2_answers) > 0:
                answered_p2_q_ids.add(ans.question_id)
        answered_total = answered_p1_cnt + len(answered_p2_q_ids)
    else:
        draft = session.draft_answers or {}
        p1_dict = draft.get('part1') if isinstance(draft.get('part1'), dict) else {}
        p2_dict = draft.get('part2') if isinstance(draft.get('part2'), dict) else {}
        answered_p1_cnt = 0
        for k, v in p1_dict.items():
            try:
                qid = int(k)
            except (TypeError, ValueError):
                continue
            if qid in p1_q_ids and v is not None and v != '':
                answered_p1_cnt += 1
        for k, v in p2_dict.items():
            try:
                qid = int(k)
            except (TypeError, ValueError):
                continue
            if qid in p2_all_ids and isinstance(v, dict) and len(v) > 0:
                answered_p2_q_ids.add(qid)
        answered_total = answered_p1_cnt + len(answered_p2_q_ids)

    has_cs_ans = bool(answered_p2_q_ids & p2_cs_ids)
    has_ict_ans = bool(answered_p2_q_ids & p2_ict_ids)
    if session.selected_branch == ExamSession.BranchSelected.CS and not has_ict_ans:
        student_total_questions = p1_count + p2_common_count + p2_cs_count
    elif session.selected_branch == ExamSession.BranchSelected.ICT and not has_cs_ans:
        student_total_questions = p1_count + p2_common_count + p2_ict_count
    elif (has_cs_ans and has_ict_ans) or (session.selected_branch == ExamSession.BranchSelected.BOTH and p2_cs_count > 0 and p2_ict_count > 0):
        student_total_questions = p1_count + p2_common_count + p2_cs_count + p2_ict_count
    else:
        student_total_questions = p1_count + p2_common_count + max(p2_cs_count, p2_ict_count)

    if student_total_questions < answered_total:
        student_total_questions = answered_total

    progress_pct = round((answered_total / student_total_questions * 100), 1) if student_total_questions > 0 else 0
    if progress_pct > 100:
        progress_pct = 100
    return answered_total, student_total_questions, progress_pct


class LiveProctorView(APIView):
    """
    Real-time Proctoring API for Teacher/Super Admin (Multi-school aware).
    - Member-school teachers: read-only observation (can_control=False).
    - Exam/Sitting Creator & Super Admin: full control (can_control=True).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, exam_id):
        from exams.access_policy import can_teacher_view_exam, can_teacher_control_exam
        if not (request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser):
            return Response({"detail": "Chỉ có Giáo viên hoặc Admin mới có quyền giám sát phòng thi."}, status=status.HTTP_403_FORBIDDEN)

        from django.db.models import Prefetch
        exam = get_object_or_404(
            Exam.objects.select_related('creator').only(
                'id', 'title', 'duration_minutes', 'max_tab_violations',
                'exam_scope', 'participating_schools', 'creator', 'is_shared_with_all_teachers'
            ),
            id=exam_id,
        )
        if not can_teacher_view_exam(request.user, exam):
            return Response({"detail": "Bạn không có quyền giám sát phòng thi này."}, status=status.HTTP_403_FORBIDDEN)

        can_control = can_teacher_control_exam(request.user, exam)

        sessions = (
            ExamSession.objects.filter(exam=exam)
            .select_related('student')
            .defer('competency_scores', 'student__password')
            .prefetch_related(
                Prefetch(
                    'answers',
                    queryset=StudentAnswer.objects.only(
                        'id', 'session_id', 'question_id',
                        'selected_option_id', 'selected_option_label', 'part2_answers',
                    ),
                )
            )
            .order_by('-start_time')
        )

        exam_meta = _build_exam_question_meta([exam.id])[exam.id]

        now = timezone.now()
        base_duration = getattr(exam, 'duration_minutes', 50) or 50
        candidates = []
        school_set = set()
        class_set = set()
        schools_map = {}

        for s in sessions:
            answered_total, student_total_questions, progress_pct = _compute_session_progress(s, exam_meta)

            allowed_minutes = base_duration + (s.extra_time_minutes or 0)
            elapsed_seconds = s.get_duration_spent_seconds(now=now)
            if s.status == ExamSession.Status.IN_PROGRESS:
                remaining_seconds = (allowed_minutes * 60) - (elapsed_seconds or 0)
            else:
                remaining_seconds = 0

            sub_type_code, sub_type_label = s.get_resolved_submission_type()
            stu_school = (s.student.school or 'THPT Quất Lâm').strip()
            stu_class = (s.student.class_name or 'Chưa phân lớp').strip()
            school_set.add(stu_school)
            class_set.add(stu_class)

            if stu_school not in schools_map:
                schools_map[stu_school] = {
                    "school": stu_school,
                    "total": 0,
                    "in_progress": 0,
                    "submitted": 0,
                    "locked": 0,
                }
            schools_map[stu_school]["total"] += 1
            if s.status == ExamSession.Status.IN_PROGRESS and not s.is_locked:
                schools_map[stu_school]["in_progress"] += 1
            elif s.status == ExamSession.Status.SUBMITTED:
                schools_map[stu_school]["submitted"] += 1
            if s.is_locked:
                schools_map[stu_school]["locked"] += 1

            candidates.append({
                "session_id": s.id,
                "student_id": s.student.id,
                "username": s.student.username,
                "full_name": s.student.full_name or s.student.username,
                "class_name": stu_class,
                "school": stu_school,
                "province": s.student.province or '',
                "school_id": s.student.student_id or s.student.username,
                "status": s.status,
                "status_display": s.get_status_display(),
                "submission_type": sub_type_code,
                "submission_type_display": sub_type_label,
                "is_locked": s.is_locked,
                "lock_reason": s.lock_reason,
                "violation_count": s.violation_count,
                "max_violations": exam.max_tab_violations,
                "extra_time_minutes": s.extra_time_minutes,
                "allowed_minutes": allowed_minutes,
                "start_time": s.start_time,
                "submit_time": s.submit_time,
                "elapsed_seconds": elapsed_seconds,
                "remaining_seconds": remaining_seconds,
                "total_score": float(s.total_score) if s.status in [ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION] else None,
                "answered_count": answered_total,
                "total_questions": student_total_questions,
                "progress_percentage": progress_pct,
                "selected_branch": s.selected_branch
            })

        logs_qs = ProctorActionLog.objects.filter(
            session__exam=exam
        ).select_related('actor', 'session__student').order_by('-created_at')[:30]
        proctor_logs = [
            {
                "id": log.id,
                "action_type": log.action_type,
                "actor_name": (log.actor.full_name or log.actor.username) if log.actor else 'Hệ thống',
                "student_name": (log.session.student.full_name or log.session.student.username) if log.session and log.session.student else '',
                "student_school": (log.session.student.school or '') if log.session and log.session.student else '',
                "details": log.details,
                "created_at": log.created_at.isoformat(),
            }
            for log in logs_qs
        ]

        return Response({
            "exam_id": exam.id,
            "exam_title": exam.title,
            "duration_minutes": base_duration,
            "server_now": now.isoformat(),
            "can_control": can_control,
            "available_schools": sorted(list(school_set)),
            "available_classes": sorted(list(class_set)),
            "schools_summary": sorted(schools_map.values(), key=lambda x: (-x["total"], x["school"])),
            "proctor_logs": proctor_logs,
            "total_candidates": len(candidates),
            "in_progress_count": sum(1 for c in candidates if c['status'] == ExamSession.Status.IN_PROGRESS),
            "submitted_count": sum(1 for c in candidates if c['status'] == ExamSession.Status.SUBMITTED),
            "locked_count": sum(1 for c in candidates if c['is_locked']),
            "candidates": candidates
        })


class LiveActiveSessionsView(APIView):
    """
    Lightweight cross-exam dashboard endpoint for Teacher/Admin homepage.
    Returns all currently active (IN_PROGRESS, unlocked) student exam sessions
    along with a per-exam summary count.
    """
    permission_classes = [permissions.IsAuthenticated]

    STALE_OVERTIME_GRACE_SECONDS = 1800  # 30 minutes past deadline with no heartbeat
    ONLINE_HEARTBEAT_SECONDS = 65       # AutoSave/Heartbeat runs every 25-30s

    def get(self, request):
        user = request.user
        if not (user.role in [User.Role.ADMIN, User.Role.TEACHER] or user.is_superuser):
            return Response(
                {"detail": "Chỉ có Giáo viên hoặc Admin mới có quyền xem giám sát trực tiếp."},
                status=status.HTTP_403_FORBIDDEN,
            )

        from django.db.models import Q
        qs = ExamSession.objects.filter(
            status=ExamSession.Status.IN_PROGRESS,
            is_locked=False,
        ).select_related('student', 'exam').only(
            'id', 'student_id', 'exam_id', 'status', 'is_locked',
            'start_time', 'last_activity_at', 'extra_time_minutes',
            'selected_branch', 'violation_count', 'draft_answers',
            'student__id', 'student__username', 'student__full_name',
            'student__class_name', 'student__student_id', 'student__school',
            'exam__id', 'exam__title', 'exam__exam_type',
            'exam__duration_minutes', 'exam__max_tab_violations',
        ).order_by('-start_time')

        scope = request.query_params.get('scope', 'all').lower()
        if scope == 'mine':
            qs = qs.filter(exam__creator=user)
        elif user.role == User.Role.TEACHER and not user.is_superuser:
            from exams.models import ExamSitting
            from exams.access_policy import normalize_school_key
            u_sk = normalize_school_key(user.school or 'THPT Quất Lâm')
            inter_exam_ids = [
                eid for eid, ps in Exam.objects.filter(exam_scope=Exam.ExamScope.INTER_SCHOOL).values_list('id', 'participating_schools')
                if not ps or any(normalize_school_key(s) == u_sk for s in ps)
            ]
            inter_sitting_ids = [
                sid for sid, ps in ExamSitting.objects.filter(sitting_scope=Exam.ExamScope.INTER_SCHOOL).values_list('id', 'participating_schools')
                if not ps or any(normalize_school_key(s) == u_sk for s in ps)
            ]
            qs = qs.filter(
                Q(exam__creator=user)
                | Q(exam__shared_teachers=user)
                | Q(exam__is_shared_with_all_teachers=True)
                | Q(exam__sittings__creator=user)
                | Q(exam__sittings__participating_teachers=user)
                | Q(exam__sittings__id__in=inter_sitting_ids)
                | Q(exam_id__in=inter_exam_ids)
            ).distinct()

        exam_id_param = request.query_params.get('exam_id')
        if exam_id_param:
            try:
                qs = qs.filter(exam_id=int(exam_id_param))
            except (TypeError, ValueError):
                return Response({"detail": "exam_id không hợp lệ."}, status=status.HTTP_400_BAD_REQUEST)

        sessions = list(qs)
        exam_ids = list({s.exam_id for s in sessions})
        exam_meta_map = _build_exam_question_meta(exam_ids)

        now = timezone.now()
        active_sessions = []
        exams_summary_map = {}
        stale_hidden_count = 0

        for s in sessions:
            exam = s.exam
            base_duration = getattr(exam, 'duration_minutes', 50) or 50
            allowed_minutes = base_duration + (s.extra_time_minutes or 0)
            elapsed_seconds = s.get_duration_spent_seconds(now=now)
            remaining_seconds = (allowed_minutes * 60) - (elapsed_seconds or 0)

            last_seen = s.last_activity_at or s.start_time
            seconds_since_activity = max(0, int((now - last_seen).total_seconds())) if last_seen else None

            # Exclude abandoned zombie sessions long past deadline without heartbeat
            if (
                remaining_seconds < -self.STALE_OVERTIME_GRACE_SECONDS
                and (seconds_since_activity is None or seconds_since_activity > self.STALE_OVERTIME_GRACE_SECONDS)
            ):
                stale_hidden_count += 1
                continue

            if remaining_seconds <= 0:
                connection_state = 'OVERTIME'
            elif seconds_since_activity is not None and seconds_since_activity <= self.ONLINE_HEARTBEAT_SECONDS:
                connection_state = 'ONLINE'
            else:
                connection_state = 'IDLE'

            exam_meta = exam_meta_map.get(exam.id)
            answered_total, student_total_questions, progress_pct = _compute_session_progress(s, exam_meta)

            student = s.student
            active_sessions.append({
                "session_id": s.id,
                "student_id": student.id,
                "username": student.username,
                "full_name": student.full_name or student.username,
                "class_name": student.class_name or 'Chưa phân lớp',
                "school": student.school or 'THPT Quất Lâm',
                "school_id": student.student_id or student.username,
                "exam_id": exam.id,
                "exam_title": exam.title,
                "exam_type": exam.exam_type,
                "duration_minutes": base_duration,
                "allowed_minutes": allowed_minutes,
                "extra_time_minutes": s.extra_time_minutes,
                "selected_branch": s.selected_branch,
                "start_time": s.start_time,
                "last_activity_at": last_seen,
                "seconds_since_activity": seconds_since_activity,
                "elapsed_seconds": elapsed_seconds,
                "remaining_seconds": remaining_seconds,
                "connection_state": connection_state,
                "answered_count": answered_total,
                "total_questions": student_total_questions,
                "progress_percentage": progress_pct,
                "violation_count": s.violation_count,
                "max_violations": exam.max_tab_violations,
            })

            summary = exams_summary_map.get(exam.id)
            if not summary:
                exams_summary_map[exam.id] = {
                    "exam_id": exam.id,
                    "exam_title": exam.title,
                    "exam_type": exam.exam_type,
                    "duration_minutes": base_duration,
                    "active_count": 1,
                }
            else:
                summary["active_count"] += 1

        exams_summary = sorted(
            exams_summary_map.values(),
            key=lambda item: (-item["active_count"], item["exam_title"]),
        )
        unique_student_ids = {item["student_id"] for item in active_sessions}

        return Response({
            "server_now": now.isoformat(),
            "total_active_students": len(unique_student_ids),
            "total_active_sessions": len(active_sessions),
            "active_exams_count": len(exams_summary),
            "stale_hidden_count": stale_hidden_count,
            "exams_summary": exams_summary,
            "sessions": active_sessions,
        })


class SessionControlView(APIView):
    """
    Teacher/Super Admin actions: Unlock session, Add Extra Time, Force Submit.
    Only Exam/Sitting Creator or Admin can intervene; all actions are logged.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, session_id):
        from exams.access_policy import can_teacher_control_exam
        if not (request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser):
            return Response({"detail": "Không có quyền điều khiển phiên thi."}, status=status.HTTP_403_FORBIDDEN)

        session = get_object_or_404(ExamSession.objects.select_related('exam', 'student'), id=session_id)
        if not can_teacher_control_exam(request.user, session.exam):
            return Response(
                {"detail": "Chỉ Chủ hội đồng thi / Người tạo đề hoặc Super Admin mới có quyền can thiệp phiên thi."},
                status=status.HTTP_403_FORBIDDEN
            )

        action = request.data.get('action', '').lower()
        reason_note = (request.data.get('reason') or '').strip()

        if action == 'unlock':
            session.status = ExamSession.Status.IN_PROGRESS
            session.is_locked = False
            session.violation_count = 0
            session.lock_reason = ''
            session.submit_time = None
            session.submission_type = ''
            session.last_activity_at = timezone.now()
            session.save()
            ProctorActionLog.objects.create(
                session=session,
                actor=request.user,
                action_type='UNLOCK',
                details=reason_note or 'Mở khóa phòng thi & đặt lại bộ đếm vi phạm.'
            )
            return Response({
                "message": f"Đã mở khóa phòng thi thành công cho thí sinh {session.student.full_name or session.student.username}.",
                "session_status": session.status,
                "is_locked": False
            })

        elif action == 'add_extra_time':
            minutes = int(request.data.get('minutes', 5))
            session.extra_time_minutes += minutes
            session.save()
            ProctorActionLog.objects.create(
                session=session,
                actor=request.user,
                action_type='ADD_EXTRA_TIME',
                details=reason_note or f'Cộng thêm {minutes} phút (tổng gia hạn: {session.extra_time_minutes} phút).'
            )
            return Response({
                "message": f"Đã cộng thêm {minutes} phút làm bài cho thí sinh {session.student.full_name or session.student.username}.",
                "extra_time_minutes": session.extra_time_minutes
            })

        elif action == 'force_submit':
            part1_submissions, part2_submissions = _extract_draft_submissions(session)
            branch = _resolve_submission_branch(session, part2_submissions)

            ScoringMatrixEngine.grade_exam_session(
                session=session,
                part1_submissions=part1_submissions,
                part2_submissions=part2_submissions,
                selected_branch=branch
            )
            session.status = ExamSession.Status.SUBMITTED
            session.submit_time = timezone.now()
            session.submission_type = ExamSession.SubmissionType.FORCE_TEACHER
            session.save()
            ProctorActionLog.objects.create(
                session=session,
                actor=request.user,
                action_type='FORCE_SUBMIT',
                details=reason_note or f'Cưỡng chế thu bài (Điểm: {session.total_score}đ).'
            )

            return Response({
                "message": f"Đã cưỡng chế thu bài thành công cho thí sinh {session.student.full_name or session.student.username}. Điểm đạt: {session.total_score}đ.",
                "total_score": float(session.total_score)
            })

        return Response({"detail": "Hành động không hợp lệ. Chọn 'unlock', 'add_extra_time' hoặc 'force_submit'."}, status=status.HTTP_400_BAD_REQUEST)


class AutoSaveDraftView(APIView):
    """
    Student Server-side Auto-Save & Sync Draft API.
    Saves answer progress every 15s to guarantee 0 data loss.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, session_id):
        session = get_object_or_404(
            ExamSession.objects.select_related('exam').only(
                'id', 'student_id', 'exam_id', 'status', 'start_time',
                'extra_time_minutes', 'is_locked', 'lock_reason',
                'submit_time', 'submission_type', 'last_activity_at',
                'exam__id', 'exam__duration_minutes',
            ),
            id=session_id,
            student=request.user,
        )
        if session.status != ExamSession.Status.IN_PROGRESS:
            return Response({"detail": "Phiên thi không ở trạng thái làm bài."}, status=status.HTTP_400_BAD_REQUEST)

        # Anti-Cheat: Time Manipulation Check
        from datetime import timedelta
        duration = getattr(session.exam, 'duration_minutes', 50) or 50
        max_duration = timedelta(minutes=duration + session.extra_time_minutes)
        grace_period = timedelta(minutes=3)
        now = timezone.now()
        if now > session.start_time + max_duration + grace_period:
            session.status = ExamSession.Status.LOCKED_VIOLATION
            session.is_locked = True
            session.lock_reason = "Quá thời gian làm bài quy định (Phát hiện gian lận qua AutoSave)."
            session.submit_time = now
            session.submission_type = ExamSession.SubmissionType.AUTO_TIMEOUT
            session.save(update_fields=['status', 'is_locked', 'lock_reason', 'submit_time', 'submission_type'])
            return Response({"detail": "Đã quá hạn thời gian làm bài, hệ thống đã khóa bài thi."}, status=status.HTTP_403_FORBIDDEN)

        if request.data.get('heartbeat_only'):
            session.last_activity_at = now
            session.save(update_fields=['last_activity_at'])
        else:
            draft = request.data.get('draft', {})
            session.draft_answers = draft
            session.last_activity_at = now
            session.save(update_fields=['draft_answers', 'last_activity_at'])

        return Response({
            "status": "saved",
            "saved_at": timezone.now(),
            "extra_time_minutes": session.extra_time_minutes,
            "is_locked": session.is_locked
        })

    def get(self, request, session_id):
        session = get_object_or_404(ExamSession, id=session_id, student=request.user)
        return Response({
            "draft_answers": session.draft_answers or {},
            "extra_time_minutes": session.extra_time_minutes,
            "status": session.status,
            "is_locked": session.is_locked,
            "selected_branch": session.selected_branch
        })


class StudentAnalyticsView(APIView):
    """
    Student Personal Competency Radar & Strengths/Weaknesses Analytics API.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        student = request.user
        sessions = ExamSession.objects.filter(
            student=student,
            status__in=[ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]
        ).select_related('exam').only(
            'id', 'exam_id', 'total_score', 'submit_time', 'competency_scores',
            'exam__id', 'exam__title',
        ).order_by('submit_time')

        if not sessions.exists():
            return Response({
                "total_exams_taken": 0,
                "average_score": 0.0,
                "highest_score": 0.0,
                "score_history": [],
                "radar_scores": {
                    "PROG_BASIC": 0,
                    "ALGO_DS": 0,
                    "OPTIMIZATION": 0,
                    "DB_NETWORK": 0,
                    "MATH_LOGIC": 0
                },
                "strengths": ["Chưa có dữ liệu bài thi"],
                "weaknesses": ["Hãy hoàn thành ít nhất 1 bài thi để hệ thống đánh giá năng lực"],
                "recent_sessions": []
            })

        scores = [float(s.total_score) for s in sessions]
        avg_score = round(sum(scores) / len(scores), 2)
        highest_score = round(max(scores), 2)

        # Aggregate competency scores
        category_sums = {}
        category_counts = {}

        score_history = []
        for s in sessions:
            score_history.append({
                "exam_id": s.exam.id,
                "exam_title": s.exam.title,
                "score": float(s.total_score),
                "submit_time": s.submit_time.strftime('%d/%m/%Y %H:%M') if s.submit_time else ''
            })

            comp = s.competency_scores or {}
            for cat, val in comp.items():
                if isinstance(val, dict):
                    pct = float(val.get('percentage', 0.0))
                else:
                    try:
                        pct = float(val)
                    except (ValueError, TypeError):
                        pct = 0.0
                category_sums[cat] = category_sums.get(cat, 0) + pct
                category_counts[cat] = category_counts.get(cat, 0) + 1

        radar = {}
        defaults = {
            "PROG_BASIC": 70,
            "ALGO_DS": 60,
            "OPTIMIZATION": 55,
            "DB_NETWORK": 65,
            "ICT_APP": 60
        }
        for cat in ["PROG_BASIC", "ALGO_DS", "OPTIMIZATION", "DB_NETWORK", "ICT_APP"]:
            if cat in category_sums and category_counts[cat] > 0:
                radar[cat] = round(category_sums[cat] / category_counts[cat], 1)
            else:
                radar[cat] = defaults.get(cat, 50)

        # Strengths & Weaknesses heuristic
        labels = {
            "PROG_BASIC": "Lập trình Cơ bản (C++/Python)",
            "ALGO_DS": "Thuật toán & Cấu trúc Dữ liệu",
            "OPTIMIZATION": "Tối ưu hóa & Độ phức tạp Thời gian",
            "DB_NETWORK": "Cơ sở Dữ liệu & Mạng máy tính",
            "ICT_APP": "Ứng dụng Tin học & Đa phương tiện"
        }

        sorted_radar = sorted(radar.items(), key=lambda x: x[1], reverse=True)
        strengths = [f"{labels.get(k, k)}: {v}% độ chuẩn xác" for k, v in sorted_radar[:2]]
        weaknesses = [f"{labels.get(k, k)} ({v}%): Cần ôn luyện thêm các dạng bài này" for k, v in sorted_radar[-2:]]

        return Response({
            "total_exams_taken": len(sessions),
            "average_score": avg_score,
            "highest_score": highest_score,
            "score_history": score_history,
            "radar_scores": radar,
            "strengths": strengths,
            "weaknesses": weaknesses
        })

class ExamBroadcastView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, session_id):
        session = get_object_or_404(
            ExamSession.objects.only('id', 'student_id', 'exam_id'),
            id=session_id,
        )
        if request.user.role == User.Role.STUDENT and request.user.id != session.student_id:
            return Response({"detail": "Không có quyền truy cập."}, status=status.HTTP_403_FORBIDDEN)

        # Tìm sitting của session này
        from exams.models import SittingAssignment
        assignment = SittingAssignment.objects.filter(
            student_id=session.student_id, exam_id=session.exam_id
        ).only('id', 'sitting_id').first()
        if not assignment:
            return Response([]) # No sitting

        broadcasts = ExamBroadcast.objects.filter(sitting_id=assignment.sitting_id).order_by('-created_at')
        data = [{"id": b.id, "message": b.message, "created_at": b.created_at} for b in broadcasts]
        return Response(data)

    def post(self, request, session_id):
        # Allow posting by session for convenience (maybe proctoring a single session? No, broadcasts are per sitting)
        return Response({"detail": "Please post to sitting broadcasts endpoint"}, status=status.HTTP_400_BAD_REQUEST)


class StudentExamTrackingView(APIView):
    """
    Teacher/Admin API to inspect a specific student's exam progress:
    which assigned exams they have completed, are currently taking, or have not started yet.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, student_id):
        if not (request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser):
            return Response({"detail": "Chỉ có Giáo viên hoặc Super Admin mới có quyền tra cứu tiến độ học sinh."}, status=status.HTTP_403_FORBIDDEN)

        student = get_object_or_404(
            User.objects.prefetch_related('enrolled_classrooms'),
            id=student_id,
            role=User.Role.STUDENT
        )

        # Gather all class names the student belongs to
        student_classes = set()
        if student.class_name and student.class_name.strip():
            student_classes.add(student.class_name.strip().lower())
        enrolled_names = []
        for cr in student.enrolled_classrooms.all():
            if cr.name and cr.name.strip():
                student_classes.add(cr.name.strip().lower())
                enrolled_names.append(cr.name.strip())

        from exams.access_policy import can_teacher_view_exam, is_student_eligible_for_exam
        from exams.models import SittingAssignment

        exams_qs = Exam.objects.filter(is_active=True).select_related('creator').prefetch_related('assigned_classrooms').order_by('-created_at')
        student_session_exam_ids = set(
            ExamSession.objects.filter(student=student).values_list('exam_id', flat=True)
        )
        student_sitting_exam_ids = set(
            SittingAssignment.objects.filter(student=student).values_list('exam_id', flat=True)
        )

        applicable_exams = []
        for ex in exams_qs:
            if not can_teacher_view_exam(request.user, ex):
                continue
            has_activity = (ex.id in student_session_exam_ids) or (ex.id in student_sitting_exam_ids)
            if has_activity or (ex.is_assigned and is_student_eligible_for_exam(student, ex)[0]):
                applicable_exams.append(ex)

        sessions = ExamSession.objects.filter(
            student=student,
            exam__in=applicable_exams
        ).order_by('-submit_time', '-start_time')

        sessions_by_exam = {}
        for s in sessions:
            sessions_by_exam.setdefault(s.exam_id, []).append(s)

        now = timezone.now()
        completed_exams = []
        in_progress_exams = []
        not_started_exams = []

        for ex in applicable_exams:
            ex_sessions = sessions_by_exam.get(ex.id, [])
            max_scale = float(ex.part1_total_points + ex.part2_total_points) or 20.0
            finished = [s for s in ex_sessions if s.status in [ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]]
            active_in_prog = [s for s in ex_sessions if s.status == ExamSession.Status.IN_PROGRESS]

            if finished:
                best_session = max(finished, key=lambda x: float(x.total_score))
                latest_session = finished[0]
                completed_exams.append({
                    "exam_id": ex.id,
                    "exam_title": ex.title,
                    "exam_type": ex.exam_type,
                    "duration_minutes": ex.duration_minutes,
                    "max_scale": max_scale,
                    "best_score": float(best_session.total_score),
                    "latest_score": float(latest_session.total_score),
                    "latest_session_id": latest_session.id,
                    "best_session_id": best_session.id,
                    "latest_status": latest_session.status,
                    "attempts_used": len(finished),
                    "max_attempts": ex.max_attempts,
                    "submit_time": latest_session.submit_time.strftime('%d/%m/%Y %H:%M') if latest_session.submit_time else None,
                    "violation_count": latest_session.violation_count,
                })
            elif active_in_prog:
                curr = active_in_prog[0]
                in_progress_exams.append({
                    "exam_id": ex.id,
                    "exam_title": ex.title,
                    "exam_type": ex.exam_type,
                    "duration_minutes": ex.duration_minutes,
                    "session_id": curr.id,
                    "start_time": curr.start_time.strftime('%d/%m/%Y %H:%M') if curr.start_time else None,
                    "violation_count": curr.violation_count,
                })
            else:
                if ex.assigned_start_time and now < ex.assigned_start_time:
                    deadline_status = 'UPCOMING'
                elif ex.assigned_end_time and now > ex.assigned_end_time:
                    deadline_status = 'EXPIRED'
                else:
                    deadline_status = 'OPEN'

                not_started_exams.append({
                    "exam_id": ex.id,
                    "exam_title": ex.title,
                    "exam_type": ex.exam_type,
                    "duration_minutes": ex.duration_minutes,
                    "assigned_classes": ex.assigned_classes,
                    "assigned_start_time": ex.assigned_start_time.strftime('%d/%m/%Y %H:%M') if ex.assigned_start_time else None,
                    "assigned_end_time": ex.assigned_end_time.strftime('%d/%m/%Y %H:%M') if ex.assigned_end_time else None,
                    "deadline_status": deadline_status,
                })

        total_assigned = len(applicable_exams)
        completed_count = len(completed_exams)
        avg_score = round(sum(e['latest_score'] for e in completed_exams) / completed_count, 2) if completed_count > 0 else 0.0
        completion_rate = round((completed_count / total_assigned) * 100, 1) if total_assigned > 0 else 0.0

        cls_display = student.class_name or (enrolled_names[0] if enrolled_names else 'Chưa phân lớp')
        return Response({
            "student": {
                "id": student.id,
                "username": student.username,
                "full_name": student.full_name or student.username,
                "class_name": cls_display,
                "enrolled_classes": enrolled_names,
                "student_id": student.student_id or student.username,
                "phone_number": student.phone_number,
            },
            "summary": {
                "total_assigned": total_assigned,
                "completed_count": completed_count,
                "in_progress_count": len(in_progress_exams),
                "not_started_count": len(not_started_exams),
                "completion_rate": completion_rate,
                "average_score": avg_score,
            },
            "completed_exams": completed_exams,
            "in_progress_exams": in_progress_exams,
            "not_started_exams": not_started_exams,
        })


class TeacherDashboardCountsView(APIView):
    """
    Lightweight SQL COUNT-only endpoint for Teacher/Admin sidebar badges.
    Replaces downloading full lists of sessions, bank questions, and users on initial load.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        is_admin = user.role == User.Role.ADMIN or user.is_superuser
        if not (is_admin or user.role == User.Role.TEACHER):
            return Response(
                {"detail": "Chỉ có Giáo viên hoặc Super Admin mới có quyền xem thống kê dashboard."},
                status=status.HTTP_403_FORBIDDEN,
            )

        from django.db.models import Q
        from authentication.models import ClassRoom
        from exams.models import ExamSitting, QuestionFeedback, BankQuestion

        if is_admin:
            exams_count = Exam.objects.count()
            sittings_count = ExamSitting.objects.count()
            sessions_count = ExamSession.objects.count()
            classrooms_count = ClassRoom.objects.count()
            feedbacks_qs = QuestionFeedback.objects.all()
            users_count = User.objects.count()
            teachers_count = User.objects.filter(role=User.Role.TEACHER).count()
        else:
            exams_count = Exam.objects.filter(
                Q(creator=user) | Q(shared_teachers=user) | Q(is_shared_with_all_teachers=True)
            ).distinct().count()
            sittings_count = ExamSitting.objects.filter(
                Q(creator=user) | Q(creator__isnull=True)
            ).count()
            sessions_count = ExamSession.objects.filter(
                Q(exam__creator=user) | Q(exam__shared_teachers=user) | Q(exam__is_shared_with_all_teachers=True)
            ).distinct().count()
            classrooms_count = ClassRoom.objects.filter(teacher=user).count()
            feedbacks_qs = QuestionFeedback.objects.filter(
                Q(exam__creator=user) | Q(exam__shared_teachers=user) | Q(exam__is_shared_with_all_teachers=True)
            ).distinct()
            users_count = 0
            teachers_count = 0

        feedbacks_count = feedbacks_qs.count()
        pending_feedbacks_count = feedbacks_qs.filter(status=QuestionFeedback.Status.PENDING).count()
        bank_questions_count = BankQuestion.objects.count()

        return Response({
            "exams": exams_count,
            "sittings": sittings_count,
            "sessions": sessions_count,
            "bank_questions": bank_questions_count,
            "classrooms": classrooms_count,
            "feedbacks": feedbacks_count,
            "pending_feedbacks": pending_feedbacks_count,
            "users": users_count,
            "teachers": teachers_count,
        })


