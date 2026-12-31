import logging
from rest_framework import viewsets, permissions, status, generics

logger = logging.getLogger(__name__)
from rest_framework.response import Response
from rest_framework.views import APIView
from django.shortcuts import get_object_or_404
from authentication.models import User
from .models import Exam, Question, QuestionOption, UserAISetting, QuestionFeedback, ExamSitting, SittingAssignment, ExamFolder
from .serializers import (
    ExamSerializer,
    ExamDetailWithQuestionsSerializer,
    QuestionSerializer,
    QuestionOptionSerializer,
    UserAISettingSerializer,
    QuestionFeedbackSerializer,
    ExamSittingSerializer,
    SittingAssignmentSerializer,
    ExamFolderSerializer
)
from .services import ExamSecurityService
from .docx_parser import DocxExamParser
from .template_generator import generate_exam_docx_template
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser

from rest_framework.decorators import action
from django.db import models

class IsTeacherOrAdminOrReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return request.user.is_authenticated
        return request.user.is_authenticated and (
            request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser
        )

class IsTeacherOrAdmin(permissions.BasePermission):
    """Chặn student hoàn toàn (không cho read-only)."""
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return request.user.is_superuser or request.user.role in [User.Role.ADMIN, User.Role.TEACHER]


class ExamFolderViewSet(viewsets.ModelViewSet):
    serializer_class = ExamFolderSerializer
    permission_classes = [IsTeacherOrAdminOrReadOnly]

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return ExamFolder.objects.none()

        if user.role == User.Role.ADMIN or user.is_superuser:
            qs = ExamFolder.objects.all()
        elif user.role == User.Role.TEACHER:
            # Shared folders OR created by this teacher
            qs = ExamFolder.objects.filter(
                models.Q(is_shared=True) | models.Q(creator=user)
            )
        else:
            # Student: visible shared folders
            qs = ExamFolder.objects.filter(is_shared=True)

        # Filter by is_shared if specified
        is_shared_param = self.request.query_params.get('is_shared')
        if is_shared_param is not None and is_shared_param != '':
            if is_shared_param.lower() in ['true', '1']:
                qs = qs.filter(is_shared=True)
            elif is_shared_param.lower() in ['false', '0']:
                qs = qs.filter(is_shared=False)

        parent_param = self.request.query_params.get('parent')
        if parent_param is not None and parent_param != '':
            if parent_param.lower() in ['null', 'none', 'root']:
                qs = qs.filter(parent__isnull=True)
            else:
                qs = qs.filter(parent_id=parent_param)

        return qs.select_related(
            'creator', 'parent', 'parent__parent', 'parent__parent__parent'
        ).annotate(
            _exam_count=models.Count('exams', distinct=True),
            _children_count=models.Count('children', distinct=True),
        ).distinct().order_by('order_index', 'name')

    def perform_create(self, serializer):
        serializer.save(creator=self.request.user)

    def perform_update(self, serializer):
        user = self.request.user
        instance = self.get_object()
        if instance.creator and instance.creator != user and user.role != User.Role.ADMIN and not user.is_superuser:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Bạn chỉ có thể chỉnh sửa thư mục do chính mình tạo ra.")
        serializer.save()

    def perform_destroy(self, instance):
        user = self.request.user
        if instance.creator and instance.creator != user and user.role != User.Role.ADMIN and not user.is_superuser:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Bạn chỉ có thể xóa thư mục do chính mình tạo ra.")

        # Safe deletion: move all exams in this folder to parent folder (or None / Uncategorized)
        instance.exams.update(folder=instance.parent)
        # Re-parent children to parent folder
        instance.children.update(parent=instance.parent)
        instance.delete()

    @action(detail=False, methods=['post'], url_path='move-exams')
    def move_exams(self, request):
        """
        Di chuyển 1 hoặc nhiều đề thi vào thư mục đích (hoặc null để về Chưa phân loại)
        Payload: { "exam_ids": [1, 2], "target_folder_id": 5 (hoặc null) }
        """
        exam_ids = request.data.get('exam_ids', [])
        target_folder_id = request.data.get('target_folder_id')

        if not isinstance(exam_ids, list) or not exam_ids:
            return Response({'detail': 'Vui lòng cung cấp danh sách ID đề thi.'}, status=status.HTTP_400_BAD_REQUEST)

        target_folder = None
        if target_folder_id is not None and target_folder_id != '':
            target_folder = get_object_or_404(ExamFolder, id=target_folder_id)

        user = request.user
        exams_to_update = Exam.objects.filter(id__in=exam_ids)

        count = 0
        for exam in exams_to_update:
            if exam.creator == user or user.role == User.Role.ADMIN or user.is_superuser or exam.shared_teachers.filter(id=user.id).exists():
                exam.folder = target_folder
                exam.save(update_fields=['folder'])
                count += 1

        folder_name = target_folder.name if target_folder else "Chưa phân loại"
        return Response({
            'success': True,
            'message': f'Đã di chuyển thành công {count} đề thi vào thư mục "{folder_name}".',
            'moved_count': count
        })


class ExamViewSet(viewsets.ModelViewSet):
    permission_classes = [IsTeacherOrAdminOrReadOnly]

    def get_serializer_class(self):
        if self.action in ['retrieve', 'details_with_questions'] and (
            self.request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or self.request.user.is_superuser
        ):
            return ExamDetailWithQuestionsSerializer
        return ExamSerializer

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return Exam.objects.none()

        if user.role == User.Role.ADMIN or user.is_superuser:
            qs = Exam.objects.all().distinct()
        elif user.role == User.Role.TEACHER:
            from .access_policy import normalize_school_key
            base_teacher_qs = Exam.objects.filter(
                models.Q(creator=user) |
                models.Q(shared_teachers=user) |
                models.Q(is_shared_with_all_teachers=True) |
                models.Q(sittings__participating_teachers=user)
            )
            inter_school_qs = Exam.objects.filter(exam_scope=Exam.ExamScope.INTER_SCHOOL)
            user_school_key = normalize_school_key(user.school or 'THPT Quất Lâm')
            inter_ids = []
            for ex_id, p_schools in inter_school_qs.values_list('id', 'participating_schools'):
                if not p_schools:
                    inter_ids.append(ex_id)
                elif any(normalize_school_key(s) == user_school_key for s in p_schools):
                    inter_ids.append(ex_id)
            qs = (base_teacher_qs | Exam.objects.filter(id__in=inter_ids)).distinct()
        else:
            # For Students: Use unified multi-school & classroom access policy
            # Plus include exams already assigned to this student in an active ExamSitting
            from .access_policy import is_student_eligible_for_exam
            assigned_sitting_exam_ids = list(
                SittingAssignment.objects.filter(
                    student=user,
                    sitting__is_active=True,
                ).values_list('exam_id', flat=True)
            )
            base_qs = Exam.objects.filter(is_active=True, is_assigned=True).exclude(
                sittings__is_active=True
            ).select_related('creator').prefetch_related('assigned_classrooms')
            eligible_ids = [ex.id for ex in base_qs if is_student_eligible_for_exam(user, ex)[0]]
            all_ids = set(eligible_ids) | set(assigned_sitting_exam_ids)
            qs = Exam.objects.filter(id__in=all_ids, is_active=True).distinct()

        # Folder filtering (supports subfolders)
        folder_id = self.request.query_params.get('folder_id')
        if folder_id is not None and folder_id != '':
            if folder_id in ['none', 'null', 'uncategorized']:
                qs = qs.filter(folder__isnull=True)
            else:
                include_subfolders = self.request.query_params.get('include_subfolders', 'true').lower() == 'true'
                if include_subfolders:
                    target_folder = ExamFolder.objects.filter(id=folder_id).first()
                    if target_folder:
                        descendant_ids = target_folder.get_all_descendant_ids()
                        qs = qs.filter(folder_id__in=descendant_ids)
                    else:
                        qs = qs.filter(folder_id=folder_id)
                else:
                    qs = qs.filter(folder_id=folder_id)

        qs = qs.select_related(
            'creator', 'folder', 'folder__parent', 'folder__parent__parent'
        ).prefetch_related('shared_teachers').annotate(
            _q_total=models.Count('questions', distinct=True),
            _q_part1=models.Count(
                'questions',
                filter=models.Q(questions__part_type=Question.PartType.PART_I),
                distinct=True,
            ),
            _q_part2_cs=models.Count(
                'questions',
                filter=models.Q(questions__part_type=Question.PartType.PART_II, questions__branch=Question.Branch.CS),
                distinct=True,
            ),
            _q_part2_ict=models.Count(
                'questions',
                filter=models.Q(questions__part_type=Question.PartType.PART_II, questions__branch=Question.Branch.ICT),
                distinct=True,
            ),
            _shared_teachers_count=models.Count('shared_teachers', distinct=True),
        )
        if getattr(self, 'action', None) in ['retrieve', 'details_with_questions']:
            qs = qs.prefetch_related('questions__options')

        return qs

    def perform_create(self, serializer):
        serializer.save(creator=self.request.user)

    def perform_destroy(self, instance):
        user = self.request.user
        if user != instance.creator and user.role != User.Role.ADMIN and not user.is_superuser:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Bạn chỉ có thể xóa đề thi do chính mình tạo ra.")
        instance.delete()

    def perform_update(self, serializer):
        from .access_policy import can_teacher_control_exam
        exam = self.get_object()
        if not can_teacher_control_exam(self.request.user, exam):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Bạn chỉ có thể chỉnh sửa đề thi do chính mình tạo ra.")
        serializer.save()

    @action(detail=True, methods=['post'], permission_classes=[IsTeacherOrAdminOrReadOnly])
    def assign(self, request, pk=None):
        """
        API Giao đề cho học sinh theo lớp / thời gian / mật khẩu / cài đặt xem điểm
        """
        exam = self.get_object()
        is_assigned = request.data.get('is_assigned', True)
        assigned_classes = request.data.get('assigned_classes', 'Toàn trường')
        assigned_start_time = request.data.get('assigned_start_time')
        assigned_end_time = request.data.get('assigned_end_time')
        max_attempts = int(request.data.get('max_attempts', 1))

        # Validate time range
        if assigned_start_time and assigned_end_time:
            from django.utils.dateparse import parse_datetime
            start_dt = parse_datetime(str(assigned_start_time)) if isinstance(assigned_start_time, str) else assigned_start_time
            end_dt = parse_datetime(str(assigned_end_time)) if isinstance(assigned_end_time, str) else assigned_end_time
            if start_dt and end_dt and start_dt >= end_dt:
                return Response({"detail": "Thời gian bắt đầu phải trước thời gian kết thúc."}, status=status.HTTP_400_BAD_REQUEST)

        access_code = request.data.get('access_code', '').strip()
        access_type = request.data.get('access_type', exam.access_type)

        def _parse_bool(val, default=True):
            if val is None:
                return default
            if isinstance(val, bool):
                return val
            if isinstance(val, str):
                return val.strip().lower() in ('true', '1', 'yes', 'on')
            return bool(val)

        show_score_after_test = _parse_bool(request.data.get('show_score_after_test'), exam.show_score_after_test)
        show_explanation_after_test = _parse_bool(request.data.get('show_explanation_after_test'), exam.show_explanation_after_test)
        allow_run_code = _parse_bool(request.data.get('allow_run_code'), exam.allow_run_code)
        shuffle_questions = _parse_bool(request.data.get('shuffle_questions'), exam.shuffle_questions)
        shuffle_options = _parse_bool(request.data.get('shuffle_options'), exam.shuffle_options)

        exam.is_assigned = is_assigned
        exam.assigned_classes = assigned_classes
        exam.assigned_start_time = assigned_start_time if assigned_start_time else None
        exam.assigned_end_time = assigned_end_time if assigned_end_time else None
        exam.max_attempts = max_attempts
        exam.allow_run_code = allow_run_code
        exam.shuffle_questions = shuffle_questions
        exam.shuffle_options = shuffle_options
        exam.show_score_after_test = show_score_after_test
        exam.show_explanation_after_test = show_explanation_after_test

        if 'exam_scope' in request.data:
            scope_val = str(request.data.get('exam_scope') or '').upper()
            if scope_val in [Exam.ExamScope.SCHOOL, Exam.ExamScope.CLASS, Exam.ExamScope.INTER_SCHOOL]:
                exam.exam_scope = scope_val

        if 'participating_schools' in request.data:
            p_schools = request.data.get('participating_schools')
            if isinstance(p_schools, list):
                exam.participating_schools = [str(s).strip() for s in p_schools if str(s).strip()]

        if 'result_release_at' in request.data:
            rr_val = request.data.get('result_release_at')
            exam.result_release_at = rr_val if rr_val else None

        branch_mode = request.data.get('branch_mode')
        if branch_mode in [Exam.BranchMode.SINGLE, Exam.BranchMode.BOTH]:
            exam.branch_mode = branch_mode

        if access_code:
            exam.access_code = access_code
            exam.access_type = Exam.AccessType.PROTECTED
        else:
            exam.access_type = access_type

        exam.save()

        if 'assigned_classroom_ids' in request.data:
            from authentication.models import ClassRoom
            cr_ids = request.data.get('assigned_classroom_ids')
            if isinstance(cr_ids, list):
                valid_crs = ClassRoom.objects.filter(id__in=cr_ids)
                if not (request.user.is_superuser or request.user.role == User.Role.ADMIN):
                    valid_crs = valid_crs.filter(teacher=request.user)
                exam.assigned_classrooms.set(valid_crs)

        msg = f"Đã giao đề thi '{exam.title}' thành công cho: {assigned_classes}!" if is_assigned else f"Đã thu hồi / chuyển đề '{exam.title}' về trạng thái Chưa giao (Bản nháp)."
        return Response({
            "message": msg,
            "exam": ExamSerializer(exam, context={'request': request}).data
        })

    @action(detail=True, methods=['get', 'post'], permission_classes=[IsTeacherOrAdminOrReadOnly])
    def share(self, request, pk=None):
        """
        API Xem và Cập nhật phân quyền chia sẻ đề thi cho các giáo viên khác
        """
        exam = self.get_object()
        if request.user != exam.creator and request.user.role != User.Role.ADMIN and not request.user.is_superuser:
            return Response({"detail": "Chỉ người tạo đề hoặc Super Admin mới có quyền chia sẻ đề thi này."}, status=status.HTTP_403_FORBIDDEN)

        if request.method == 'POST':
            teacher_ids = request.data.get('teacher_ids', [])
            is_shared_all = bool(request.data.get('is_shared_with_all_teachers', False))
            exam.is_shared_with_all_teachers = is_shared_all
            if isinstance(teacher_ids, list):
                valid_teachers = User.objects.filter(id__in=teacher_ids, role=User.Role.TEACHER)
                exam.shared_teachers.set(valid_teachers)
            exam.save()
            return Response({
                "message": "Cập nhật quyền chia sẻ đề thi thành công!",
                "exam": ExamSerializer(exam, context={'request': request}).data
            })

        # GET: List available teachers in system
        teachers = User.objects.filter(role=User.Role.TEACHER, status=User.Status.ACTIVE).exclude(id=request.user.id)
        shared_ids = list(exam.shared_teachers.values_list('id', flat=True))
        return Response({
            "exam_id": exam.id,
            "exam_title": exam.title,
            "is_shared_with_all_teachers": exam.is_shared_with_all_teachers,
            "shared_teacher_ids": shared_ids,
            "available_teachers": [
                {
                    "id": t.id,
                    "full_name": t.full_name,
                    "username": t.username,
                    "email": t.email,
                    "is_shared": t.id in shared_ids
                } for t in teachers
            ]
        })

    @action(detail=True, methods=['get'])
    def export_docx(self, request, pk=None):
        from urllib.parse import quote
        from django.http import HttpResponse
        from .template_generator import generate_exam_docx

        exam = self.get_object()
        buffer = generate_exam_docx(exam)

        safe_title = (exam.title or f"De_thi_{exam.id}").strip()
        encoded_name = quote(f"{safe_title}.docx")
        response = HttpResponse(
            buffer.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        )
        response['Content-Disposition'] = f'attachment; filename="exam_{exam.id}.docx"; filename*=UTF-8\'\'{encoded_name}'
        return response


class QuestionViewSet(viewsets.ModelViewSet):
    serializer_class = QuestionSerializer
    permission_classes = [IsTeacherOrAdmin]  # Chặn student xem đáp án (is_correct/explanation)

    def get_queryset(self):
        user = self.request.user
        qs = Question.objects.all()
        
        # Admin thấy toàn bộ, Teacher chỉ thấy câu hỏi thuộc đề của mình hoặc được share
        if user.role != 'ADMIN':
            qs = qs.filter(
                models.Q(exam__creator=user) | 
                models.Q(exam__shared_teachers=user) |
                models.Q(exam__is_shared_with_all_teachers=True)
            ).distinct()

        exam_id = self.request.query_params.get('exam_id')
        if exam_id:
            qs = qs.filter(exam_id=exam_id)
        return qs

    def perform_create(self, serializer):
        exam = serializer.validated_data.get('exam')
        user = self.request.user
        if user.role != 'ADMIN' and exam.creator != user and user not in exam.shared_teachers.all() and not exam.is_shared_with_all_teachers:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Bạn không có quyền thêm câu hỏi vào đề thi này.")
        serializer.save()

    @action(detail=True, methods=['post'])
    def save_to_bank(self, request, pk=None):
        question = self.get_object()
        
        # Format options for AI
        options_text = []
        for opt in question.options.all():
            options_text.append(f"{opt.label}: {opt.content} ({'Đúng' if opt.is_correct else 'Sai'})")
            
        from .ai_solver import AISolverEngine
        from .models import UserAISetting, BankQuestion, BankQuestionOption
        
        # 1. Gọi AI để phân loại (nếu admin/giáo viên cấu hình)
        try:
            ai_setting = UserAISetting.objects.get(user=request.user)
            ai_result = AISolverEngine.classify_question(
                provider=ai_setting.provider,
                api_key=ai_setting.get_api_key(),
                model=ai_setting.model,
                base_url=ai_setting.base_url,
                question_text=question.content,
                options=options_text
            )
            comp_cat = ai_result['competency_category']
            diff_level = ai_result['difficulty_level']
        except UserAISetting.DoesNotExist:
            comp_cat = question.competency_category
            diff_level = question.difficulty_level
            
        # 2. Copy sang Ngân hàng
        bank_q = BankQuestion.objects.create(
            creator=request.user,
            part_type=question.part_type,
            branch=question.branch,
            content=question.content,
            code_snippet=question.code_snippet,
            code_language=question.code_language,
            competency_category=comp_cat,
            difficulty_level=diff_level,
            explanation=question.explanation
        )
        
        for opt in question.options.all():
            BankQuestionOption.objects.create(
                question=bank_q,
                label=opt.label,
                content=opt.content,
                code_snippet=opt.code_snippet,
                is_correct=opt.is_correct,
                order_index=opt.order_index,
                explanation=opt.explanation
            )
            
        return Response({
            "message": f"Đã lưu vào Ngân hàng! AI nhận diện: {bank_q.get_competency_category_display()} - Mức {bank_q.get_difficulty_level_display()}.",
            "bank_question_id": bank_q.id,
            "competency_category": comp_cat,
            "difficulty_level": diff_level
        })


class VerifyAccessCodeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, exam_id):
        exam = get_object_or_404(Exam, id=exam_id, is_active=True)
        if exam.access_type != Exam.AccessType.PROTECTED:
            return Response({"valid": True, "message": "Đề thi không yêu cầu mật khẩu."})

        code = request.data.get('access_code', '').strip()
        # So sánh timing-safe chống timing attack
        import hmac
        if hmac.compare_digest(code, exam.access_code):
            return Response({"valid": True, "message": "Mã truy cập chính xác."})
        return Response(
            {"valid": False, "detail": "Mã truy cập / Mật khẩu đề thi không đúng."},
            status=status.HTTP_400_BAD_REQUEST
        )


class QuickJoinExamView(APIView):
    """
    API Tra cứu siêu tốc và tham gia ca thi qua mã (Exam ID, Access Code, Room Code, hoặc Tên đề)
    Hỗ trợ cả người dùng chưa đăng nhập (để kiểm tra sự tồn tại của mã) và học sinh đã đăng nhập.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        raw_code = str(request.data.get('code', '')).strip()
        access_password = str(request.data.get('access_code', '')).strip()
        if not raw_code:
            return Response(
                {"success": False, "detail": "Vui lòng nhập mã phòng thi hoặc mã đề thi."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # ===== BƯỚC 0: Kiểm tra có phải Mã Ca thi (Room Code) không =====
        sitting = ExamSitting.objects.filter(
            room_code__iexact=raw_code, is_active=True
        ).first()
        if sitting:
            return self._handle_sitting_join(request, sitting, access_password)

        # ===== Tiếp tục logic cũ: tìm đề đơn lẻ =====
        # Không cho phép join trực tiếp vào đề thi đơn lẻ nếu nó đang nằm trong 1 ca thi hoạt động
        assigned_exams = Exam.objects.filter(is_active=True, is_assigned=True).exclude(sittings__is_active=True)

        matched_exam = None

        # 1. Thử tìm theo ID nếu là chữ số
        if raw_code.isdigit():
            matched_exam = assigned_exams.filter(id=int(raw_code)).first()

        # 2. Thử tìm theo Access Code (chính xác không phân biệt hoa thường)
        if not matched_exam:
            matched_exam = assigned_exams.filter(access_code__iexact=raw_code).first()

        # 3. Thử tìm theo Tiêu đề chính xác
        if not matched_exam:
            matched_exam = assigned_exams.filter(title__iexact=raw_code).first()

        # 4. Thử tìm theo Tiêu đề chứa từ khóa
        if not matched_exam:
            title_matches = assigned_exams.filter(title__icontains=raw_code)
            if title_matches.count() == 1:
                matched_exam = title_matches.first()

        if not matched_exam:
            return Response({
                "success": False,
                "status": "NOT_FOUND",
                "detail": f"Không tìm thấy ca thi nào khớp với mã '{raw_code}'. Vui lòng kiểm tra lại mã do Thầy/Cô cung cấp."
            }, status=status.HTTP_404_NOT_FOUND)

        # Nếu chưa đăng nhập
        if not request.user or not request.user.is_authenticated:
            return Response({
                "success": True,
                "status": "REQUIRE_LOGIN",
                "exam_id": matched_exam.id,
                "title": matched_exam.title,
                "duration_minutes": matched_exam.duration_minutes,
                "access_type": matched_exam.access_type,
                "detail": f"Đã tìm thấy đề thi '{matched_exam.title}'. Vui lòng đăng nhập để bắt đầu làm bài."
            })

        user = request.user

        # Nếu là Giáo viên hoặc Admin: Cho phép xem/thử
        if user.role in [User.Role.ADMIN, User.Role.TEACHER] or user.is_superuser:
            return Response({
                "success": True,
                "status": "CAN_ENTER",
                "exam_id": matched_exam.id,
                "title": matched_exam.title,
                "duration_minutes": matched_exam.duration_minutes,
                "message": f"Chào Thầy/Cô, ca thi '{matched_exam.title}' sẵn sàng."
            })

        # Đối với Học sinh: Kiểm tra phân quyền đa trường & lớp học thống nhất
        from .access_policy import is_student_eligible_for_exam
        eligible, reason = is_student_eligible_for_exam(user, matched_exam)
        if not eligible:
            return Response({
                "success": False,
                "status": "CLASS_NOT_ALLOWED",
                "detail": reason,
            }, status=status.HTTP_403_FORBIDDEN)

        # Kiểm tra hạn chót nộp bài (nếu chưa có phiên IN_PROGRESS)
        from django.utils import timezone
        from assessment.models import ExamSession
        now = timezone.now()
        in_progress = ExamSession.objects.filter(
            exam=matched_exam,
            student=user,
            status=ExamSession.Status.IN_PROGRESS
        ).first()

        if matched_exam.assigned_end_time and now > matched_exam.assigned_end_time and not in_progress:
            end_str = matched_exam.assigned_end_time.strftime("%H:%M ngày %d/%m/%Y")
            return Response({
                "success": False,
                "status": "EXPIRED",
                "detail": f"Ca thi '{matched_exam.title}' đã kết thúc lúc {end_str}."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Kiểm tra mật khẩu vào thi (Access Code)
        if matched_exam.access_type == Exam.AccessType.PROTECTED and matched_exam.access_code:
            import hmac
            provided_pass = access_password or raw_code
            if not hmac.compare_digest(provided_pass.strip(), matched_exam.access_code.strip()):
                return Response({
                    "success": True,
                    "status": "NEED_PASSWORD",
                    "exam_id": matched_exam.id,
                    "title": matched_exam.title,
                    "duration_minutes": matched_exam.duration_minutes,
                    "detail": "Đề thi yêu cầu Mật khẩu ca thi."
                })

        # Kiểm tra số lần làm bài
        completed_sessions = ExamSession.objects.filter(
            exam=matched_exam,
            student=user,
            status__in=[ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]
        ).count()

        if matched_exam.max_attempts and completed_sessions >= matched_exam.max_attempts and not in_progress:
            return Response({
                "success": False,
                "status": "MAX_ATTEMPTS_REACHED",
                "detail": f"Bạn đã hoàn thành tối đa số lượt thi cho phép ({matched_exam.max_attempts}/{matched_exam.max_attempts} lượt) cho đề thi này."
            }, status=status.HTTP_400_BAD_REQUEST)

        is_lobby = bool(matched_exam.assigned_start_time and now < matched_exam.assigned_start_time and not in_progress)
        return Response({
            "success": True,
            "status": "CAN_ENTER",
            "is_lobby": is_lobby,
            "exam_id": matched_exam.id,
            "title": matched_exam.title,
            "duration_minutes": matched_exam.duration_minutes,
            "message": (
                f"Đề thi '{matched_exam.title}' chưa đến giờ mở — đang chuyển vào Phòng chờ thi..."
                if is_lobby
                else f"Ca thi '{matched_exam.title}' hợp lệ. Đang vào phòng thi..."
            )
        })

    def _handle_sitting_join(self, request, sitting, access_password):
        """Xử lý tham gia Ca thi: kiểm tra quyền, thời gian, mật khẩu, phân đề"""
        from django.utils import timezone
        from assessment.models import ExamSession
        import hmac

        # Nếu chưa đăng nhập
        if not request.user or not request.user.is_authenticated:
            return Response({
                "success": True,
                "status": "REQUIRE_LOGIN",
                "sitting_id": sitting.id,
                "sitting_name": sitting.name,
                "room_code": sitting.room_code,
                "detail": f"Đã tìm thấy Ca thi '{sitting.name}'. Vui lòng đăng nhập để bắt đầu làm bài."
            })

        user = request.user

        # Giáo viên/Admin → cho xem thông tin ca thi
        if user.role in [User.Role.ADMIN, User.Role.TEACHER] or user.is_superuser:
            return Response({
                "success": True,
                "status": "SITTING_INFO",
                "sitting_id": sitting.id,
                "sitting_name": sitting.name,
                "room_code": sitting.room_code,
                "exams_count": sitting.exams.count(),
                "total_students": sitting.assignments.count(),
                "message": f"Chào Thầy/Cô, Ca thi '{sitting.name}' có {sitting.exams.count()} đề thi."
            })

        # ===== Kiểm tra Học sinh =====
        from .access_policy import is_student_eligible_for_sitting
        eligible, reason = is_student_eligible_for_sitting(user, sitting)
        if not eligible:
            return Response({
                "success": False,
                "status": "CLASS_NOT_ALLOWED",
                "detail": reason,
            }, status=status.HTTP_403_FORBIDDEN)

        # Kiểm tra hạn chót (nếu chưa có phiên đang làm dở trong ca thi này)
        now = timezone.now()
        has_in_progress = ExamSession.objects.filter(
            student=user,
            exam__in=sitting.exams.all(),
            status=ExamSession.Status.IN_PROGRESS,
        ).exists()

        if sitting.end_time and now > sitting.end_time and not has_in_progress:
            end_str = sitting.end_time.strftime("%H:%M ngày %d/%m/%Y")
            return Response({
                "success": False,
                "status": "EXPIRED",
                "detail": f"Ca thi '{sitting.name}' đã kết thúc lúc {end_str}."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Kiểm tra mật khẩu ca thi
        if sitting.password:
            provided_pass = access_password
            if not provided_pass or not hmac.compare_digest(provided_pass.strip(), sitting.password.strip()):
                return Response({
                    "success": True,
                    "status": "NEED_PASSWORD",
                    "sitting_id": sitting.id,
                    "sitting_name": sitting.name,
                    "room_code": sitting.room_code,
                    "detail": "Ca thi yêu cầu nhập Mật khẩu."
                })

        # Phân phối đề cho học sinh
        assigned_exam = sitting.get_exam_for_student(user)

        selected_exam_id = request.data.get('selected_exam_id')
        if assigned_exam is None and sitting.distribution_mode == ExamSitting.DistributionMode.MANUAL and selected_exam_id:
            try:
                chosen = sitting.exams.get(id=selected_exam_id, is_active=True)
                from .models import SittingAssignment
                SittingAssignment.objects.create(sitting=sitting, student=user, exam=chosen)
                assigned_exam = chosen
            except Exception:
                pass

        if assigned_exam is None:
            if sitting.distribution_mode == ExamSitting.DistributionMode.MANUAL:
                exam_choices = [
                    {'id': e.id, 'title': e.title, 'duration_minutes': e.duration_minutes}
                    for e in sitting.exams.filter(is_active=True).order_by('id')
                ]
                return Response({
                    "success": True,
                    "status": "CHOOSE_EXAM",
                    "sitting_id": sitting.id,
                    "sitting_name": sitting.name,
                    "exam_choices": exam_choices,
                    "detail": "Vui lòng chọn một đề thi."
                })
            return Response({
                "success": False,
                "detail": "Ca thi chưa có đề thi nào. Vui lòng liên hệ Thầy/Cô."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Kiểm tra số lần làm bài cho đề đã phân
        completed = ExamSession.objects.filter(
            exam=assigned_exam,
            student=user,
            status__in=[ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]
        ).count()

        in_progress = ExamSession.objects.filter(
            exam=assigned_exam,
            student=user,
            status=ExamSession.Status.IN_PROGRESS
        ).first()

        if sitting.max_attempts and completed >= sitting.max_attempts and not in_progress:
            return Response({
                "success": False,
                "status": "MAX_ATTEMPTS_REACHED",
                "detail": f"Bạn đã hoàn thành tối đa {sitting.max_attempts} lượt thi cho Ca thi này."
            }, status=status.HTTP_400_BAD_REQUEST)

        is_lobby = bool(sitting.start_time and now < sitting.start_time and not in_progress)
        return Response({
            "success": True,
            "status": "CAN_ENTER",
            "is_lobby": is_lobby,
            "exam_id": assigned_exam.id,
            "title": assigned_exam.title,
            "duration_minutes": assigned_exam.duration_minutes,
            "sitting_id": sitting.id,
            "sitting_name": sitting.name,
            "message": (
                f"Ca thi '{sitting.name}' chưa đến giờ mở — đang chuyển vào Phòng chờ thi với đề '{assigned_exam.title}'..."
                if is_lobby
                else f"Ca thi '{sitting.name}' — Bạn được phân đề '{assigned_exam.title}'. Đang vào phòng thi..."
            )
        })


from rest_framework.parsers import MultiPartParser, FormParser, JSONParser

class ImportDocxExamView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        if not (request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser):
            return Response({"detail": "Chỉ có Giáo viên hoặc Super Admin mới có quyền import đề."}, status=status.HTTP_403_FORBIDDEN)

        uploaded_file = request.FILES.get('file')
        raw_text = request.data.get('text', '').strip()
        action = request.data.get('action', 'preview') # 'preview' or 'save'

        if not uploaded_file and not raw_text:
            return Response({"detail": "Vui lòng đính kèm file Word (.docx) hoặc dán văn bản đề thi."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            if uploaded_file:
                # Check filename extension (.docx, .doc, .pdf)
                fname_lower = uploaded_file.name.lower()
                if fname_lower.endswith('.pdf'):
                    parsed_data = DocxExamParser.parse_pdf_file(uploaded_file)
                elif fname_lower.endswith('.docx'):  # M4: .doc gây crash BadZipFile, chỉ hỗ trợ .docx
                    parsed_data = DocxExamParser.parse_docx_file(uploaded_file)
                else:
                    return Response({"detail": "Vui lòng chọn file định dạng Microsoft Word (.docx) hoặc Adobe PDF (.pdf)."}, status=status.HTTP_400_BAD_REQUEST)
            else:
                parsed_data = DocxExamParser.parse_raw_text(raw_text)
        except Exception as e:
            logger.exception(
                "ImportDocxExamView failed for %s",
                getattr(uploaded_file, 'name', 'raw_text'),
            )
            return Response(
                {
                    "detail": (
                        f"Không thể đọc file đề thi. Vui lòng kiểm tra định dạng file Word/PDF "
                        f"({type(e).__name__}: {str(e)})."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if action == 'preview':
            return Response(parsed_data)

        # Action == 'save': Create or Update Exam & Questions in DB
        # Use extracted title, fallback to default if missing
        exam_meta = parsed_data.get('exam_metadata', {})
        custom_title = request.data.get('title', '').strip() or exam_meta.get('title', 'ĐỀ KIỂM TRA HỌC SINH GIỎI MÔN TIN HỌC')
        matrix_preset = request.data.get('matrix_preset') or exam_meta.get('matrix_preset', 'HSG_QUAT_LAM')
        default_type = Exam.ExamType.TN_THPT if matrix_preset == 'BGD_2025' else Exam.ExamType.HSG
        exam_type = request.data.get('exam_type') or exam_meta.get('exam_type') or default_type
        default_duration = 50 if exam_type == Exam.ExamType.TN_THPT else 60
        duration_minutes = int(request.data.get('duration_minutes') or exam_meta.get('duration_minutes') or default_duration)
        access_type = request.data.get('access_type', Exam.AccessType.PUBLIC)
        access_code = request.data.get('access_code', '')
        shuffle_questions = bool(request.data.get('shuffle_questions', False))
        shuffle_options = bool(request.data.get('shuffle_options', False))
        # L2: Kiểm tra None thay vì dùng or (giá trị 0 là falsy, bị ghi đè sai)
        p1_val = request.data.get('part1_total_points')
        part1_total_points = float(p1_val) if p1_val not in [None, ''] else float(exam_meta.get('part1_total_points', 12.0))
        p2_val = request.data.get('part2_total_points')
        part2_total_points = float(p2_val) if p2_val not in [None, ''] else float(exam_meta.get('part2_total_points', 8.0))
        tp_val = request.data.get('total_points')
        total_points = float(tp_val) if tp_val not in [None, ''] else float(exam_meta.get('total_points', round(part1_total_points + part2_total_points, 2)))

        # Automatically adjust points if there are no Part II questions in the payload
        questions_payload = request.data.get('questions')
        if isinstance(questions_payload, list) and len(questions_payload) > 0:
            final_questions_check = questions_payload
        else:
            final_questions_check = parsed_data.get('questions', [])

        has_part1 = any(q.get('part_type') == 'PART_I' for q in final_questions_check)
        has_part2 = any(q.get('part_type') == 'PART_II' for q in final_questions_check)
        
        if not has_part1:
            part1_total_points = 0.0
        if not has_part2:
            part2_total_points = 0.0
            
        if not has_part1 or not has_part2:
            total_points = round(part1_total_points + part2_total_points, 2)

        folder_id = request.data.get('folder_id') or request.data.get('folder')
        target_folder = None
        if folder_id:
            try:
                target_folder = ExamFolder.objects.get(id=int(folder_id))
            except (ExamFolder.DoesNotExist, ValueError):
                pass

        from django.db import transaction

        questions_payload = request.data.get('questions')
        if isinstance(questions_payload, list) and len(questions_payload) > 0:
            final_questions = questions_payload
        else:
            final_questions = parsed_data.get('questions', [])

        existing_exam_id = request.data.get('exam_id')
        with transaction.atomic():
            if existing_exam_id:
                exam = get_object_or_404(Exam, id=existing_exam_id)
                if exam.creator != request.user and request.user.role != User.Role.ADMIN and not request.user.is_superuser:  # M5: bỏ guard exam.creator để chặn orphan bypass
                    return Response({"detail": "Bạn chỉ có thể chỉnh sửa đề thi do chính mình tạo ra."}, status=status.HTTP_403_FORBIDDEN)
                exam.title = custom_title
                exam.exam_type = exam_type
                exam.duration_minutes = duration_minutes
                exam.matrix_preset = matrix_preset
                exam.access_type = access_type
                exam.shuffle_questions = shuffle_questions
                exam.shuffle_options = shuffle_options
                exam.part1_total_points = part1_total_points
                exam.part2_total_points = part2_total_points
                exam.total_points = total_points
                if target_folder:
                    exam.folder = target_folder
                elif folder_id in ['none', 'null', 0, '0']:
                    exam.folder = None
                if access_code:
                    exam.access_code = access_code
                exam.save()

                # Update existing Question & QuestionOption records in-place instead of
                # deleting all questions, which would CASCADE-delete StudentAnswer rows!
                existing_questions = list(exam.questions.prefetch_related('options').all())
                existing_by_id = {q.id: q for q in existing_questions}
                existing_by_key = {(q.part_type, q.order_index, q.branch): q for q in existing_questions}
                existing_by_order = {(q.part_type, q.order_index): q for q in existing_questions}
            else:
                exam = Exam.objects.create(
                    title=custom_title,
                    description=f"Đề thi gồm {parsed_data['summary']['total_questions']} câu hỏi.",
                    creator=request.user,
                    folder=target_folder,
                    exam_type=exam_type,
                    duration_minutes=duration_minutes,
                    matrix_preset=matrix_preset,
                    access_type=access_type,
                    access_code=access_code,
                    shuffle_questions=shuffle_questions,
                    shuffle_options=shuffle_options,
                    part1_total_points=part1_total_points,
                    part2_total_points=part2_total_points,
                    total_points=total_points,
                    is_active=True
                )
                existing_by_id = {}
                existing_by_key = {}
                existing_by_order = {}

            kept_question_ids = set()

            for q_data in final_questions:
                default_pt = 0.50 if q_data['part_type'] == Question.PartType.PART_I else 2.00
                q_point = q_data.get('point')
                if q_point is None or q_point == '':
                    q_point = default_pt
                else:
                    q_point = float(q_point)

                part_type = q_data['part_type']
                branch = q_data.get('branch', Question.Branch.COMMON)
                order_index = q_data.get('order_index', 1)

                question = None
                q_id = q_data.get('id')
                if q_id and q_id in existing_by_id and q_id not in kept_question_ids:
                    question = existing_by_id[q_id]
                elif (part_type, order_index, branch) in existing_by_key:
                    cand = existing_by_key[(part_type, order_index, branch)]
                    if cand.id not in kept_question_ids:
                        question = cand
                elif (part_type, order_index) in existing_by_order:
                    cand = existing_by_order[(part_type, order_index)]
                    if cand.id not in kept_question_ids:
                        question = cand

                q_cat = q_data.get('competency_category')
                if not q_cat:
                    from .competency_classifier import infer_competency_category
                    q_cat = infer_competency_category(
                        content=q_data.get('content', ''),
                        code_snippet=q_data.get('code_snippet', ''),
                        code_language=q_data.get('code_language', 'python'),
                        branch=branch,
                        options_texts=[o.get('content', '') for o in q_data.get('options', [])],
                        explanation=q_data.get('explanation', ''),
                    )

                if question is not None:
                    question.part_type = part_type
                    question.branch = branch
                    question.order_index = order_index
                    question.point = q_point
                    question.content = q_data['content']
                    question.code_snippet = q_data.get('code_snippet', '')
                    question.code_language = q_data.get('code_language', 'python')
                    question.competency_category = q_cat
                    question.difficulty_level = q_data.get('difficulty_level', 'TH')
                    question.explanation = q_data.get('explanation', '')
                    question.save()
                else:
                    question = Question.objects.create(
                        exam=exam,
                        part_type=part_type,
                        branch=branch,
                        order_index=order_index,
                        point=q_point,
                        content=q_data['content'],
                        code_snippet=q_data.get('code_snippet', ''),
                        code_language=q_data.get('code_language', 'python'),
                        competency_category=q_cat,
                        difficulty_level=q_data.get('difficulty_level', 'TH'),
                        explanation=q_data.get('explanation', '')
                    )

                kept_question_ids.add(question.id)

                # Sync options in-place so existing StudentAnswer.selected_option & part2_answers stay valid
                existing_opts = list(question.options.all())
                opts_by_id = {opt.id: opt for opt in existing_opts}
                opts_by_label = {opt.label.upper(): opt for opt in existing_opts}
                kept_opt_ids = set()

                for opt_data in q_data.get('options', []):
                    opt_label = opt_data['label']
                    opt_id = opt_data.get('id')
                    opt_obj = None
                    if opt_id and opt_id in opts_by_id and opt_id not in kept_opt_ids:
                        opt_obj = opts_by_id[opt_id]
                    elif opt_label.upper() in opts_by_label:
                        cand_opt = opts_by_label[opt_label.upper()]
                        if cand_opt.id not in kept_opt_ids:
                            opt_obj = cand_opt

                    if opt_obj is not None:
                        opt_obj.label = opt_label
                        opt_obj.content = opt_data['content']
                        opt_obj.is_correct = opt_data.get('is_correct', False)
                        opt_obj.order_index = opt_data.get('order_index', 1)
                        opt_obj.explanation = opt_data.get('explanation', '')
                        opt_obj.save()
                    else:
                        opt_obj = QuestionOption.objects.create(
                            question=question,
                            label=opt_label,
                            content=opt_data['content'],
                            is_correct=opt_data.get('is_correct', False),
                            order_index=opt_data.get('order_index', 1),
                            explanation=opt_data.get('explanation', '')
                        )
                    kept_opt_ids.add(opt_obj.id)

                if existing_opts:
                    question.options.exclude(id__in=kept_opt_ids).delete()

            if existing_exam_id:
                exam.questions.exclude(id__in=kept_question_ids).delete()

        from assessment.matrix_engine import ScoringMatrixEngine
        regrade_summary = None
        if existing_exam_id:
            regrade_summary = ScoringMatrixEngine.regrade_all_sessions_for_exam(exam.id)

        msg = f"Cập nhật đề thi thành công! Đã đồng bộ {parsed_data['summary']['total_questions']} câu hỏi." if existing_exam_id else f"Nhập đề thi thành công! Đã tạo {parsed_data['summary']['total_questions']} câu hỏi."
        if regrade_summary and regrade_summary['score_changed_count'] > 0:
            msg += f" Đã tự động chấm lại {regrade_summary['regraded_sessions_count']} bài làm và cập nhật điểm cho {regrade_summary['score_changed_count']} học sinh theo đáp án mới!"

        return Response({
            "message": msg,
            "exam_id": exam.id,
            "exam": ExamSerializer(exam).data,
            "summary": parsed_data['summary'],
            "warnings": parsed_data['warnings'],
            "regrade_summary": regrade_summary
        }, status=status.HTTP_200_OK if existing_exam_id else status.HTTP_201_CREATED)


class DownloadDocxTemplateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.http import HttpResponse
        from .template_generator import generate_exam_docx_template

        buffer = generate_exam_docx_template()
        response = HttpResponse(
            buffer.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        )
        response['Content-Disposition'] = 'attachment; filename="Mau_De_Thi_HSG_THPT_Quat_Lam.docx"'
        return response


class UploadExamImageView(APIView):
    permission_classes = [IsTeacherOrAdmin]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        import os
        import uuid
        from datetime import datetime
        from django.conf import settings
        from django.core.files.storage import default_storage
        from django.core.files.base import ContentFile

        file = request.FILES.get('image') or request.FILES.get('file')
        if not file:
            return Response({'detail': 'Vui lòng chọn hình ảnh để tải lên.'}, status=status.HTTP_400_BAD_REQUEST)

        # Security: File size limit (5MB)
        MAX_UPLOAD_SIZE = 5 * 1024 * 1024
        if file.size > MAX_UPLOAD_SIZE:
            return Response({'detail': 'Kích thước file vượt quá giới hạn 5MB.'}, status=status.HTTP_400_BAD_REQUEST)

        # Generate safe unique filename
        ext = os.path.splitext(file.name)[1].lower() if file.name else '.png'
        if ext not in ['.png', '.jpg', '.jpeg', '.gif', '.webp']:
            ext = '.png'

        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        unique_id = uuid.uuid4().hex[:8]
        filename = f"exam_img_{timestamp}_{unique_id}{ext}"
        relative_path = os.path.join('exam_images', filename)

        saved_path = default_storage.save(relative_path, ContentFile(file.read()))
        media_url = default_storage.url(saved_path)

        return Response({
            'url': media_url,
            'filename': filename,
            'markdown': f"![Hình ảnh]({media_url})"
        }, status=status.HTTP_201_CREATED)


class AISettingsView(APIView):
    """
    API for managing User AI Configuration, secure key storage and teacher permission sharing.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        ai_setting, _ = UserAISetting.objects.get_or_create(user=user)
        is_admin = user.is_superuser or user.role == User.Role.ADMIN

        # Find the Super Admin AI Setting
        admin_user = User.objects.filter(models.Q(role=User.Role.ADMIN) | models.Q(is_superuser=True)).first()
        admin_setting = None
        if admin_user:
            admin_setting, _ = UserAISetting.objects.get_or_create(user=admin_user)

        teachers_access_list = []
        if is_admin and admin_setting:
            teachers = User.objects.filter(role=User.Role.TEACHER).order_by('full_name', 'username')
            allowed_ids = set(admin_setting.allowed_teachers.values_list('id', flat=True))
            for t in teachers:
                teachers_access_list.append({
                    'id': t.id,
                    'username': t.username,
                    'full_name': t.full_name or t.username,
                    'email': t.email,
                    'school': t.school,
                    'class_name': t.class_name,
                    'status': t.status,
                    'is_granted': t.id in allowed_ids
                })

        is_granted_shared_access = False
        admin_has_api = False
        admin_provider = 'gemini'
        admin_model = 'gemini-2.5-flash'

        if admin_setting:
            admin_has_api = bool(admin_setting.get_api_key())
            admin_provider = admin_setting.provider
            admin_model = admin_setting.model
            if is_admin:
                is_granted_shared_access = True
            elif admin_setting.share_with_teachers:
                is_granted_shared_access = admin_setting.allowed_teachers.filter(id=user.id).exists()

        return Response({
            'user_settings': {
                'provider': ai_setting.provider,
                'model': ai_setting.model,
                'base_url': ai_setting.base_url,
                'auto_explain': ai_setting.auto_explain,
                'share_with_teachers': ai_setting.share_with_teachers,
                'use_shared_admin_api': ai_setting.use_shared_admin_api,
                'has_api_key': bool(ai_setting.get_api_key()),
                'masked_api_key': ai_setting.get_masked_api_key(),
            },
            'is_admin': is_admin,
            'shared_admin_info': {
                'admin_name': admin_user.full_name or admin_user.username if admin_user else 'Super Admin (Thầy Công)',
                'admin_has_api': admin_has_api,
                'admin_provider': admin_provider,
                'admin_model': admin_model,
                'is_granted_shared_access': is_granted_shared_access,
            },
            'teachers_access_list': teachers_access_list,
        })

    def post(self, request):
        user = request.user
        ai_setting, _ = UserAISetting.objects.get_or_create(user=user)
        data = request.data
        is_admin = user.is_superuser or user.role == User.Role.ADMIN

        if 'provider' in data:
            ai_setting.provider = data['provider']
        if 'model' in data:
            ai_setting.model = data['model']
        if 'base_url' in data:
            ai_setting.base_url = data['base_url']
        if 'auto_explain' in data:
            ai_setting.auto_explain = bool(data['auto_explain'])
        if 'use_shared_admin_api' in data:
            ai_setting.use_shared_admin_api = bool(data['use_shared_admin_api'])

        if is_admin and 'share_with_teachers' in data:
            ai_setting.share_with_teachers = bool(data['share_with_teachers'])

        # Update API key if provided and not masked — mã hóa trước khi lưu
        new_api_key = data.get('api_key')
        if new_api_key is not None:
            new_api_key = str(new_api_key).strip()
            if new_api_key and '••••' not in new_api_key:
                ai_setting.set_api_key(new_api_key)
            elif new_api_key == '' and data.get('clear_key', False):
                ai_setting.api_key = ''

        ai_setting.save()
        return Response({
            'message': 'Đã lưu cài đặt AI thành công!',
            'user_settings': {
                'provider': ai_setting.provider,
                'model': ai_setting.model,
                'base_url': ai_setting.base_url,
                'auto_explain': ai_setting.auto_explain,
                'share_with_teachers': ai_setting.share_with_teachers,
                'use_shared_admin_api': ai_setting.use_shared_admin_api,
                'has_api_key': bool(ai_setting.get_api_key()),
                'masked_api_key': ai_setting.get_masked_api_key(),
            }
        })


class AIToggleTeacherAccessView(APIView):
    """
    Super Admin API to grant or revoke AI sharing permission for teachers.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if not (request.user.is_superuser or request.user.role == User.Role.ADMIN):
            return Response({"detail": "Chỉ có Super Admin mới có quyền phân quyền chia sẻ API."}, status=status.HTTP_403_FORBIDDEN)

        admin_setting, _ = UserAISetting.objects.get_or_create(user=request.user)

        grant_all = request.data.get('grant_all')
        if grant_all is not None:
            teachers = User.objects.filter(role=User.Role.TEACHER)
            if grant_all:
                admin_setting.allowed_teachers.add(*teachers)
                admin_setting.share_with_teachers = True
                admin_setting.save()
                msg = f"✓ Đã cấp quyền sử dụng API của Super Admin cho tất cả {teachers.count()} giáo viên!"
            else:
                admin_setting.allowed_teachers.clear()
                admin_setting.save()
                msg = "✓ Đã thu hồi quyền sử dụng API của tất cả giáo viên."
            return Response({'message': msg, 'allowed_count': admin_setting.allowed_teachers.count()})

        teacher_id = request.data.get('teacher_id')
        granted = bool(request.data.get('granted', True))

        if not teacher_id:
            return Response({"detail": "Thiếu teacher_id."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            teacher = User.objects.get(id=teacher_id, role=User.Role.TEACHER)
        except User.DoesNotExist:
            return Response({"detail": "Không tìm thấy tài khoản giáo viên."}, status=status.HTTP_404_NOT_FOUND)

        if granted:
            admin_setting.allowed_teachers.add(teacher)
            admin_setting.share_with_teachers = True
            admin_setting.save()
            msg = f"✓ Đã cấp quyền sử dụng API của Super Admin cho giáo viên {teacher.full_name or teacher.username}!"
        else:
            admin_setting.allowed_teachers.remove(teacher)
            admin_setting.save()
            msg = f"✓ Đã thu hồi quyền sử dụng API của giáo viên {teacher.full_name or teacher.username}."

        return Response({'message': msg, 'teacher_id': teacher.id, 'is_granted': granted})


def resolve_ai_credentials(user, requested_use_shared=None, requested_provider=None, requested_model=None, requested_api_key=None, requested_base_url=None):
    ai_setting, _ = UserAISetting.objects.get_or_create(user=user)
    is_admin = user.is_superuser or user.role == User.Role.ADMIN

    use_shared = requested_use_shared if requested_use_shared is not None else ai_setting.use_shared_admin_api

    if use_shared and not is_admin:
        admin_user = User.objects.filter(models.Q(role=User.Role.ADMIN) | models.Q(is_superuser=True)).first()
        if not admin_user:
            raise RuntimeError("Hệ thống chưa thiết lập tài khoản Super Admin.")
        admin_setting, _ = UserAISetting.objects.get_or_create(user=admin_user)

        if not admin_setting.share_with_teachers or not admin_setting.allowed_teachers.filter(id=user.id).exists():
            raise PermissionError("Bạn chưa được Super Admin (Thầy Công) cấp quyền sử dụng API dùng chung! Vui lòng liên hệ Admin hoặc sử dụng API Key cá nhân của bạn.")

        admin_key = admin_setting.get_api_key()
        if not admin_key:
            raise RuntimeError("Super Admin chưa cấu hình API Key trong hệ thống.")

        return {
            'provider': requested_provider or admin_setting.provider,
            'api_key': admin_key,
            'model': requested_model or admin_setting.model,
            'base_url': requested_base_url if requested_base_url is not None else admin_setting.base_url,
            'is_shared': True
        }

    key = requested_api_key if (requested_api_key and '••••' not in requested_api_key) else ai_setting.get_api_key()
    if not key:
        raise RuntimeError("Bạn chưa thiết lập API Key cá nhân. Vui lòng mở Cài đặt AI để nhập API Key hoặc chọn 'Sử dụng API của Super Admin chia sẻ'.")

    return {
        'provider': requested_provider or ai_setting.provider,
        'api_key': key,
        'model': requested_model or ai_setting.model,
        'base_url': requested_base_url if requested_base_url is not None else ai_setting.base_url,
        'is_shared': False
    }


class AITestConnectionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from .ai_solver import AISolverEngine

        requested_provider = request.data.get('provider')
        requested_api_key = request.data.get('api_key', '').strip()
        requested_model = request.data.get('model', '').strip() or None
        requested_base_url = request.data.get('base_url', '').strip() or None
        requested_use_shared = request.data.get('use_shared_admin_api')

        try:
            creds = resolve_ai_credentials(
                user=request.user,
                requested_use_shared=requested_use_shared,
                requested_provider=requested_provider,
                requested_model=requested_model,
                requested_api_key=requested_api_key,
                requested_base_url=requested_base_url
            )
        except PermissionError as pe:
            return Response({'success': False, 'detail': str(pe), 'error': str(pe)}, status=status.HTTP_403_FORBIDDEN)
        except Exception as e:
            return Response({'success': False, 'detail': str(e), 'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        res = AISolverEngine.test_connection(
            provider=creds['provider'],
            api_key=creds['api_key'],
            model=creds['model'],
            base_url=creds['base_url']
        )

        if not res.get('success'):
            return Response(res, status=status.HTTP_400_BAD_REQUEST)
        return Response(res, status=status.HTTP_200_OK)


class AISolveExamView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from .ai_solver import AISolverEngine

        questions = request.data.get('questions', [])
        raw_text = request.data.get('text', '')
        requested_provider = request.data.get('provider')
        requested_api_key = request.data.get('api_key', '').strip()
        requested_model = request.data.get('model', '').strip() or None
        requested_base_url = request.data.get('base_url', '').strip() or None
        requested_use_shared = request.data.get('use_shared_admin_api')

        solve_mode = request.data.get('solve_mode', 'unanswered_only') # 'unanswered_only' | 'all' | 'selected_only'
        selected_indices = request.data.get('selected_indices', None)
        include_explanations = request.data.get('include_explanations', True)

        # If raw_text was provided, parse questions first
        if not questions and raw_text:
            parsed = DocxExamParser.parse_raw_text(raw_text)
            questions = parsed.get('questions', [])

        if not questions:
            return Response({'detail': 'Không tìm thấy câu hỏi nào để giải.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            creds = resolve_ai_credentials(
                user=request.user,
                requested_use_shared=requested_use_shared,
                requested_provider=requested_provider,
                requested_model=requested_model,
                requested_api_key=requested_api_key,
                requested_base_url=requested_base_url
            )
        except PermissionError as pe:
            return Response({'success': False, 'detail': str(pe), 'error': str(pe)}, status=status.HTTP_403_FORBIDDEN)
        except Exception as e:
            return Response({'success': False, 'detail': str(e), 'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            res = AISolverEngine.solve_exam(
                questions=questions,
                provider=creds['provider'],
                api_key=creds['api_key'],
                model=creds['model'],
                base_url=creds['base_url'],
                solve_mode=solve_mode,
                selected_indices=selected_indices,
                include_explanations=include_explanations
            )
            return Response(res, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({
                'detail': str(e),
                'error': str(e)
            }, status=status.HTTP_400_BAD_REQUEST)

class ExamPreviewView(APIView):
    """
    Teacher/Admin Exam Preview API:
    Renders the exact student-facing payload (with options, KaTeX, IDE code snippets)
    without creating a DB ExamSession, without anti-cheat enforcement,
    and enriches with is_correct & explanation for teacher inspection.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, exam_id):
        from django.utils import timezone
        user = request.user
        if not (user.is_superuser or user.role in [User.Role.ADMIN, User.Role.TEACHER]):
            return Response(
                {"detail": "Chỉ có Giáo viên hoặc Quản trị viên mới có quyền xem trước đề thi."},
                status=status.HTTP_403_FORBIDDEN
            )

        exam = get_object_or_404(Exam, id=exam_id)

        # Teachers can view if creator, admin, or shared
        if not (user.is_superuser or user.role == User.Role.ADMIN or exam.creator == user or exam.shared_teachers.filter(id=user.id).exists() or exam.is_shared_with_all_teachers):
            return Response(
                {"detail": "Bạn không có quyền xem trước đề thi này."},
                status=status.HTTP_403_FORBIDDEN
            )

        # Prepare exact student exam payload
        payload = ExamSecurityService.prepare_exam_payload_for_student(
            exam=exam,
            session_id=0,
            user_id=user.id
        )

        # Enrich options with is_correct and explanations for teacher inspection!
        q_map = {q.id: q for q in exam.questions.prefetch_related('options').all()}
        opt_map = {}
        for q in q_map.values():
            for opt in q.options.all():
                opt_map[opt.id] = opt

        def enrich_question(q_dict):
            qid = q_dict.get('id')
            orig_q = q_map.get(qid)
            if orig_q:
                q_dict['explanation'] = orig_q.explanation
                for opt_dict in q_dict.get('options', []):
                    oid = opt_dict.get('id')
                    orig_opt = opt_map.get(oid)
                    if orig_opt:
                        opt_dict['is_correct'] = orig_opt.is_correct
                        opt_dict['explanation'] = orig_opt.explanation

        for q in payload.get('part1_questions', []):
            enrich_question(q)
        for q in payload.get('part2_common_questions', []):
            enrich_question(q)
        for branch_key in ['CS', 'ICT']:
            for q in payload.get('part2_branches', {}).get(branch_key, []):
                enrich_question(q)

        return Response({
            'session_id': 0,
            'is_preview': True,
            'start_time': timezone.now().isoformat(),
            'selected_branch': 'BOTH' if exam.branch_mode == Exam.BranchMode.BOTH else 'NONE',
            'violation_count': 0,
            'max_tab_violations': exam.max_tab_violations,
            'data': payload
        }, status=status.HTTP_200_OK)



class ExamAnalyticsView(APIView):
    """
    Comprehensive Exam Analytics API (Multi-school + HSG Awards + TN THPT MoET Stats):
    - Filtering by School & Class
    - Cross-school & Cross-class Comparison
    - Configurable HSG Award calculation
    - TN THPT Analytics (0.5/0.25 distribution, failing <= 1.0, CS vs ICT, NB/TH/VD/VDC, 5 competencies)
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, exam_id):
        import statistics
        from assessment.models import ExamSession, StudentAnswer
        from authentication.models import User, ClassRoom
        from .access_policy import (
            can_teacher_view_exam,
            can_teacher_control_exam,
            get_assigned_students_queryset,
            normalize_school_key,
        )
        from .hsg_report import resolve_award_config, compute_hsg_awards
        from .competency_classifier import infer_competency_category
        from django.utils import timezone

        exam = get_object_or_404(Exam.objects.select_related('creator'), id=exam_id)
        if not (request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser):
            return Response({"detail": "Chỉ có Giáo viên hoặc Super Admin mới có quyền xem phân tích đề thi."}, status=status.HTTP_403_FORBIDDEN)
        if not can_teacher_view_exam(request.user, exam):
            return Response({"detail": "Bạn không có quyền truy cập đề thi của giáo viên khác."}, status=status.HTTP_403_FORBIDDEN)

        can_control = can_teacher_control_exam(request.user, exam)
        score_released, _ = exam.are_results_released()
        active_award_cfg = resolve_award_config(exam, request.query_params)

        all_sessions = ExamSession.objects.filter(
            exam=exam,
            status__in=[ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]
        ).select_related('student', 'exam').defer(
            'draft_answers',
            'competency_scores',
            'student__password',
            'student__two_factor_secret',
            'exam__description',
            'exam__part2_matrix_rules',
        ).prefetch_related(
            'student__enrolled_classrooms',
            'answers__question__options',
        )

        # 1. Discover all available schools & classes
        school_set = set()
        class_set = set()
        all_sessions_list = list(all_sessions)
        for s in all_sessions_list:
            school_val = (s.student.school or 'THPT Quất Lâm').strip()
            if school_val:
                school_set.add(school_val)
            if s.student.class_name and s.student.class_name.strip():
                class_set.add(s.student.class_name.strip())
            for cr in s.student.enrolled_classrooms.all():
                if cr.name and cr.name.strip():
                    class_set.add(cr.name.strip())

        assigned_all_qs = get_assigned_students_queryset(exam).prefetch_related('enrolled_classrooms')
        for stu in assigned_all_qs.only('id', 'school', 'class_name'):
            if (stu.school or '').strip():
                school_set.add(stu.school.strip())
            if (stu.class_name or '').strip():
                class_set.add(stu.class_name.strip())

        available_schools = sorted(list(school_set))
        available_classes = sorted(list(class_set))

        # 2. Check requested school & class filters
        requested_school = request.query_params.get('school', '').strip()
        selected_school = requested_school if (requested_school and requested_school != 'ALL') else 'ALL'
        selected_school_key = normalize_school_key(selected_school) if selected_school != 'ALL' else ''

        requested_class = request.query_params.get('class_name', '').strip()
        selected_class = requested_class if (requested_class and requested_class != 'ALL') else 'ALL'

        def _session_matches_school(sess):
            if not selected_school_key:
                return True
            return normalize_school_key(sess.student.school or 'THPT Quất Lâm') == selected_school_key

        def _session_matches_class(sess):
            if selected_class == 'ALL':
                return True
            target = selected_class.lower()
            if sess.student.class_name and sess.student.class_name.strip().lower() == target:
                return True
            return any(cr.name.strip().lower() == target for cr in sess.student.enrolled_classrooms.all())

        # Compute full-cohort ranks & awards (best attempt per student for fair medal tally)
        best_all_by_stu = {}
        for s in all_sessions_list:
            prev = best_all_by_stu.get(s.student_id)
            if prev is None or float(s.total_score) > float(prev.total_score):
                best_all_by_stu[s.student_id] = s
        best_sorted = sorted(
            best_all_by_stu.values(),
            key=lambda s: (-float(s.total_score), s.submit_time or timezone.now())
        )
        rank_overall_map = {}
        lsc, lrk = None, 0
        for idx, s in enumerate(best_sorted, start=1):
            sc = float(s.total_score)
            if lsc is None or abs(sc - lsc) > 1e-6:
                lrk, lsc = idx, sc
            rank_overall_map[s.student_id] = lrk

        rank_school_map = {}
        by_school_best = {}
        for s in best_sorted:
            sk = normalize_school_key(s.student.school or 'THPT Quất Lâm')
            by_school_best.setdefault(sk, []).append(s)
        for sk, grp in by_school_best.items():
            lsc, lrk = None, 0
            for idx, s in enumerate(grp, start=1):
                sc = float(s.total_score)
                if lsc is None or abs(sc - lsc) > 1e-6:
                    lrk, lsc = idx, sc
                rank_school_map[s.student_id] = lrk

        cohort_award_rows = [
            {
                'student_id': s.student_id,
                'student_name': s.student.full_name or s.student.username,
                'school_name': (s.student.school or 'THPT Quất Lâm').strip(),
                'total_score': round(float(s.total_score), 2),
            }
            for s in best_sorted
        ]
        full_awards_meta = compute_hsg_awards(cohort_award_rows, active_award_cfg)
        award_map_by_stu = {r['student_id']: (r['award_code'], r['award_label']) for r in cohort_award_rows}

        # Filter sessions by school & class
        filtered_sessions_list = [
            s for s in all_sessions_list
            if _session_matches_school(s) and _session_matches_class(s)
        ]
        filtered_session_ids = [s.id for s in filtered_sessions_list]
        sessions = all_sessions.filter(id__in=filtered_session_ids)

        max_scale = float(exam.part1_total_points + exam.part2_total_points) or 20.0

        # 3. Cross-school Comparison Summary
        import re as _re
        def _pick_better_sc_name(curr: str, cand: str) -> str:
            c_clean = _re.sub(r'^trường\s+', '', cand.strip(), flags=_re.IGNORECASE).strip() or cand.strip()
            if not curr:
                return c_clean
            curr_has_uni = any(ord(ch) > 127 for ch in curr)
            cand_has_uni = any(ord(ch) > 127 for ch in c_clean)
            if cand_has_uni and not curr_has_uni:
                return c_clean
            if len(c_clean) < len(curr) and (cand_has_uni == curr_has_uni):
                return c_clean
            return curr

        schools_comparison_map = {}
        for s in best_sorted:
            sn = (s.student.school or 'THPT Quất Lâm').strip()
            skey = normalize_school_key(sn) or 'chua ro truong'
            if skey not in schools_comparison_map:
                schools_comparison_map[skey] = {
                    'school_name': _pick_better_sc_name('', sn),
                    'scores': [],
                    'p1_scores': [],
                    'p2_scores': [],
                    'first_count': 0,
                    'second_count': 0,
                    'third_count': 0,
                    'honorable_count': 0,
                }
            else:
                schools_comparison_map[skey]['school_name'] = _pick_better_sc_name(
                    schools_comparison_map[skey]['school_name'], sn
                )
            entry = schools_comparison_map[skey]
            sc = float(s.total_score)
            entry['scores'].append(sc)
            entry['p1_scores'].append(float(s.part1_score))
            entry['p2_scores'].append(float(s.part2_score))
            aw_code, _ = award_map_by_stu.get(s.student_id, ('NONE', '—'))
            if aw_code == 'FIRST':
                entry['first_count'] += 1
            elif aw_code == 'SECOND':
                entry['second_count'] += 1
            elif aw_code == 'THIRD':
                entry['third_count'] += 1
            elif aw_code == 'HONORABLE':
                entry['honorable_count'] += 1

        schools_comparison = []
        for _skey, e in schools_comparison_map.items():
            sn = e['school_name']
            cnt = len(e['scores'])
            pass_cnt = sum(1 for sc in e['scores'] if sc >= 0.5 * max_scale)
            tot_aw = e['first_count'] + e['second_count'] + e['third_count'] + e['honorable_count']
            schools_comparison.append({
                'school_name': sn,
                'total_submissions': cnt,
                'average_score': round(sum(e['scores']) / cnt, 2) if cnt else 0.0,
                'part1_avg': round(sum(e['p1_scores']) / cnt, 2) if cnt else 0.0,
                'part2_avg': round(sum(e['p2_scores']) / cnt, 2) if cnt else 0.0,
                'median_score': round(statistics.median(e['scores']), 2) if cnt else 0.0,
                'highest_score': round(max(e['scores']), 2) if cnt else 0.0,
                'lowest_score': round(min(e['scores']), 2) if cnt else 0.0,
                'pass_rate': round((pass_cnt / cnt) * 100, 1) if cnt else 0.0,
                'first_count': e['first_count'],
                'second_count': e['second_count'],
                'third_count': e['third_count'],
                'honorable_count': e['honorable_count'],
                'total_awards': tot_aw,
            })
        schools_comparison.sort(key=lambda x: (-x['average_score'], -x['total_awards'], -x['highest_score']))
        for idx_tr, sc_item in enumerate(schools_comparison, start=1):
            sc_item['team_rank'] = idx_tr

        # 3b. Cross-class Comparison Summary
        classes_comparison = []
        for cls_name in available_classes:
            cls_sessions = [
                s for s in all_sessions_list
                if _session_matches_school(s) and (
                    (s.student.class_name and s.student.class_name.strip().lower() == cls_name.lower()) or
                    any(cr.name.strip().lower() == cls_name.lower() for cr in s.student.enrolled_classrooms.all())
                )
            ]
            if cls_sessions:
                cls_scores = [float(s.total_score) for s in cls_sessions]
                c_sub = len(cls_scores)
                c_avg = round(sum(cls_scores) / c_sub, 2)
                c_max = round(max(cls_scores), 2)
                c_min = round(min(cls_scores), 2)

                exc = sum(1 for sc in cls_scores if sc >= 0.8 * max_scale)
                good = sum(1 for sc in cls_scores if 0.65 * max_scale <= sc < 0.8 * max_scale)
                avg = sum(1 for sc in cls_scores if 0.5 * max_scale <= sc < 0.65 * max_scale)
                below = sum(1 for sc in cls_scores if sc < 0.5 * max_scale)
                pass_rate = round(((c_sub - below) / c_sub) * 100, 1)

                classes_comparison.append({
                    "class_name": cls_name,
                    "total_submissions": c_sub,
                    "average_score": c_avg,
                    "highest_score": c_max,
                    "lowest_score": c_min,
                    "excellent_count": exc,
                    "good_count": good,
                    "average_count": avg,
                    "below_average_count": below,
                    "pass_rate": pass_rate
                })

        # Helper: lấy queryset học sinh được giao đề (cô lập theo trường + lọc trường/lớp)
        def get_assigned_students_qs():
            from django.db.models import Q
            qs = assigned_all_qs
            if selected_school_key:
                matched_ids = [
                    u.id for u in qs.only('id', 'school')
                    if normalize_school_key(u.school or 'THPT Quất Lâm') == selected_school_key
                ]
                qs = qs.filter(id__in=matched_ids)
            if selected_class != 'ALL':
                qs = qs.filter(
                    Q(class_name__iexact=selected_class) |
                    Q(enrolled_classrooms__name__iexact=selected_class)
                ).distinct()
            return qs.prefetch_related('enrolled_classrooms')

        def build_pending_students_entries(submitted_ids_set):
            entries = []
            in_prog_qs = ExamSession.objects.filter(
                exam=exam,
                status=ExamSession.Status.IN_PROGRESS
            ).select_related('student').defer(
                'draft_answers',
                'competency_scores',
                'student__password',
                'student__two_factor_secret',
            ).prefetch_related('student__enrolled_classrooms')
            in_prog_list = [s for s in in_prog_qs if _session_matches_school(s) and _session_matches_class(s)]

            in_prog_map = {s.student_id: s for s in in_prog_list}
            pending_stu_ids = [sid for sid in in_prog_map if sid not in submitted_ids_set]
            attempt_counts_map = dict(
                ExamSession.objects.filter(exam=exam, student_id__in=pending_stu_ids)
                .values('student_id')
                .annotate(c=models.Count('id'))
                .values_list('student_id', 'c')
            ) if pending_stu_ids else {}

            for stu_id, s in in_prog_map.items():
                if stu_id in submitted_ids_set:
                    continue
                submitted_ids_set.add(stu_id)
                enrolled_first = s.student.enrolled_classrooms.first()
                cls_display = s.student.class_name or (enrolled_first.name if enrolled_first else 'Chưa phân lớp')
                dur_sec = s.get_duration_spent_seconds()
                entries.append({
                    "session_id": s.id,
                    "student_id": s.student_id,
                    "student_code": s.student.student_id or s.student.username,
                    "student_name": s.student.full_name or s.student.username,
                    "student_school": (s.student.school or 'THPT Quất Lâm').strip(),
                    "student_class": cls_display,
                    "total_score": None,
                    "percentage": None,
                    "attempts_count": attempt_counts_map.get(stu_id, 1),
                    "status": "IN_PROGRESS",
                    "start_time": s.start_time.strftime('%H:%M:%S %d/%m/%Y') if s.start_time else None,
                    "submit_time": None,
                    "duration_spent_seconds": dur_sec,
                    "duration_spent_display": ExamSession.format_duration_vn(dur_sec),
                    "submission_type": "",
                    "submission_type_display": "Đang làm bài",
                    "violation_count": s.violation_count,
                    "grade_classification": None,
                    "grade_classification_display": "Đang làm bài",
                    "rank_overall": None,
                    "rank_in_school": None,
                    "award_code": "NONE",
                    "award_label": "—",
                })

            assigned_qs = get_assigned_students_qs()
            for student in assigned_qs:
                if student.id not in submitted_ids_set:
                    enrolled_first = student.enrolled_classrooms.first()
                    cls_display = student.class_name or (enrolled_first.name if enrolled_first else 'Chưa phân lớp')
                    entries.append({
                        "session_id": None,
                        "student_id": student.id,
                        "student_code": student.student_id or student.username,
                        "student_name": student.full_name or student.username,
                        "student_school": (student.school or 'THPT Quất Lâm').strip(),
                        "student_class": cls_display,
                        "total_score": None,
                        "percentage": None,
                        "attempts_count": 0,
                        "status": "NOT_STARTED",
                        "start_time": None,
                        "submit_time": None,
                        "duration_spent_seconds": None,
                        "duration_spent_display": "-",
                        "submission_type": "",
                        "submission_type_display": "",
                        "violation_count": 0,
                        "grade_classification": None,
                        "grade_classification_display": "Chưa làm",
                        "rank_overall": None,
                        "rank_in_school": None,
                        "award_code": "NONE",
                        "award_label": "—",
                    })
            return entries, assigned_qs.count()

        # 4. Handle empty filtered sessions
        total_submissions = len(filtered_sessions_list)
        if total_submissions == 0:
            pending_entries, assigned_count = build_pending_students_entries(set())
            return Response({
                "exam_id": exam.id,
                "exam_title": exam.title,
                "exam_type": exam.exam_type,
                "exam_scope": exam.exam_scope,
                "can_control": can_control,
                "results_released": score_released,
                "result_release_at": exam.result_release_at.isoformat() if exam.result_release_at else None,
                "award_config": active_award_cfg,
                "include_student_question_details": True,
                "total_submissions": 0,
                "average_score": 0.0,
                "highest_score": 0.0,
                "lowest_score": 0.0,
                "max_scale": max_scale,
                "score_distribution": [],
                "questions_analysis": [],
                "branch_stats": {"CS": 0, "ICT": 0, "BOTH": 0},
                "available_schools": available_schools,
                "selected_school": selected_school,
                "available_classes": available_classes,
                "selected_class": selected_class,
                "class_student_results": [],
                "classes_comparison": classes_comparison,
                "schools_comparison": schools_comparison,
                "thpt_analytics": None,
                "submission_rate": {"submitted": 0, "total_assigned": assigned_count, "percentage": 0.0},
                "per_student_scores": pending_entries,
                "per_question_breakdown": []
            })

        scores = [float(s.total_score) for s in sessions if getattr(s, 'total_score', None) is not None]
        avg_score = round(sum(scores) / max(total_submissions, 1), 2)
        highest_score = round(max(scores), 2) if scores else 0.0
        lowest_score = round(min(scores), 2) if scores else 0.0

        # 5. Score distribution brackets
        step = max_scale / 5.0
        brackets = [
            {"range": f"0 - {step:.1f}", "count": 0, "min": 0, "max": step},
            {"range": f"{step:.1f} - {2*step:.1f}", "count": 0, "min": step, "max": 2*step},
            {"range": f"{2*step:.1f} - {3*step:.1f}", "count": 0, "min": 2*step, "max": 3*step},
            {"range": f"{3*step:.1f} - {4*step:.1f}", "count": 0, "min": 3*step, "max": 4*step},
            {"range": f"{4*step:.1f} - {max_scale:.1f}", "count": 0, "min": 4*step, "max": max_scale + 0.01},
        ]
        for sc in scores:
            for b in brackets:
                if b['min'] <= sc < b['max'] or (sc == max_scale and b['max'] >= max_scale):
                    b['count'] += 1
                    break

        # 6. Branch stats
        cs_count = sessions.filter(selected_branch=ExamSession.BranchSelected.CS).count()
        ict_count = sessions.filter(selected_branch=ExamSession.BranchSelected.ICT).count()
        both_count = sessions.filter(selected_branch=ExamSession.BranchSelected.BOTH).count()

        # 7. Detailed student scoreboard sorted by score descending, then submit_time ascending
        from assessment.matrix_engine import ScoringMatrixEngine
        exam_questions = list(exam.questions.prefetch_related('options').all())
        sorted_student_sessions = sorted(
            list(sessions),
            key=lambda s: (-float(s.total_score), s.submit_time or timezone.now())
        )
        class_student_results = []
        skipped_branches_by_sid = {}
        session_display_meta = {}
        student_session_counts = {}
        for s in sorted_student_sessions:
            student_session_counts[s.student_id] = student_session_counts.get(s.student_id, 0) + 1
        student_seen_idx = {}

        for rank, s in enumerate(sorted_student_sessions, start=1):
            sc = float(s.total_score)
            if sc >= 0.8 * max_scale:
                grade_code = 'XUAT_SAC'
                grade_label = 'Xuất sắc'
            elif sc >= 0.7 * max_scale:
                grade_code = 'GIOI'
                grade_label = 'Giỏi'
            elif sc >= 0.55 * max_scale:
                grade_code = 'KHA'
                grade_label = 'Khá'
            elif sc >= 0.4 * max_scale:
                grade_code = 'TRUNG_BINH'
                grade_label = 'Trung bình'
            else:
                grade_code = 'YEU'
                grade_label = 'Chưa đạt'

            enrolled_first = s.student.enrolled_classrooms.first()
            cls_display = s.student.class_name or (enrolled_first.name if enrolled_first else 'Chưa phân lớp')

            breakdown = ScoringMatrixEngine.compute_session_breakdown(s, exam_questions=exam_questions)
            skipped_br = set()
            if breakdown['part2_cs']['status'] in ('NOT_SELECTED', 'SKIPPED'):
                skipped_br.add('CS')
            if breakdown['part2_ict']['status'] in ('NOT_SELECTED', 'SKIPPED'):
                skipped_br.add('ICT')
            skipped_branches_by_sid[s.id] = skipped_br

            student_seen_idx[s.student_id] = student_seen_idx.get(s.student_id, 0) + 1
            base_name = s.student.full_name or s.student.username
            display_name = (
                f"{base_name} (Lần {student_seen_idx[s.student_id]})"
                if student_session_counts.get(s.student_id, 1) > 1
                else base_name
            )
            session_display_meta[s.id] = {
                "session_id": s.id,
                "student_id": s.student_id,
                "student_name": display_name,
                "student_class": cls_display,
            }

            legacy_bd = breakdown.get('legacy_branch_breakdown')
            cs_total_score = legacy_bd['cs']['total_score'] if legacy_bd else None
            ict_total_score = legacy_bd['ict']['total_score'] if legacy_bd else None

            sub_type_code, sub_type_label = s.get_resolved_submission_type()
            dur_sec = s.get_duration_spent_seconds()

            aw_code, aw_label = award_map_by_stu.get(s.student_id, ('NONE', '—'))
            stu_school_disp = (s.student.school or 'THPT Quất Lâm').strip()
            class_student_results.append({
                "rank": rank,
                "rank_overall": rank_overall_map.get(s.student_id, rank),
                "rank_in_school": rank_school_map.get(s.student_id, rank),
                "award_code": aw_code,
                "award_label": aw_label,
                "session_id": s.id,
                "student_id": s.student.id,
                "full_name": s.student.full_name or s.student.username,
                "username": s.student.username,
                "student_code": s.student.student_id or s.student.username,
                "student_school": stu_school_disp,
                "class_name": cls_display,
                "part1_score": float(s.part1_score),
                "part2_score": float(s.part2_score),
                "total_score": float(s.total_score),
                "cs_total_score": cs_total_score,
                "ict_total_score": ict_total_score,
                "section_summary": {k: v for k, v in breakdown.items() if k != 'legacy_branch_breakdown'},
                "selected_branch": s.selected_branch,
                "start_time": s.start_time.strftime('%H:%M:%S %d/%m/%Y') if s.start_time else '-',
                "submit_time": s.submit_time.strftime('%H:%M:%S %d/%m/%Y') if s.submit_time else '-',
                "duration_spent_seconds": dur_sec,
                "duration_spent_display": ExamSession.format_duration_vn(dur_sec),
                "submission_type": sub_type_code,
                "submission_type_display": sub_type_label,
                "violation_count": s.violation_count,
                "status": s.status,
                "grade_classification": grade_code,
                "grade_classification_display": grade_label
            })

        # 8. Question difficulty & discrimination index
        branch_rank = {'COMMON': 0, 'CS': 1, 'ICT': 2}
        questions_qs = sorted(
            exam_questions,
            key=lambda q: (
                0 if q.part_type == Question.PartType.PART_I else 1,
                branch_rank.get(q.branch or 'COMMON', 9),
                q.order_index,
                q.id,
            )
        )
        questions_analysis = []

        sorted_sessions = list(sessions.order_by('-total_score'))
        k = max(1, int(len(sorted_sessions) * 0.27))
        top_group_ids = set(s.id for s in sorted_sessions[:k])
        bot_group_ids = set(s.id for s in sorted_sessions[-k:])

        for q in questions_qs:
            answers = StudentAnswer.objects.filter(session__in=sessions, question=q)
            ans_count = answers.count()
            if ans_count == 0:
                continue

            if q.part_type == Question.PartType.PART_I:
                correct_count = answers.filter(is_correct=True).count()
                facility_index = round((correct_count / ans_count) * 100, 1)

                top_correct = answers.filter(session_id__in=top_group_ids, is_correct=True).count()
                bot_correct = answers.filter(session_id__in=bot_group_ids, is_correct=True).count()
                discrimination = round((top_correct - bot_correct) / k, 2) if k > 0 else 0.0
            else:
                total_subitems = sum(a.correct_subitems_count for a in answers)
                max_subitems = ans_count * 4
                facility_index = round((total_subitems / max_subitems) * 100, 1) if max_subitems > 0 else 0.0
                discrimination = 0.5

            diff_level = "Dễ" if facility_index >= 70 else ("Trung bình" if facility_index >= 40 else "Khó / Phân hóa cao")

            questions_analysis.append({
                "question_id": q.id,
                "part_type": q.part_type,
                "branch": q.branch,
                "order_index": q.order_index,
                "content_snippet": (q.content[:80] + '...') if len(q.content) > 80 else q.content,
                "facility_index": facility_index,
                "difficulty_label": diff_level,
                "discrimination_index": discrimination,
                "competency_category": q.competency_category
            })

        # --- Submission Rate (multi-school isolated) ---
        assigned_filtered_count = get_assigned_students_qs().count()
        total_assigned = max(assigned_filtered_count, total_submissions)

        submission_rate = {
            "submitted": total_submissions,
            "total_assigned": total_assigned,
            "percentage": round((total_submissions / max(total_assigned, 1)) * 100, 2)
        }

        # --- Per Student Scores (include not-started students) ---
        per_student_scores = []
        submitted_student_ids = set()
        for sr in class_student_results:
            submitted_student_ids.add(sr['student_id'])
            per_student_scores.append({
                "session_id": sr['session_id'],
                "student_id": sr['student_id'],
                "student_code": sr.get('student_code', ''),
                "student_name": sr['full_name'],
                "student_school": sr.get('student_school', 'THPT Quất Lâm'),
                "student_class": sr['class_name'],
                "rank_overall": sr.get('rank_overall'),
                "rank_in_school": sr.get('rank_in_school'),
                "award_code": sr.get('award_code', 'NONE'),
                "award_label": sr.get('award_label', '—'),
                "total_score": sr['total_score'],
                "cs_total_score": sr.get('cs_total_score'),
                "ict_total_score": sr.get('ict_total_score'),
                "section_summary": sr.get('section_summary'),
                "percentage": round((sr['total_score'] / max_scale) * 100, 1) if max_scale > 0 else 0,
                "attempts_count": ExamSession.objects.filter(exam=exam, student_id=sr['student_id']).count(),
                "status": sr['status'],
                "start_time": sr.get('start_time'),
                "submit_time": sr['submit_time'],
                "duration_spent_seconds": sr.get('duration_spent_seconds'),
                "duration_spent_display": sr.get('duration_spent_display'),
                "submission_type": sr.get('submission_type', ''),
                "submission_type_display": sr.get('submission_type_display', ''),
                "violation_count": sr['violation_count'],
                "grade_classification": sr['grade_classification'],
                "grade_classification_display": sr['grade_classification_display']
            })

        # Add in-progress and not-started students (filtered by selected_class)
        pending_entries, assigned_qs_count = build_pending_students_entries(submitted_student_ids)
        per_student_scores.extend(pending_entries)
        if selected_class != 'ALL' and assigned_qs_count > 0:
            submission_rate['total_assigned'] = max(assigned_qs_count, total_submissions)
            submission_rate['percentage'] = round((total_submissions / max(submission_rate['total_assigned'], 1)) * 100, 2)

        # --- Per Question Breakdown (kèm chi tiết từng HS khi là đề HSG hoặc ít người tham gia <= 20) ---
        from .hsg_report import evaluate_part2_subitems

        STUDENT_DETAIL_THRESHOLD = 20
        include_student_question_details = (
            exam.exam_type == Exam.ExamType.HSG or total_submissions <= STUDENT_DETAIL_THRESHOLD
        )

        # Prefetch toàn bộ câu trả lời trong 1 query duy nhất
        all_answers_qs = StudentAnswer.objects.filter(
            session__in=sessions
        ).select_related('session__student', 'selected_option')
        answers_by_sq = {(a.session_id, a.question_id): a for a in all_answers_qs}
        answers_count_by_q = {}
        for (_, qid) in answers_by_sq.keys():
            answers_count_by_q[qid] = answers_count_by_q.get(qid, 0) + 1

        per_question_breakdown = []
        for q in questions_qs:
            opts_sorted = sorted(list(q.options.all()), key=lambda o: (o.order_index, o.id))
            ans_count = answers_count_by_q.get(q.id, 0)

            correct_count = 0
            wrong_count = 0
            partial_count = 0
            skipped_count = 0
            correct_answer_label = None
            subitem_keys = []
            student_details = []
            p1_selected_by_opt_id = {}
            p1_selected_by_label = {}
            p2_sub_stats = {}
            p2_active_count = 0

            if q.part_type == Question.PartType.PART_I:
                correct_opt = next((o for o in opts_sorted if o.is_correct), None)
                correct_answer_label = (correct_opt.label or '').upper().rstrip('.') if correct_opt else None

                for s in sorted_student_sessions:
                    ans = answers_by_sq.get((s.id, q.id))
                    has_choice = bool(ans and (ans.selected_option_id is not None or bool(ans.selected_option_label)))
                    if not has_choice:
                        skipped_count += 1
                        st_status = 'SKIPPED'
                        chosen_lbl = '—'
                    else:
                        if ans.selected_option:
                            chosen_lbl = (ans.selected_option.label or '').upper().rstrip('.')
                            p1_selected_by_opt_id[ans.selected_option_id] = p1_selected_by_opt_id.get(ans.selected_option_id, 0) + 1
                        else:
                            chosen_lbl = (ans.selected_option_label or '').upper().rstrip('.')
                            if chosen_lbl:
                                p1_selected_by_label[chosen_lbl] = p1_selected_by_label.get(chosen_lbl, 0) + 1
                        if ans.is_correct:
                            correct_count += 1
                            st_status = 'CORRECT'
                        else:
                            wrong_count += 1
                            st_status = 'WRONG'

                    if include_student_question_details:
                        meta = session_display_meta[s.id]
                        student_details.append({
                            "session_id": meta["session_id"],
                            "student_id": meta["student_id"],
                            "student_name": meta["student_name"],
                            "student_class": meta["student_class"],
                            "status": st_status,
                            "chosen_label": chosen_lbl or '—',
                            "score_awarded": round(float(ans.score_awarded), 2) if ans else 0.0,
                        })
            else:
                for o_idx, opt in enumerate(opts_sorted):
                    lbl = (opt.label or chr(97 + o_idx)).lower().rstrip('.)')
                    subitem_keys.append({'label': lbl, 'key': 'Đ' if opt.is_correct else 'S'})
                    p2_sub_stats[lbl] = {
                        'true_count': 0,
                        'false_count': 0,
                        'correct_count': 0,
                        'wrong_count': 0,
                        'unanswered_count': 0,
                    }

                total_subs = len(opts_sorted) or 4
                for s in sorted_student_sessions:
                    ans = answers_by_sq.get((s.id, q.id))
                    eval_p2 = evaluate_part2_subitems(q, ans)
                    q_br = q.branch or 'COMMON'
                    is_branch_skipped = (
                        q_br != 'COMMON'
                        and q_br in skipped_branches_by_sid.get(s.id, set())
                        and not eval_p2['has_any']
                    )

                    if not is_branch_skipped:
                        p2_active_count += 1
                        for si in eval_p2['subitems']:
                            st_entry = p2_sub_stats.get(si['label'])
                            if st_entry is not None:
                                if si['chosen'] == 'Đ':
                                    st_entry['true_count'] += 1
                                elif si['chosen'] == 'S':
                                    st_entry['false_count'] += 1
                                if si['is_correct'] is True:
                                    st_entry['correct_count'] += 1
                                elif si['is_correct'] is False:
                                    st_entry['wrong_count'] += 1
                                else:
                                    st_entry['unanswered_count'] += 1

                    if not eval_p2['has_any']:
                        skipped_count += 1
                        st_status = 'SKIPPED'
                        c_sub = 0
                    else:
                        c_sub = eval_p2['correct_count']
                        if c_sub >= total_subs:
                            correct_count += 1
                            st_status = 'CORRECT'
                        elif c_sub == 0:
                            wrong_count += 1
                            st_status = 'WRONG'
                        else:
                            partial_count += 1
                            st_status = 'PARTIAL'

                    if include_student_question_details:
                        meta = session_display_meta[s.id]
                        student_details.append({
                            "session_id": meta["session_id"],
                            "student_id": meta["student_id"],
                            "student_name": meta["student_name"],
                            "student_class": meta["student_class"],
                            "status": st_status,
                            "is_branch_skipped": is_branch_skipped,
                            "correct_subitems_count": c_sub,
                            "total_subitems": total_subs,
                            "score_awarded": round(float(ans.score_awarded), 2) if ans else 0.0,
                            "correct_items": eval_p2['correct_items'],
                            "wrong_items": eval_p2['wrong_items'],
                            "unanswered_items": eval_p2['unanswered_items'],
                            "subitems": eval_p2['subitems'],
                        })

            raw_content = q.content or ''
            clean_content = raw_content.strip().replace('\n', ' ')
            total_for_pct = max(total_submissions, 1)

            def _text_has_img(txt: str) -> bool:
                low = (txt or '').lower()
                return ('![' in low and '](' in low) or '[image:' in low

            def _text_has_code(txt: str) -> bool:
                low = (txt or '').lower()
                return '```' in low or '[code' in low

            options_payload = []
            has_img = _text_has_img(raw_content)
            has_code = bool((q.code_snippet or '').strip()) or _text_has_code(raw_content)
            for o_idx, opt in enumerate(opts_sorted):
                opt_content = opt.content or ''
                opt_code = opt.code_snippet or ''
                if _text_has_img(opt_content):
                    has_img = True
                if opt_code.strip() or _text_has_code(opt_content):
                    has_code = True

                if q.part_type == Question.PartType.PART_I:
                    opt_label = (opt.label or chr(65 + o_idx)).upper().rstrip('.)')
                    sel_count = p1_selected_by_opt_id.get(opt.id, 0) + p1_selected_by_label.get(opt_label, 0)
                    options_payload.append({
                        "id": opt.id,
                        "label": opt_label,
                        "content": opt_content,
                        "code_snippet": opt_code,
                        "is_correct": bool(opt.is_correct),
                        "explanation": opt.explanation or '',
                        "selected_count": sel_count,
                        "selected_percentage": round((sel_count / total_for_pct) * 100, 1),
                    })
                else:
                    opt_label = (opt.label or chr(97 + o_idx)).lower().rstrip('.)')
                    st_entry = p2_sub_stats.get(opt_label, {
                        'true_count': 0,
                        'false_count': 0,
                        'correct_count': 0,
                        'wrong_count': 0,
                        'unanswered_count': 0,
                    })
                    denom = p2_active_count
                    options_payload.append({
                        "id": opt.id,
                        "label": opt_label,
                        "content": opt_content,
                        "code_snippet": opt_code,
                        "is_correct": bool(opt.is_correct),
                        "explanation": opt.explanation or '',
                        "true_count": st_entry['true_count'],
                        "false_count": st_entry['false_count'],
                        "correct_count": st_entry['correct_count'],
                        "wrong_count": st_entry['wrong_count'],
                        "unanswered_count": st_entry['unanswered_count'],
                        "correct_percentage": round((st_entry['correct_count'] / denom) * 100, 1) if denom > 0 else 0.0,
                    })

            item_payload = {
                "question_id": q.id,
                "order_index": q.order_index,
                "part_type": q.part_type,
                "branch": q.branch,
                "content_snippet": (clean_content[:60] + '...') if len(clean_content) > 60 else clean_content,
                "full_content": (clean_content[:260] + '...') if len(clean_content) > 260 else clean_content,
                "content": raw_content,
                "code_snippet": q.code_snippet or '',
                "code_language": q.code_language or 'python',
                "explanation": q.explanation or '',
                "has_image": has_img,
                "has_code": has_code,
                "options": options_payload,
                "correct_answer": correct_answer_label,
                "subitem_keys": subitem_keys,
                "active_students_count": p2_active_count if q.part_type != Question.PartType.PART_I else total_submissions,
                "total_attempts": ans_count,
                "correct_count": correct_count,
                "wrong_count": wrong_count,
                "partial_count": partial_count,
                "skipped_count": skipped_count,
                "correct_percentage": round((correct_count / total_for_pct) * 100, 1),
                "wrong_percentage": round((wrong_count / total_for_pct) * 100, 1),
                "partial_percentage": round((partial_count / total_for_pct) * 100, 1),
                "skipped_percentage": round((skipped_count / total_for_pct) * 100, 1),
            }
            if include_student_question_details:
                item_payload["student_details"] = student_details

            per_question_breakdown.append(item_payload)

        # --- TN THPT Standard Analytics (MoET distribution, failing <= 1.0, CS vs ICT, NB/TH/VD/VDC, 5 competencies) ---
        def _build_fine_bins(step_val: float):
            bins = []
            num_bins = int(round(max_scale / step_val))
            for i in range(num_bins):
                lo = round(i * step_val, 2)
                hi = round((i + 1) * step_val, 2)
                lbl = f"{hi:g}" if num_bins <= 25 else f"{lo:g}-{hi:g}"
                count = 0
                for sc in scores:
                    if i == 0:
                        if lo <= sc <= hi + 1e-6:
                            count += 1
                    else:
                        if lo + 1e-6 < sc <= hi + 1e-6:
                            count += 1
                bins.append({"range": f"{lo:g}-{hi:g}", "label": lbl, "min": lo, "max": hi, "count": count})
            return bins

        step_05 = 0.5 if max_scale <= 10.01 else round(max_scale / 20.0, 2)
        step_025 = 0.25 if max_scale <= 10.01 else round(max_scale / 40.0, 2)
        fine_05 = _build_fine_bins(step_05)
        fine_025 = _build_fine_bins(step_025)
        mode_bin = max(fine_05, key=lambda b: b['count']) if fine_05 else None

        failing_threshold = 1.0 if max_scale <= 10.01 else round(0.1 * max_scale, 2)
        failing_students = []
        seen_fail_stu = set()
        for sr in class_student_results:
            if sr['total_score'] <= failing_threshold + 1e-6 and sr['student_id'] not in seen_fail_stu:
                seen_fail_stu.add(sr['student_id'])
                failing_students.append({
                    "student_id": sr['student_id'],
                    "student_name": sr['full_name'],
                    "student_school": sr.get('student_school', 'THPT Quất Lâm'),
                    "student_class": sr['class_name'],
                    "total_score": sr['total_score'],
                })

        pass_count = sum(1 for sc in scores if sc >= 0.5 * max_scale - 1e-6)
        kha_count = sum(1 for sc in scores if sc >= 0.65 * max_scale - 1e-6)
        gioi_count = sum(1 for sc in scores if sc >= 0.8 * max_scale - 1e-6)
        high_9_count = sum(1 for sc in scores if sc >= 0.9 * max_scale - 1e-6)
        perfect_count = sum(1 for sc in scores if sc >= max_scale - 1e-6)

        def _branch_stat_obj(br_key: str):
            br_list = [s for s in sorted_student_sessions if s.selected_branch == br_key]
            if not br_list:
                return {"count": 0, "avg_total": 0.0, "avg_part2": 0.0, "highest_score": 0.0, "pass_rate": 0.0}
            t_sc = [float(x.total_score) for x in br_list]
            p2_sc = [float(x.part2_score) for x in br_list]
            p_cnt = sum(1 for sc in t_sc if sc >= 0.5 * max_scale - 1e-6)
            return {
                "count": len(br_list),
                "avg_total": round(sum(t_sc) / len(br_list), 2),
                "avg_part2": round(sum(p2_sc) / len(br_list), 2),
                "highest_score": round(max(t_sc), 2),
                "pass_rate": round((p_cnt / len(br_list)) * 100, 1),
            }

        diff_labels = {'NB': 'Nhận biết', 'TH': 'Thông hiểu', 'VD': 'Vận dụng', 'VDC': 'Vận dụng cao'}
        diff_acc = {k: [] for k in ('NB', 'TH', 'VD', 'VDC')}
        comp_labels = dict(Question.CompetencyCategory.choices)
        comp_acc = {}
        q_by_id = {q.id: q for q in questions_qs}
        for qa in questions_analysis:
            q_obj = q_by_id.get(qa['question_id'])
            if not q_obj:
                continue
            dl = q_obj.difficulty_level if q_obj.difficulty_level in diff_acc else 'TH'
            diff_acc[dl].append(qa['facility_index'])
            cat = qa.get('competency_category') or 'PROG_BASIC'
            if cat == 'PROG_BASIC' and len(questions_qs) >= 3:
                cat = infer_competency_category(
                    content=q_obj.content,
                    code_snippet=q_obj.code_snippet,
                    code_language=q_obj.code_language,
                    branch=q_obj.branch,
                    options_texts=[o.content for o in q_obj.options.all()],
                    explanation=q_obj.explanation,
                )
            comp_acc.setdefault(cat, []).append(qa['facility_index'])

        thpt_analytics = {
            "max_scale": max_scale,
            "step_05": step_05,
            "step_025": step_025,
            "fine_distribution_05": fine_05,
            "fine_distribution_025": fine_025,
            "median_score": round(statistics.median(scores), 2) if scores else 0.0,
            "std_dev": round(statistics.stdev(scores), 2) if len(scores) > 1 else 0.0,
            "mode_range": f"{mode_bin['range']}đ ({mode_bin['count']} bài)" if mode_bin else "—",
            "failing_threshold": failing_threshold,
            "failing_count": sum(1 for sc in scores if sc <= failing_threshold + 1e-6),
            "failing_rate": round((sum(1 for sc in scores if sc <= failing_threshold + 1e-6) / total_submissions) * 100, 1),
            "failing_students": failing_students,
            "pass_count": pass_count,
            "pass_rate": round((pass_count / total_submissions) * 100, 1),
            "kha_count": kha_count,
            "kha_rate": round((kha_count / total_submissions) * 100, 1),
            "gioi_count": gioi_count,
            "gioi_rate": round((gioi_count / total_submissions) * 100, 1),
            "high_9_count": high_9_count,
            "high_9_rate": round((high_9_count / total_submissions) * 100, 1),
            "perfect_count": perfect_count,
            "branch_comparison": {
                "CS": _branch_stat_obj(ExamSession.BranchSelected.CS),
                "ICT": _branch_stat_obj(ExamSession.BranchSelected.ICT),
                "BOTH": _branch_stat_obj(ExamSession.BranchSelected.BOTH),
            },
            "difficulty_breakdown": [
                {
                    "level": lvl,
                    "label": diff_labels[lvl],
                    "question_count": len(vals),
                    "avg_correct_rate": round(sum(vals) / len(vals), 1) if vals else 0.0,
                }
                for lvl, vals in diff_acc.items()
            ],
            "competency_breakdown": [
                {
                    "category": cat,
                    "label": comp_labels.get(cat, cat),
                    "question_count": len(vals),
                    "avg_correct_rate": round(sum(vals) / len(vals), 1) if vals else 0.0,
                }
                for cat, vals in sorted(comp_acc.items(), key=lambda kv: (sum(kv[1]) / len(kv[1]) if kv[1] else 0))
            ],
        }

        return Response({
            "exam_id": exam.id,
            "exam_title": exam.title,
            "exam_type": exam.exam_type,
            "exam_scope": exam.exam_scope,
            "can_control": can_control,
            "results_released": score_released,
            "result_release_at": exam.result_release_at.isoformat() if exam.result_release_at else None,
            "award_config": active_award_cfg,
            "include_student_question_details": include_student_question_details,
            "total_submissions": total_submissions,
            "average_score": avg_score,
            "highest_score": highest_score,
            "lowest_score": lowest_score,
            "max_scale": max_scale,
            "score_distribution": brackets,
            "questions_analysis": questions_analysis,
            "branch_stats": {
                "CS": cs_count,
                "ICT": ict_count,
                "BOTH": both_count
            },
            "available_schools": available_schools,
            "selected_school": selected_school,
            "available_classes": available_classes,
            "selected_class": selected_class,
            "class_student_results": class_student_results,
            "classes_comparison": classes_comparison,
            "schools_comparison": schools_comparison,
            "thpt_analytics": thpt_analytics,
            "submission_rate": submission_rate,
            "per_student_scores": per_student_scores,
            "per_question_breakdown": per_question_breakdown
        })


class RemindStudentsView(APIView):
    """Send in-app notification to students who haven't taken the exam yet (multi-school isolated)."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, exam_id):
        from assessment.models import ExamSession
        from .access_policy import can_teacher_view_exam, get_assigned_students_queryset

        exam = get_object_or_404(Exam, id=exam_id)
        if not (request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser):
            return Response({"detail": "Không có quyền."}, status=status.HTTP_403_FORBIDDEN)
        if not can_teacher_view_exam(request.user, exam):
            return Response({"detail": "Bạn không có quyền truy cập đề thi của giáo viên khác."}, status=status.HTTP_403_FORBIDDEN)

        submitted_ids = set(ExamSession.objects.filter(
            exam=exam,
            status__in=['SUBMITTED', 'LOCKED_VIOLATION', 'IN_PROGRESS']
        ).values_list('student_id', flat=True))

        all_students = get_assigned_students_queryset(exam)
        not_started_students = [
            {
                "student_id": s.id,
                "full_name": s.full_name or s.username,
                "class_name": s.class_name or 'Chưa phân lớp',
                "school": s.school or '',
                "username": s.username
            }
            for s in all_students if s.id not in submitted_ids
        ]

        return Response({
            "exam_id": exam.id,
            "exam_title": exam.title,
            "total_assigned": all_students.count(),
            "total_not_started": len(not_started_students),
            "not_started_students": not_started_students,
            "message": f"Có {len(not_started_students)} học sinh chưa làm bài kiểm tra '{exam.title}'."
        })


class ReleaseExamResultsView(APIView):
    """Công bố hoặc đóng băng điểm số & đáp án cho cả đề thi (chỉ Chủ hội đồng / Người tạo / Admin)."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, exam_id):
        from django.utils import timezone
        from django.utils.dateparse import parse_datetime
        from .access_policy import can_teacher_control_exam

        exam = get_object_or_404(Exam, id=exam_id)
        if not can_teacher_control_exam(request.user, exam):
            return Response(
                {"detail": "Chỉ Chủ hội đồng thi / Người tạo đề hoặc Super Admin mới có quyền công bố hoặc đóng băng điểm."},
                status=status.HTTP_403_FORBIDDEN
            )

        release = bool(request.data.get('release', True))
        if release:
            exam.show_score_after_test = True
            exam.show_explanation_after_test = True
            exam.result_release_at = timezone.now()
            exam.save(update_fields=['show_score_after_test', 'show_explanation_after_test', 'result_release_at', 'updated_at'])
            msg = f"Đã công bố điểm số và đáp án cho đề '{exam.title}'!"
        else:
            rr_raw = request.data.get('result_release_at')
            parsed_dt = None
            if rr_raw:
                parsed_dt = parse_datetime(str(rr_raw)) if isinstance(rr_raw, str) else rr_raw
            exam.show_score_after_test = False
            exam.show_explanation_after_test = False
            exam.result_release_at = parsed_dt
            exam.save(update_fields=['show_score_after_test', 'show_explanation_after_test', 'result_release_at', 'updated_at'])
            msg = f"Đã đóng băng điểm số cho đề '{exam.title}'."

        score_ok, explain_ok = exam.are_results_released()
        return Response({
            "success": True,
            "message": msg,
            "results_released": score_ok,
            "explanation_released": explain_ok,
            "result_release_at": exam.result_release_at.isoformat() if exam.result_release_at else None,
        })


class ExamAwardConfigView(APIView):
    """Lưu cấu hình tỷ lệ % xét giải HSG (Nhất / Nhì / Ba / Khuyến khích / Điểm sàn) cho đề thi."""
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, exam_id):
        from .access_policy import can_teacher_control_exam
        from .hsg_report import normalize_award_config

        exam = get_object_or_404(Exam, id=exam_id)
        if not can_teacher_control_exam(request.user, exam):
            return Response(
                {"detail": "Chỉ Chủ hội đồng thi / Người tạo đề hoặc Super Admin mới có quyền lưu cấu hình tỷ lệ xét giải."},
                status=status.HTTP_403_FORBIDDEN
            )

        cfg = normalize_award_config(request.data)
        exam.award_config = cfg
        exam.save(update_fields=['award_config', 'updated_at'])
        return Response({
            "success": True,
            "award_config": cfg,
            "message": "Đã lưu cấu hình tỷ lệ % xét giải cho đề thi!"
        })


def _build_excel_styles(openpyxl):
    """Shared Times New Roman styles used by both Exam and Sitting Excel exports."""
    header_font = openpyxl.styles.Font(name='Times New Roman', size=10, bold=True, color='FFFFFF')
    header_fill = openpyxl.styles.PatternFill('solid', fgColor='1E3A8A')
    title_font = openpyxl.styles.Font(name='Times New Roman', size=13, bold=True, color='1E3A8A')
    body_font = openpyxl.styles.Font(name='Times New Roman', size=10, color='0F172A')
    thin = openpyxl.styles.Side(style='thin', color='CBD5E1')
    border = openpyxl.styles.Border(left=thin, right=thin, top=thin, bottom=thin)
    center = openpyxl.styles.Alignment(horizontal='center', vertical='center', wrap_text=True)
    left = openpyxl.styles.Alignment(horizontal='left', vertical='center', wrap_text=True)
    return {
        'header_font': header_font,
        'header_fill': header_fill,
        'title_font': title_font,
        'body_font': body_font,
        'border': border,
        'center': center,
        'left': left,
    }


def _grade_classification_vn(score: float, max_scale: float) -> str:
    if max_scale <= 0:
        max_scale = 20.0
    if score >= 0.8 * max_scale:
        return 'Xuất sắc'
    if score >= 0.7 * max_scale:
        return 'Giỏi'
    if score >= 0.55 * max_scale:
        return 'Khá'
    if score >= 0.4 * max_scale:
        return 'Trung bình'
    return 'Chưa đạt'


def _branch_cell_text_vn(br_data: dict) -> str:
    st = br_data.get('status')
    if st == 'NO_QUESTIONS':
        return '—'
    if st == 'NOT_SELECTED':
        return 'Không chọn'
    if st == 'SKIPPED':
        return 'Không làm (0đ)'
    return (
        f"{br_data['score']:.2f} ({br_data['full_correct_questions']}/{br_data['total_questions']} câu, "
        f"{br_data['correct_subitems']}/{br_data['total_subitems']} ý)"
    )


def _sitting_status_vn(status_code: str, is_locked: bool = False) -> str:
    if is_locked or status_code == 'LOCKED_VIOLATION':
        return 'Bị khóa vi phạm'
    if status_code == 'SUBMITTED':
        return 'Đã nộp'
    if status_code == 'IN_PROGRESS':
        return 'Đang làm bài'
    return 'Chưa bắt đầu'


def _autofit_excel_columns(ws, openpyxl, min_w: int = 10, max_w: int = 40, fixed_widths: dict = None):
    if fixed_widths:
        for col_i, w in fixed_widths.items():
            ws.column_dimensions[openpyxl.utils.get_column_letter(col_i)].width = w
        return
    for col in ws.columns:
        max_length = 0
        col_letter = openpyxl.utils.get_column_letter(col[0].column)
        for cell in col:
            if cell.value is not None and cell.row != 1:
                max_length = max(max_length, len(str(cell.value)))
        ws.column_dimensions[col_letter].width = min(max(max_length + 3, min_w), max_w)


class ExportExamExcelView(APIView):
    """
    Export Center Excel (.xlsx):
    - mode=absent_only: Xuất danh sách vắng thi / chưa làm theo trường & lớp
    - mode=full (default): Xuất Gói Excel 3 Sheet chuẩn Liên trường & Bộ GD&ĐT
      1. Bang diem Tong hop (có Trường, Tỉnh/TP, Lớp, SBD, Hạng cụm, Hạng trường, Giải / Xếp loại)
      2. Thong ke Truong & Lop
      3. Phan tich Cau hoi
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, exam_id):
        import openpyxl
        import statistics
        from io import BytesIO
        from django.http import HttpResponse
        from assessment.models import ExamSession, StudentAnswer
        from authentication.models import User
        from .access_policy import can_teacher_view_exam, get_assigned_students_queryset, normalize_school_key
        from .hsg_report import resolve_award_config, compute_hsg_awards
        from assessment.matrix_engine import ScoringMatrixEngine

        exam = get_object_or_404(Exam.objects.select_related('creator'), id=exam_id)
        if not (request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser):
            return Response({"detail": "Không có quyền."}, status=status.HTTP_403_FORBIDDEN)
        if not can_teacher_view_exam(request.user, exam):
            return Response({"detail": "Bạn không có quyền truy cập đề thi của giáo viên khác."}, status=status.HTTP_403_FORBIDDEN)

        mode = (request.query_params.get('mode') or 'full').strip().lower()
        selected_school = (request.query_params.get('school') or 'ALL').strip()
        selected_class = (request.query_params.get('class_name') or 'ALL').strip()
        school_key = normalize_school_key(selected_school) if selected_school and selected_school != 'ALL' else ''

        header_font = openpyxl.styles.Font(name='Times New Roman', size=10, bold=True, color='FFFFFF')
        header_fill = openpyxl.styles.PatternFill('solid', fgColor='1E3A8A')
        title_font = openpyxl.styles.Font(name='Times New Roman', size=13, bold=True, color='1E3A8A')
        thin = openpyxl.styles.Side(style='thin', color='CBD5E1')
        border = openpyxl.styles.Border(left=thin, right=thin, top=thin, bottom=thin)
        center = openpyxl.styles.Alignment(horizontal='center', vertical='center', wrap_text=True)
        left = openpyxl.styles.Alignment(horizontal='left', vertical='center', wrap_text=True)

        # ---- MODE: ABSENT / NOT STARTED ONLY ----
        if mode == 'absent_only':
            wb = openpyxl.Workbook()
            ws = wb.active
            ws.title = 'DS Vang thi - Chua lam'
            ws.merge_cells('A1:G1')
            ws['A1'] = f"DANH SÁCH THÍ SINH CHƯA NỘP / VẮNG THI - {exam.title.upper()}"
            ws['A1'].font = title_font
            headers_abs = ['STT', 'SBD / Mã HS', 'Họ và tên', 'Trường THPT', 'Lớp / Đội tuyển', 'Tài khoản', 'Trạng thái']
            for col_i, h in enumerate(headers_abs, 1):
                c = ws.cell(row=3, column=col_i, value=h)
                c.font = header_font; c.fill = header_fill; c.alignment = center; c.border = border

            done_ids = set(ExamSession.objects.filter(
                exam=exam, status__in=['SUBMITTED', 'LOCKED_VIOLATION']
            ).values_list('student_id', flat=True))
            in_prog_ids = set(ExamSession.objects.filter(
                exam=exam, status='IN_PROGRESS'
            ).values_list('student_id', flat=True))

            assigned_qs = get_assigned_students_queryset(exam).prefetch_related('enrolled_classrooms')
            row_idx = 4
            stt = 0
            for stu in assigned_qs.order_by('school', 'class_name', 'full_name'):
                if stu.id in done_ids:
                    continue
                if school_key and normalize_school_key(stu.school or 'THPT Quất Lâm') != school_key:
                    continue
                enr = stu.enrolled_classrooms.first()
                cls_disp = stu.class_name or (enr.name if enr else 'Chưa phân lớp')
                if selected_class != 'ALL' and cls_disp.lower() != selected_class.lower():
                    continue
                stt += 1
                st_label = 'Đang làm bài (chưa nộp)' if stu.id in in_prog_ids else 'Chưa bắt đầu (Vắng)'
                vals = [stt, stu.student_id or '', stu.full_name or stu.username, stu.school or 'THPT Quất Lâm', cls_disp, stu.username, st_label]
                for col_i, v in enumerate(vals, 1):
                    c = ws.cell(row=row_idx, column=col_i, value=v)
                    c.border = border
                    c.alignment = left if col_i in (3, 4) else center
                row_idx += 1

            for col_i, w in {1: 7, 2: 15, 3: 26, 4: 28, 5: 18, 6: 18, 7: 24}.items():
                ws.column_dimensions[openpyxl.utils.get_column_letter(col_i)].width = w
            buffer = BytesIO()
            wb.save(buffer)
            buffer.seek(0)
            resp = HttpResponse(buffer.getvalue(), content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
            resp['Content-Disposition'] = f'attachment; filename="ds_vang_thi_{exam.id}.xlsx"'
            return resp

        # ---- MODE: FULL 3-SHEET PACKAGE ----
        exam_questions = list(exam.questions.prefetch_related('options').all())
        all_sessions = list(
            ExamSession.objects.filter(
                exam=exam,
                status__in=['SUBMITTED', 'LOCKED_VIOLATION']
            ).select_related('student', 'exam').defer(
                'draft_answers', 'competency_scores', 'student__password', 'student__two_factor_secret',
                'exam__description', 'exam__part2_matrix_rules',
            ).prefetch_related(
                'student__enrolled_classrooms', 'answers__question__options'
            ).order_by('-total_score', 'submit_time')
        )

        # Compute full cohort ranks & configurable awards
        best_map = {}
        for s in all_sessions:
            prev = best_map.get(s.student_id)
            if prev is None or float(s.total_score) > float(prev.total_score):
                best_map[s.student_id] = s
        best_sorted = sorted(best_map.values(), key=lambda s: (-float(s.total_score), (s.student.full_name or s.student.username).lower()))

        rank_overall_map = {}
        lsc, lrk = None, 0
        for idx, s in enumerate(best_sorted, start=1):
            sc = float(s.total_score)
            if lsc is None or abs(sc - lsc) > 1e-6:
                lrk, lsc = idx, sc
            rank_overall_map[s.student_id] = lrk

        rank_school_map = {}
        by_school = {}
        for s in best_sorted:
            sk = normalize_school_key(s.student.school or 'THPT Quất Lâm')
            by_school.setdefault(sk, []).append(s)
        for sk, grp in by_school.items():
            lsc, lrk = None, 0
            for idx, s in enumerate(grp, start=1):
                sc = float(s.total_score)
                if lsc is None or abs(sc - lsc) > 1e-6:
                    lrk, lsc = idx, sc
                rank_school_map[s.student_id] = lrk

        award_cfg = resolve_award_config(exam, request.query_params)
        award_rows = [
            {
                'student_id': s.student_id,
                'student_name': s.student.full_name or s.student.username,
                'school_name': (s.student.school or 'THPT Quất Lâm').strip(),
                'total_score': round(float(s.total_score), 2),
            }
            for s in best_sorted
        ]
        award_meta = compute_hsg_awards(award_rows, award_cfg)
        award_map = {r['student_id']: r['award_label'] for r in award_rows}

        sessions = []
        for s in all_sessions:
            if school_key and normalize_school_key(s.student.school or 'THPT Quất Lâm') != school_key:
                continue
            if selected_class != 'ALL':
                enr = s.student.enrolled_classrooms.first()
                cls_val = (s.student.class_name or (enr.name if enr else '')).strip().lower()
                if cls_val != selected_class.lower():
                    continue
            sessions.append(s)

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = '1. Bang diem Tong hop'

        headers = [
            'STT', 'SBD / Mã HS', 'Họ và tên', 'Trường THPT', 'Tỉnh / TP', 'Lớp',
            'Điểm P1', 'Số câu đúng P1',
            'Điểm P2 Chung', 'Điểm P2 CS', 'Điểm P2 ICT',
            'Nhánh tính điểm', 'Điểm P2', 'Tổng điểm', 'Hạng cụm', 'Hạng trường',
            'Giải thưởng HSG', 'Xếp loại', 'Kết luận tính điểm',
            'Bắt đầu làm', 'Thời gian nộp', 'Thời lượng làm bài', 'Hình thức nộp', 'Vi phạm'
        ]
        ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers))
        ws.cell(row=1, column=1, value=f"BẢNG ĐIỂM TỔNG HỢP - {exam.title.upper()}").font = title_font
        for col, header in enumerate(headers, 1):
            cell = ws.cell(row=3, column=col, value=header)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = center
            cell.border = border
        ws.row_dimensions[3].height = 28

        max_scale = float(exam.part1_total_points + exam.part2_total_points) or 20.0

        def _branch_cell_text(br_data: dict) -> str:
            st = br_data.get('status')
            if st == 'NO_QUESTIONS':
                return '—'
            if st == 'NOT_SELECTED':
                return 'Không chọn'
            if st == 'SKIPPED':
                return 'Không làm (0đ)'
            return f"{br_data['score']:.2f} ({br_data['full_correct_questions']}/{br_data['total_questions']} câu, {br_data['correct_subitems']}/{br_data['total_subitems']} ý)"

        for idx, s in enumerate(sessions, 1):
            sc = float(s.total_score)
            if sc >= 0.8 * max_scale:
                grade = 'Xuất sắc'
            elif sc >= 0.7 * max_scale:
                grade = 'Giỏi'
            elif sc >= 0.55 * max_scale:
                grade = 'Khá'
            elif sc >= 0.4 * max_scale:
                grade = 'Trung bình'
            else:
                grade = 'Chưa đạt'

            enrolled_first = s.student.enrolled_classrooms.first()
            cls_display = s.student.class_name or (enrolled_first.name if enrolled_first else '')
            bd = ScoringMatrixEngine.compute_session_breakdown(s, exam_questions=exam_questions)
            p1_d = bd['part1']
            cm_d = bd['part2_common']
            eff_br = bd['conclusion']['effective_branch']
            eff_br_label = 'CS' if eff_br == 'CS' else ('ICT' if eff_br == 'ICT' else 'Chỉ Phần Chung')
            _, sub_label = s.get_resolved_submission_type()
            dur_str = ExamSession.format_duration_vn(s.get_duration_spent_seconds())

            row_vals = [
                idx,
                s.student.student_id or s.student.username,
                s.student.full_name or s.student.username,
                s.student.school or 'THPT Quất Lâm',
                s.student.province or '',
                cls_display,
                float(s.part1_score),
                f"{p1_d['correct_questions']}/{p1_d['total_questions']}",
                f"{cm_d['score']:.2f} ({cm_d['full_correct_questions']}/{cm_d['total_questions']} câu, {cm_d['correct_subitems']}/{cm_d['total_subitems']} ý)" if cm_d['total_questions'] > 0 else '—',
                _branch_cell_text(bd['part2_cs']),
                _branch_cell_text(bd['part2_ict']),
                eff_br_label,
                float(s.part2_score),
                float(s.total_score),
                rank_overall_map.get(s.student_id, idx),
                rank_school_map.get(s.student_id, idx),
                award_map.get(s.student_id, '—'),
                grade,
                bd['conclusion']['formula_text'],
                s.start_time.strftime('%H:%M:%S %d/%m/%Y') if s.start_time else '-',
                s.submit_time.strftime('%H:%M:%S %d/%m/%Y') if s.submit_time else '-',
                dur_str,
                sub_label or '-',
                s.violation_count
            ]
            r_num = 3 + idx
            for col_i, val in enumerate(row_vals, 1):
                c = ws.cell(row=r_num, column=col_i, value=val)
                c.border = border
                c.alignment = left if col_i in (3, 4, 5, 19) else center
                if col_i in (7, 13, 14):
                    c.number_format = '0.00'

        for col in ws.columns:
            max_length = 0
            for cell in col:
                if cell.value:
                    max_length = max(max_length, len(str(cell.value)))
            ws.column_dimensions[openpyxl.utils.get_column_letter(col[0].column)].width = min(max(max_length + 3, 10), 40)

        # ---- SHEET 2: THỐNG KÊ TRƯỜNG & LỚP ----
        ws2 = wb.create_sheet('2. Thong ke Truong & Lop')
        ws2.merge_cells('A1:J1')
        ws2['A1'] = 'BẢNG ĐỐI SÁNH CHẤT LƯỢNG VÀ CƠ CẤU GIẢI THEO TRƯỜNG'
        ws2['A1'].font = title_font
        h_sc = ['Hạng đoàn', 'Trường THPT', 'Số TS', 'Điểm TB', 'Cao nhất', 'Nhất', 'Nhì', 'Ba', 'KK', 'Tổng giải (%)']
        for ci, h in enumerate(h_sc, 1):
            c = ws2.cell(row=3, column=ci, value=h)
            c.font = header_font; c.fill = header_fill; c.alignment = center; c.border = border
        for idx_s, row in enumerate(award_meta['school_medal_tally'], 1):
            vals = [idx_s, row['school_name'], row['student_count'], row['avg_score'], row['highest_score'],
                    row['first_count'], row['second_count'], row['third_count'], row['honorable_count'],
                    f"{row['total_awards']} ({row['award_rate']}%)"]
            for ci, v in enumerate(vals, 1):
                c = ws2.cell(row=3 + idx_s, column=ci, value=v)
                c.border = border
                c.alignment = left if ci == 2 else center
        for col_i, w in {1: 11, 2: 34, 3: 10, 4: 12, 5: 12, 6: 9, 7: 9, 8: 9, 9: 9, 10: 16}.items():
            ws2.column_dimensions[openpyxl.utils.get_column_letter(col_i)].width = w

        # ---- SHEET 3: PHÂN TÍCH CÂU HỎI ----
        ws3 = wb.create_sheet('3. Phan tich Cau hoi')
        ws3.merge_cells('A1:G1')
        ws3['A1'] = 'PHÂN TÍCH ĐỘ KHÓ & ĐỘ PHÂN HÓA CÂU HỎI'
        ws3['A1'].font = title_font
        h_q = ['Câu', 'Phần', 'Nhánh', 'Mức độ', 'Nội dung tóm tắt', 'Số lượt trả lời', 'Tỷ lệ đúng (%)']
        for ci, h in enumerate(h_q, 1):
            c = ws3.cell(row=3, column=ci, value=h)
            c.font = header_font; c.fill = header_fill; c.alignment = center; c.border = border
        for idx_q, q in enumerate(sorted(exam_questions, key=lambda x: (0 if x.part_type == 'PART_I' else 1, x.order_index, x.id)), 1):
            ans_qs = StudentAnswer.objects.filter(session__in=sessions, question=q)
            cnt = ans_qs.count()
            if q.part_type == 'PART_I':
                rate = round((ans_qs.filter(is_correct=True).count() / cnt) * 100, 1) if cnt else 0.0
            else:
                rate = round((sum(a.correct_subitems_count for a in ans_qs) / (cnt * 4)) * 100, 1) if cnt else 0.0
            vals = [q.order_index, q.part_type, q.branch, q.difficulty_level, (q.content or '')[:100], cnt, rate]
            for ci, v in enumerate(vals, 1):
                c = ws3.cell(row=3 + idx_q, column=ci, value=v)
                c.border = border
                c.alignment = left if ci == 5 else center
        for col_i, w in {1: 8, 2: 11, 3: 10, 4: 10, 5: 50, 6: 16, 7: 15}.items():
            ws3.column_dimensions[openpyxl.utils.get_column_letter(col_i)].width = w

        buffer = BytesIO()
        wb.save(buffer)
        buffer.seek(0)

        response = HttpResponse(
            buffer.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        suffix = f"_{selected_school.replace(' ', '_')}" if selected_school != 'ALL' else ''
        response['Content-Disposition'] = f'attachment; filename="bang_diem_{exam.id}{suffix}.xlsx"'
        return response


class HsgExamReportView(APIView):
    """
    Báo cáo thống kê chuyên sâu dành riêng cho đối tượng Đội tuyển HSG
    (hỗ trợ lọc theo Trường/Lớp & tùy chỉnh tỷ lệ % xét giải từng loại).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, exam_id):
        from .hsg_report import build_hsg_report_data, resolve_award_config
        from .access_policy import can_teacher_view_exam

        exam = get_object_or_404(Exam.objects.select_related('creator'), id=exam_id)
        if not (request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser):
            return Response({"detail": "Không có quyền truy cập báo cáo HSG."}, status=status.HTTP_403_FORBIDDEN)
        if not can_teacher_view_exam(request.user, exam):
            return Response({"detail": "Bạn không có quyền truy cập đề thi của giáo viên khác."}, status=status.HTTP_403_FORBIDDEN)

        requested_class = request.query_params.get('class_name', 'ALL').strip() or 'ALL'
        requested_school = request.query_params.get('school', 'ALL').strip() or 'ALL'
        award_scope = request.query_params.get('award_scope', 'ALL').strip().upper() or 'ALL'
        award_cfg = resolve_award_config(exam, request.query_params)
        report_data = build_hsg_report_data(
            exam,
            requested_class=requested_class,
            requested_school=requested_school,
            award_config_override=award_cfg,
            award_scope=award_scope,
        )
        return Response(report_data)


class ExportHsgExcelView(APIView):
    """Xuất Báo cáo Thống kê Đội tuyển HSG ra file Excel (.xlsx) 5 sheet (gồm Xét giải tùy chỉnh %)."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, exam_id):
        from urllib.parse import quote
        from django.http import HttpResponse
        from .hsg_report import build_hsg_report_data, generate_hsg_excel, resolve_award_config
        from .access_policy import can_teacher_view_exam

        exam = get_object_or_404(Exam.objects.select_related('creator'), id=exam_id)
        if not (request.user.role in [User.Role.ADMIN, User.Role.TEACHER] or request.user.is_superuser):
            return Response({"detail": "Không có quyền xuất báo cáo HSG."}, status=status.HTTP_403_FORBIDDEN)
        if not can_teacher_view_exam(request.user, exam):
            return Response({"detail": "Bạn không có quyền truy cập đề thi của giáo viên khác."}, status=status.HTTP_403_FORBIDDEN)

        requested_class = request.query_params.get('class_name', 'ALL').strip() or 'ALL'
        requested_school = request.query_params.get('school', 'ALL').strip() or 'ALL'
        award_scope = request.query_params.get('award_scope', 'ALL').strip().upper() or 'ALL'
        award_cfg = resolve_award_config(exam, request.query_params)
        report_data = build_hsg_report_data(
            exam,
            requested_class=requested_class,
            requested_school=requested_school,
            award_config_override=award_cfg,
            award_scope=award_scope,
        )
        buffer = generate_hsg_excel(report_data)

        encoded_name = quote(f"Bao_cao_HSG_{exam.title or exam.id}.xlsx")
        response = HttpResponse(
            buffer.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = f'attachment; filename="bao_cao_hsg_{exam.id}.xlsx"; filename*=UTF-8\'\'{encoded_name}'
        return response


class QuestionFeedbackViewSet(viewsets.ModelViewSet):
    """
    API for students to submit dispute/feedback on questions and
    for teachers/admins to review, accept, correct answer key, and auto-regrade.
    """
    serializer_class = QuestionFeedbackSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        base = QuestionFeedback.objects.select_related('student', 'exam', 'question', 'reviewed_by')
        if user.role == User.Role.ADMIN or user.is_superuser:
            return base.all().order_by('-created_at')
        if user.role == User.Role.TEACHER:
            # Feedbacks for exams created by or shared with teacher
            return base.filter(
                models.Q(exam__creator=user) |
                models.Q(exam__shared_teachers=user) |
                models.Q(exam__is_shared_with_all_teachers=True)
            ).distinct().order_by('-created_at')
        # Student sees own feedbacks
        return base.filter(student=user).order_by('-created_at')

    def perform_create(self, serializer):
        serializer.save(student=self.request.user)

    @action(detail=True, methods=['post'], permission_classes=[IsTeacherOrAdminOrReadOnly])
    def review(self, request, pk=None):
        """
        Teacher or Admin reviews a feedback.
        Payload:
        {
            "status": "ACCEPTED" or "REJECTED",
            "teacher_reply": "...",
            "correct_option_id": 123,           # For Part 1 if updating answer key
            "part2_correct_keys": {"124": True, "125": False}, # For Part 2 if updating
            "auto_regrade": True
        }
        """
        feedback = self.get_object()
        new_status = request.data.get('status')
        teacher_reply = request.data.get('teacher_reply', '').strip()
        correct_option_id = request.data.get('correct_option_id')
        part2_correct_keys = request.data.get('part2_correct_keys')
        auto_regrade = bool(request.data.get('auto_regrade', True))

        if new_status not in [QuestionFeedback.Status.ACCEPTED, QuestionFeedback.Status.REJECTED]:
            return Response({"detail": "Trạng thái không hợp lệ. Chọn ACCEPTED hoặc REJECTED."}, status=status.HTTP_400_BAD_REQUEST)

        feedback.status = new_status
        feedback.teacher_reply = teacher_reply
        feedback.reviewed_by = request.user
        feedback.save()

        regrade_result = None
        regraded_msg = ""

        # If ACCEPTED and teacher updated answer keys:
        if new_status == QuestionFeedback.Status.ACCEPTED:
            question = feedback.question
            key_updated = False

            # Part 1: Update correct option
            if correct_option_id:
                try:
                    target_opt = question.options.get(id=correct_option_id)
                    question.options.all().update(is_correct=False)
                    target_opt.is_correct = True
                    target_opt.save()
                    key_updated = True
                except QuestionOption.DoesNotExist:
                    pass

            # Part 2: Update subitems correct boolean
            if isinstance(part2_correct_keys, dict) and len(part2_correct_keys) > 0:
                for opt_id, is_corr in part2_correct_keys.items():
                    question.options.filter(id=opt_id).update(is_correct=bool(is_corr))
                key_updated = True

            # Trigger automatic regrade if requested
            if auto_regrade:
                from assessment.matrix_engine import ScoringMatrixEngine
                regrade_result = ScoringMatrixEngine.regrade_all_sessions_for_exam(feedback.exam.id)
                regraded_msg = f"Đã tự động chấm lại {regrade_result['regraded_sessions_count']} bài thi. Có {regrade_result['score_changed_count']} thí sinh được cập nhật điểm số mới!"

        msg = f"Đã duyệt phản ánh #{feedback.id} thành công ({feedback.get_status_display()})."
        if regraded_msg:
            msg += f" {regraded_msg}"

        return Response({
            "message": msg,
            "feedback": QuestionFeedbackSerializer(feedback).data,
            "regrade_result": regrade_result
        })


# ========================================================================
# CA THI (EXAM SITTING) VIEWSET
# ========================================================================

class ExamSittingViewSet(viewsets.ModelViewSet):
    """CRUD + Kích hoạt / Thu hồi / Bảng kết quả Ca thi"""
    serializer_class = ExamSittingSerializer
    permission_classes = [IsTeacherOrAdmin]

    def get_queryset(self):
        from .access_policy import normalize_school_key
        user = self.request.user
        exams_prefetch = models.Prefetch(
            'exams',
            queryset=Exam.objects.annotate(
                _q_total=models.Count('questions', distinct=True)
            ).only('id', 'title', 'duration_minutes', 'exam_type', 'total_points'),
        )
        qs = ExamSitting.objects.select_related('creator').prefetch_related(exams_prefetch).annotate(
            _total_students=models.Count('assignments', distinct=True)
        )
        if user.is_superuser or user.role == User.Role.ADMIN:
            return qs
        user_sk = normalize_school_key(user.school or 'THPT Quất Lâm')
        inter_ids = [
            sid for sid, ps in ExamSitting.objects.filter(
                sitting_scope=Exam.ExamScope.INTER_SCHOOL
            ).values_list('id', 'participating_schools')
            if not ps or any(normalize_school_key(s) == user_sk for s in ps)
        ]
        return qs.filter(
            models.Q(creator=user)
            | models.Q(creator__isnull=True)
            | models.Q(participating_teachers=user)
            | models.Q(id__in=inter_ids)
        ).distinct()

    def perform_create(self, serializer):
        serializer.save(creator=self.request.user)

    def perform_update(self, serializer):
        from .access_policy import can_teacher_control_sitting
        sitting_obj = self.get_object()
        if not can_teacher_control_sitting(self.request.user, sitting_obj):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Bạn chỉ có quyền chỉnh sửa Ca thi do chính mình tạo ra.")
        sitting = serializer.save()
        if sitting.is_active:
            for exam in sitting.exams.all():
                exam.allow_run_code = sitting.allow_run_code
                exam.show_score_after_test = sitting.show_score_after_test
                exam.show_explanation_after_test = sitting.show_explanation_after_test
                exam.result_release_at = sitting.result_release_at
                exam.save(update_fields=['allow_run_code', 'show_score_after_test', 'show_explanation_after_test', 'result_release_at', 'updated_at'])

    def perform_destroy(self, instance):
        from .access_policy import can_teacher_control_sitting
        if not can_teacher_control_sitting(self.request.user, instance):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Bạn chỉ có quyền xóa Ca thi do chính mình tạo ra.")
        instance.is_active = False
        instance.delete()

    @action(detail=True, methods=['post'])
    def activate(self, request, pk=None):
        """Kích hoạt Ca thi → đánh dấu is_active=True, các đề gắn kèm cũng is_assigned=True"""
        from .access_policy import can_teacher_control_sitting
        sitting = self.get_object()
        if not can_teacher_control_sitting(request.user, sitting):
            return Response({"detail": "Bạn không có quyền kích hoạt Ca thi này."}, status=status.HTTP_403_FORBIDDEN)

        if sitting.exams.count() == 0:
            return Response({
                "success": False,
                "detail": "Ca thi chưa gắn đề thi nào. Vui lòng thêm ít nhất 1 đề."
            }, status=status.HTTP_400_BAD_REQUEST)

        sitting.is_active = True
        sitting.save(update_fields=['is_active', 'updated_at'])

        # Đánh dấu các exam liên kết là is_assigned=True và đồng bộ cấu hình phòng thi
        for exam in sitting.exams.all():
            if not exam.is_assigned:
                exam.is_assigned = True
                exam.is_active = True
                if sitting.assigned_classes:
                    exam.assigned_classes = sitting.assigned_classes
                if sitting.start_time:
                    exam.assigned_start_time = sitting.start_time
                if sitting.end_time:
                    exam.assigned_end_time = sitting.end_time
                if sitting.max_attempts:
                    exam.max_attempts = sitting.max_attempts
            exam.allow_run_code = sitting.allow_run_code
            exam.show_score_after_test = sitting.show_score_after_test
            exam.show_explanation_after_test = sitting.show_explanation_after_test
            exam.result_release_at = sitting.result_release_at
            exam.save()

        return Response({
            "success": True,
            "message": f"Ca thi '{sitting.name}' đã được kích hoạt với {sitting.exams.count()} đề thi.",
            "room_code": sitting.room_code,
            "data": ExamSittingSerializer(sitting, context={'request': request}).data
        })

    @action(detail=True, methods=['post'])
    def deactivate(self, request, pk=None):
        """Thu hồi Ca thi → is_active=False"""
        from .access_policy import can_teacher_control_sitting
        sitting = self.get_object()
        if not can_teacher_control_sitting(request.user, sitting):
            return Response({"detail": "Bạn không có quyền thu hồi Ca thi này."}, status=status.HTTP_403_FORBIDDEN)
        sitting.is_active = False
        sitting.save(update_fields=['is_active', 'updated_at'])
        return Response({
            "success": True,
            "message": f"Ca thi '{sitting.name}' đã được thu hồi.",
            "data": ExamSittingSerializer(sitting, context={'request': request}).data
        })

    @action(detail=True, methods=['post'], url_path='release-results')
    def release_results(self, request, pk=None):
        """Bật/tắt hoặc hẹn giờ công bố điểm cho toàn bộ Ca thi tập trung."""
        from .access_policy import can_teacher_control_sitting
        from django.utils.dateparse import parse_datetime
        sitting = self.get_object()
        if not can_teacher_control_sitting(request.user, sitting):
            return Response({"detail": "Chỉ giáo viên tạo ca thi hoặc Quản trị viên mới có quyền công bố điểm."}, status=status.HTTP_403_FORBIDDEN)

        release = bool(request.data.get('release', True))
        raw_release_at = request.data.get('result_release_at')
        if raw_release_at:
            dt = parse_datetime(str(raw_release_at))
            sitting.result_release_at = dt
        else:
            sitting.result_release_at = None
            sitting.show_score_after_test = release
            sitting.show_explanation_after_test = release
        sitting.save(update_fields=['show_score_after_test', 'show_explanation_after_test', 'result_release_at', 'updated_at'])
        for exam in sitting.exams.all():
            exam.show_score_after_test = sitting.show_score_after_test
            exam.show_explanation_after_test = sitting.show_explanation_after_test
            exam.result_release_at = sitting.result_release_at
            exam.save(update_fields=['show_score_after_test', 'show_explanation_after_test', 'result_release_at', 'updated_at'])

        s_ok, _ = sitting.are_results_released()
        return Response({
            "success": True,
            "results_released": s_ok,
            "result_release_at": sitting.result_release_at.isoformat() if sitting.result_release_at else None,
            "message": "Đã công bố điểm toàn ca thi!" if s_ok else "Đã tạm khóa hiển thị điểm toàn ca thi!",
        })

    def _build_sitting_results_payload(self, sitting, query_params, request_user):
        from django.utils import timezone
        from assessment.models import ExamSession
        from assessment.views import _build_exam_question_meta, _compute_session_progress
        from .access_policy import can_teacher_control_sitting, normalize_school_key
        from .hsg_report import resolve_award_config, compute_hsg_awards

        now = timezone.now()
        can_control = can_teacher_control_sitting(request_user, sitting)

        assignments = list(
            SittingAssignment.objects.filter(sitting=sitting).select_related('student', 'exam')
        )
        exam_ids = list({a.exam_id for a in assignments} | set(sitting.exams.values_list('id', flat=True)))
        exam_meta_map = _build_exam_question_meta(exam_ids)

        first_exam = sitting.exams.first()
        active_award_cfg = resolve_award_config(first_exam, query_params) if first_exam else resolve_award_config(object(), query_params)

        school_set = set()
        class_set = set()
        all_results = []
        exams_breakdown_map = {}

        for e in sitting.exams.all():
            exams_breakdown_map[e.id] = {
                'exam_id': e.id,
                'exam_title': e.title,
                'total_assigned': 0,
                'submitted': 0,
                'in_progress': 0,
                'locked': 0,
                'scores': [],
            }

        for assignment in assignments:
            stu = assignment.student
            ex = assignment.exam
            stu_school = (stu.school or 'THPT Quất Lâm').strip()
            stu_class = (stu.class_name or 'Chưa phân lớp').strip()
            school_set.add(stu_school)
            if stu_class:
                class_set.add(stu_class)

            eb = exams_breakdown_map.setdefault(ex.id, {
                'exam_id': ex.id,
                'exam_title': ex.title,
                'total_assigned': 0,
                'submitted': 0,
                'in_progress': 0,
                'locked': 0,
                'scores': [],
            })
            eb['total_assigned'] += 1

            session = ExamSession.objects.filter(
                student=stu,
                exam=ex,
                status__in=[ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]
            ).order_by('-submit_time', '-id').first()

            in_progress = None
            if not session:
                in_progress = ExamSession.objects.filter(
                    student=stu,
                    exam=ex,
                    status=ExamSession.Status.IN_PROGRESS
                ).order_by('-id').first()

            active_s = session or in_progress
            sub_code, sub_label = active_s.get_resolved_submission_type() if active_s else ('', '')
            dur_sec = active_s.get_duration_spent_seconds(now=now) if active_s else None

            answered_total = 0
            total_q = 0
            progress_pct = 0.0
            remaining_sec = None
            if active_s:
                em = exam_meta_map.get(ex.id)
                if em:
                    answered_total, total_q, progress_pct = _compute_session_progress(active_s, em)
                allowed_min = (ex.duration_minutes or 50) + (active_s.extra_time_minutes or 0)
                if active_s.status == ExamSession.Status.IN_PROGRESS and not active_s.is_locked:
                    remaining_sec = (allowed_min * 60) - (dur_sec or 0)

            st_status = active_s.status if active_s else 'NOT_STARTED'
            if session:
                if session.status == ExamSession.Status.LOCKED_VIOLATION or session.is_locked:
                    eb['locked'] += 1
                else:
                    eb['submitted'] += 1
                eb['scores'].append(float(session.total_score))
            elif in_progress:
                if in_progress.is_locked:
                    eb['locked'] += 1
                else:
                    eb['in_progress'] += 1

            all_results.append({
                'student_id': stu.id,
                'student_name': stu.full_name or stu.username,
                'student_school': stu_school,
                'student_class': stu_class,
                'student_id_code': stu.student_id or '',
                'exam_id': ex.id,
                'exam_title': ex.title,
                'session_id': active_s.id if active_s else None,
                'selected_branch': active_s.selected_branch if active_s else 'NONE',
                'status': st_status,
                'is_locked': bool(active_s.is_locked) if active_s else False,
                'lock_reason': (active_s.lock_reason or '') if active_s else '',
                'extra_time_minutes': int(active_s.extra_time_minutes or 0) if active_s else 0,
                'remaining_seconds': remaining_sec,
                'answered_count': answered_total,
                'total_questions': total_q,
                'progress_percentage': progress_pct,
                'total_score': float(session.total_score) if session else None,
                'part1_score': float(session.part1_score) if session else None,
                'part2_score': float(session.part2_score) if session else None,
                'start_time': active_s.start_time.isoformat() if active_s and active_s.start_time else None,
                'submit_time': session.submit_time.isoformat() if session and session.submit_time else None,
                'duration_spent_seconds': dur_sec,
                'duration_spent_display': ExamSession.format_duration_vn(dur_sec) if dur_sec is not None else '-',
                'submission_type': sub_code,
                'submission_type_display': sub_label,
                'violation_count': active_s.violation_count if active_s else 0,
                'rank_overall': None,
                'rank_in_school': None,
                'award_code': 'NONE',
                'award_label': '—',
            })

        # Compute full-cohort overall rank, in-school rank & awards across ALL exams in the sitting
        completed_rows = [r for r in all_results if r['total_score'] is not None]
        completed_rows.sort(key=lambda r: (-float(r['total_score']), r['student_name'].lower()))
        last_sc = None
        last_rk = 0
        for idx, r in enumerate(completed_rows, start=1):
            sc = float(r['total_score'])
            if last_sc is None or abs(sc - last_sc) > 1e-6:
                last_sc = sc
                last_rk = idx
            r['rank_overall'] = last_rk

        by_school = {}
        for r in completed_rows:
            sk = normalize_school_key(r['student_school']) or 'chua ro truong'
            by_school.setdefault(sk, []).append(r)
        for _sk, grp in by_school.items():
            lsc = None
            lrk = 0
            for idx, r in enumerate(grp, start=1):
                sc = float(r['total_score'])
                if lsc is None or abs(sc - lsc) > 1e-6:
                    lsc = sc
                    lrk = idx
                r['rank_in_school'] = lrk

        award_meta = compute_hsg_awards(completed_rows, active_award_cfg)

        # Apply optional filters
        req_school = (query_params.get('school') or 'ALL').strip()
        req_class = (query_params.get('class_name') or 'ALL').strip()
        req_exam_id = (query_params.get('exam_id') or '').strip()
        req_school_key = normalize_school_key(req_school) if req_school and req_school != 'ALL' else ''

        results = []
        for r in all_results:
            if req_school_key and normalize_school_key(r['student_school']) != req_school_key:
                continue
            if req_class and req_class != 'ALL' and r['student_class'].lower() != req_class.lower():
                continue
            if req_exam_id and req_exam_id != 'ALL' and str(r['exam_id']) != req_exam_id:
                continue
            results.append(r)

        results.sort(key=lambda r: (
            -(r['total_score'] if r['total_score'] is not None else -1),
            r['student_school'],
            r['student_class'],
            r['student_name'].lower()
        ))

        submitted_results = [r for r in results if r['total_score'] is not None]
        scores = [r['total_score'] for r in submitted_results]

        exams_breakdown = []
        for eb in exams_breakdown_map.values():
            sc_list = eb['scores']
            exams_breakdown.append({
                'exam_id': eb['exam_id'],
                'exam_title': eb['exam_title'],
                'total_assigned': eb['total_assigned'],
                'submitted': eb['submitted'],
                'in_progress': eb['in_progress'],
                'locked': eb['locked'],
                'average_score': round(sum(sc_list) / len(sc_list), 2) if sc_list else None,
                'highest_score': round(max(sc_list), 2) if sc_list else None,
                'lowest_score': round(min(sc_list), 2) if sc_list else None,
            })

        s_released, _ = sitting.are_results_released(now=now)
        summary = {
            'sitting_id': sitting.id,
            'sitting_name': sitting.name,
            'room_code': sitting.room_code,
            'can_control': can_control,
            'results_released': s_released,
            'result_release_at': sitting.result_release_at.isoformat() if sitting.result_release_at else None,
            'total_assigned': len(results),
            'total_submitted': sum(1 for r in results if r['status'] == 'SUBMITTED'),
            'total_in_progress': sum(1 for r in results if r['status'] == 'IN_PROGRESS' and not r['is_locked']),
            'total_locked': sum(1 for r in results if r['is_locked'] or r['status'] == 'LOCKED_VIOLATION'),
            'total_not_started': sum(1 for r in results if r['status'] == 'NOT_STARTED'),
            'average_score': round(sum(scores) / len(scores), 2) if scores else None,
            'highest_score': max(scores) if scores else None,
            'lowest_score': min(scores) if scores else None,
            'available_schools': sorted(list(school_set)),
            'available_classes': sorted(list(class_set)),
            'award_config': award_meta['award_config'],
            'award_summary': award_meta['award_summary'],
            'school_medal_tally': award_meta['school_medal_tally'],
            'exams_breakdown': exams_breakdown,
        }
        return summary, results

    @action(detail=True, methods=['get'])
    def results(self, request, pk=None):
        """Bảng kết quả tổng hợp & giám sát trực tiếp toàn bộ thí sinh trong Ca thi"""
        sitting = self.get_object()
        summary, results = self._build_sitting_results_payload(sitting, request.query_params, request.user)
        return Response({
            "success": True,
            "summary": summary,
            "results": results
        })

    @action(detail=True, methods=['get'], url_path='export-excel')
    def export_excel(self, request, pk=None):
        """
        Xuất Excel chuẩn Liên trường & Bộ GD&ĐT cho Ca thi tập trung:
        - mode=absent_only: DS thí sinh chưa nộp / đang làm / vắng thi
        - mode=full (default): Gói 4 sheet đồng bộ với Báo cáo Đề kiểm tra:
          1. Bang diem Tong hop (26 cột chuẩn, tách riêng Hạng cụm & Hạng trường)
          2. Thong ke Truong & Lop
          3. Phan tich Cau hoi
          4. Thong ke theo Ma de
        """
        import io
        import openpyxl
        from django.http import HttpResponse
        from assessment.models import ExamSession, StudentAnswer
        from assessment.matrix_engine import ScoringMatrixEngine
        from .access_policy import normalize_school_key

        sitting = self.get_object()
        mode = (request.query_params.get('mode') or 'full').strip().lower()
        summary, results = self._build_sitting_results_payload(sitting, request.query_params, request.user)

        styles = _build_excel_styles(openpyxl)
        header_font = styles['header_font']
        header_fill = styles['header_fill']
        title_font = styles['title_font']
        body_font = styles['body_font']
        border = styles['border']
        center = styles['center']
        left = styles['left']

        # Batch-load assignments & students (with province + enrolled_classrooms) to avoid N+1
        assignments = list(
            SittingAssignment.objects.filter(sitting=sitting)
            .select_related('student', 'exam')
            .prefetch_related('student__enrolled_classrooms')
        )
        student_by_id = {a.student_id: a.student for a in assignments}
        exam_ids = list({a.exam_id for a in assignments} | set(sitting.exams.values_list('id', flat=True)))
        exams_list = list(
            Exam.objects.filter(id__in=exam_ids).prefetch_related('questions__options')
        )
        exam_by_id = {e.id: e for e in exams_list}
        exam_questions_map = {e.id: list(e.questions.all()) for e in exams_list}

        # ---- MODE: ABSENT / NOT SUBMITTED ONLY ----
        if mode == 'absent_only':
            wb = openpyxl.Workbook()
            ws = wb.active
            ws.title = 'DS Vang thi - Chua lam'
            headers_abs = [
                'STT', 'SBD / Mã HS', 'Họ và tên', 'Trường THPT',
                'Lớp / Đội tuyển', 'Tài khoản', 'Mã đề thi', 'Trạng thái'
            ]
            ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers_abs))
            c_title = ws.cell(
                row=1, column=1,
                value=f"DANH SÁCH THÍ SINH CHƯA NỘP / VẮNG THI - {sitting.name.upper()} (MÃ: {sitting.room_code})"
            )
            c_title.font = title_font
            c_title.alignment = center
            ws.row_dimensions[1].height = 26

            for col_i, h in enumerate(headers_abs, 1):
                c = ws.cell(row=3, column=col_i, value=h)
                c.font = header_font
                c.fill = header_fill
                c.alignment = center
                c.border = border
            ws.row_dimensions[3].height = 26

            pending_rows = [
                r for r in results
                if r.get('status') in ('NOT_STARTED', 'IN_PROGRESS') and not r.get('is_locked')
            ]
            for idx, r in enumerate(pending_rows, start=1):
                stu = student_by_id.get(r['student_id'])
                st_label = 'Đang làm bài (chưa nộp)' if r.get('status') == 'IN_PROGRESS' else 'Chưa bắt đầu (Vắng)'
                vals = [
                    idx,
                    r.get('student_id_code') or '',
                    r.get('student_name') or '',
                    r.get('student_school') or 'THPT Quất Lâm',
                    r.get('student_class') or 'Chưa phân lớp',
                    stu.username if stu else '',
                    r.get('exam_title') or '',
                    st_label,
                ]
                r_idx = 3 + idx
                for col_i, v in enumerate(vals, 1):
                    c = ws.cell(row=r_idx, column=col_i, value=v)
                    c.font = body_font
                    c.border = border
                    c.alignment = left if col_i in (3, 4, 7) else center

            ws.freeze_panes = 'D4'
            ws.auto_filter.ref = f"A3:{openpyxl.utils.get_column_letter(len(headers_abs))}{3 + len(pending_rows)}"
            _autofit_excel_columns(
                ws, openpyxl,
                fixed_widths={1: 7, 2: 15, 3: 26, 4: 28, 5: 18, 6: 18, 7: 30, 8: 24}
            )
            buf = io.BytesIO()
            wb.save(buf)
            buf.seek(0)
            resp = HttpResponse(
                buf.getvalue(),
                content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            )
            resp['Content-Disposition'] = f'attachment; filename="ds_vang_thi_ca_thi_{sitting.room_code}.xlsx"'
            return resp

        # ---- MODE: FULL 4-SHEET PACKAGE ----
        # Batch-load all sessions matching rows in `results` (zero N+1 queries)
        session_ids = [r['session_id'] for r in results if r.get('session_id')]
        sessions_by_id = {}
        if session_ids:
            for s in (
                ExamSession.objects.filter(id__in=session_ids)
                .select_related('student', 'exam')
                .defer(
                    'draft_answers', 'competency_scores', 'student__password', 'student__two_factor_secret',
                    'exam__description', 'exam__part2_matrix_rules',
                )
                .prefetch_related('student__enrolled_classrooms', 'answers__question__options')
            ):
                sessions_by_id[s.id] = s

        wb = openpyxl.Workbook()

        # ---- SHEET 1: BANG DIEM TONG HOP (26 COLUMNS — SYNCED WITH EXAM EXPORT) ----
        ws1 = wb.active
        ws1.title = '1. Bang diem Tong hop'
        headers1 = [
            'STT', 'SBD / Mã HS', 'Họ và tên', 'Trường THPT', 'Tỉnh / TP', 'Lớp',
            'Mã đề thi', 'Trạng thái',
            'Điểm P1', 'Số câu đúng P1',
            'Điểm P2 Chung', 'Điểm P2 CS', 'Điểm P2 ICT',
            'Nhánh tính điểm', 'Điểm P2', 'Tổng điểm', 'Hạng cụm', 'Hạng trường',
            'Giải thưởng HSG', 'Xếp loại', 'Kết luận tính điểm',
            'Bắt đầu làm', 'Thời gian nộp', 'Thời lượng làm bài', 'Hình thức nộp', 'Vi phạm'
        ]
        ws1.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers1))
        c_t1 = ws1.cell(
            row=1, column=1,
            value=f"BẢNG ĐIỂM TỔNG HỢP CA THI TẬP TRUNG - {sitting.name.upper()} (MÃ: {sitting.room_code})"
        )
        c_t1.font = title_font
        c_t1.alignment = center
        ws1.row_dimensions[1].height = 28

        for col_i, h in enumerate(headers1, start=1):
            cell = ws1.cell(row=3, column=col_i, value=h)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = center
            cell.border = border
        ws1.row_dimensions[3].height = 28

        for idx, r in enumerate(results, start=1):
            stu = student_by_id.get(r['student_id'])
            ex = exam_by_id.get(r['exam_id'])
            s = sessions_by_id.get(r.get('session_id')) if r.get('session_id') else None
            ex_qs = exam_questions_map.get(r['exam_id'], [])
            max_scale = (
                float((ex.part1_total_points or 0) + (ex.part2_total_points or 0))
                if ex else 20.0
            ) or 20.0

            province_val = (getattr(stu, 'province', '') or '') if stu else ''
            sbd_val = r.get('student_id_code') or (stu.username if stu else '—')
            status_vn = _sitting_status_vn(r.get('status', ''), bool(r.get('is_locked')))

            if s is not None and r.get('total_score') is not None:
                bd = ScoringMatrixEngine.compute_session_breakdown(s, exam_questions=ex_qs)
                p1_d = bd['part1']
                cm_d = bd['part2_common']
                eff_br = bd['conclusion']['effective_branch']
                eff_br_label = 'CS' if eff_br == 'CS' else ('ICT' if eff_br == 'ICT' else 'Chỉ Phần Chung')
                p1_correct_txt = f"{p1_d['correct_questions']}/{p1_d['total_questions']}"
                cm_txt = (
                    f"{cm_d['score']:.2f} ({cm_d['full_correct_questions']}/{cm_d['total_questions']} câu, "
                    f"{cm_d['correct_subitems']}/{cm_d['total_subitems']} ý)"
                    if cm_d['total_questions'] > 0 else '—'
                )
                cs_txt = _branch_cell_text_vn(bd['part2_cs'])
                ict_txt = _branch_cell_text_vn(bd['part2_ict'])
                formula_txt = bd['conclusion']['formula_text']
                grade_txt = _grade_classification_vn(float(r['total_score']), max_scale)
                _, sub_label = s.get_resolved_submission_type()
                dur_str = ExamSession.format_duration_vn(s.get_duration_spent_seconds())
                start_str = s.start_time.strftime('%H:%M:%S %d/%m/%Y') if s.start_time else '-'
                submit_str = s.submit_time.strftime('%H:%M:%S %d/%m/%Y') if s.submit_time else '-'
                viol_val = s.violation_count
                p1_val = float(s.part1_score)
                p2_val = float(s.part2_score)
                tot_val = float(s.total_score)
            else:
                eff_br_label = '—'
                p1_correct_txt = '—'
                cm_txt = '—'
                cs_txt = '—'
                ict_txt = '—'
                formula_txt = '—'
                grade_txt = '—'
                sub_label = r.get('submission_type_display') or '-'
                dur_str = r.get('duration_spent_display') or '-'
                start_str = s.start_time.strftime('%H:%M:%S %d/%m/%Y') if (s and s.start_time) else '-'
                submit_str = '-'
                viol_val = r.get('violation_count') or 0
                p1_val = None
                p2_val = None
                tot_val = None

            row_vals = [
                idx,
                sbd_val,
                r.get('student_name') or '',
                r.get('student_school') or 'THPT Quất Lâm',
                province_val,
                r.get('student_class') or 'Chưa phân lớp',
                r.get('exam_title') or '',
                status_vn,
                p1_val,
                p1_correct_txt,
                cm_txt,
                cs_txt,
                ict_txt,
                eff_br_label,
                p2_val,
                tot_val,
                r.get('rank_overall') if r.get('rank_overall') is not None else '',
                r.get('rank_in_school') if r.get('rank_in_school') is not None else '',
                r.get('award_label') or '—',
                grade_txt,
                formula_txt,
                start_str,
                submit_str,
                dur_str,
                sub_label or '-',
                viol_val,
            ]
            row_idx = 3 + idx
            for col_i, val in enumerate(row_vals, start=1):
                c = ws1.cell(row=row_idx, column=col_i, value=val)
                c.font = body_font
                c.border = border
                c.alignment = left if col_i in (3, 4, 5, 7, 21) else center
                if col_i in (9, 15, 16) and val is not None:
                    c.number_format = '0.00'

        ws1.freeze_panes = 'D4'
        ws1.auto_filter.ref = f"A3:{openpyxl.utils.get_column_letter(len(headers1))}{3 + len(results)}"
        _autofit_excel_columns(ws1, openpyxl, min_w=10, max_w=40)

        # ---- SHEET 2: THONG KE TRUONG & LOP ----
        ws2 = wb.create_sheet('2. Thong ke Truong & Lop')
        headers2 = [
            'Hạng đoàn', 'Trường THPT', 'Số TS', 'Điểm TB', 'Cao nhất',
            'Nhất', 'Nhì', 'Ba', 'KK', 'Tổng giải', 'Tỷ lệ đạt giải (%)'
        ]
        ws2.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers2))
        c_t2 = ws2.cell(row=1, column=1, value='BẢNG ĐỐI SÁNH CHẤT LƯỢNG VÀ CƠ CẤU GIẢI THEO TRƯỜNG')
        c_t2.font = title_font
        c_t2.alignment = center
        ws2.row_dimensions[1].height = 26

        for col_i, h in enumerate(headers2, start=1):
            cell = ws2.cell(row=3, column=col_i, value=h)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = center
            cell.border = border
        ws2.row_dimensions[3].height = 26

        for idx, sc in enumerate(summary['school_medal_tally'], start=1):
            vals = [
                idx, sc['school_name'], sc['student_count'], sc['avg_score'], sc['highest_score'],
                sc['first_count'], sc['second_count'], sc['third_count'], sc['honorable_count'],
                sc['total_awards'], sc['award_rate']
            ]
            r_idx = 3 + idx
            for col_i, v in enumerate(vals, start=1):
                c = ws2.cell(row=r_idx, column=col_i, value=v)
                c.font = body_font
                c.border = border
                c.alignment = left if col_i == 2 else center
                if col_i in (4, 5) and v is not None:
                    c.number_format = '0.00'

        _autofit_excel_columns(
            ws2, openpyxl,
            fixed_widths={1: 11, 2: 34, 3: 10, 4: 12, 5: 12, 6: 9, 7: 9, 8: 9, 9: 9, 10: 12, 11: 18}
        )

        # ---- SHEET 3: PHAN TICH CAU HOI ----
        ws3 = wb.create_sheet('3. Phan tich Cau hoi')
        headers3 = [
            'Mã đề thi', 'Câu', 'Phần', 'Nhánh', 'Mức độ',
            'Nội dung tóm tắt', 'Số lượt trả lời', 'Tỷ lệ đúng (%)'
        ]
        ws3.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers3))
        c_t3 = ws3.cell(row=1, column=1, value='PHÂN TÍCH ĐỘ KHÓ & TỶ LỆ ĐÚNG TỪNG CÂU HỎI')
        c_t3.font = title_font
        c_t3.alignment = center
        ws3.row_dimensions[1].height = 26

        for col_i, h in enumerate(headers3, start=1):
            cell = ws3.cell(row=3, column=col_i, value=h)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = center
            cell.border = border
        ws3.row_dimensions[3].height = 26

        # Aggregate answers across completed sessions in filtered results (1 batch query)
        completed_session_ids = [
            r['session_id'] for r in results
            if r.get('session_id') and r.get('total_score') is not None
        ]
        req_exam_id = (request.query_params.get('exam_id') or '').strip()
        target_exams = [
            e for e in exams_list
            if not req_exam_id or req_exam_id == 'ALL' or str(e.id) == req_exam_id
        ]
        answers_by_q = {}
        if completed_session_ids:
            for a in StudentAnswer.objects.filter(session_id__in=completed_session_ids).only(
                'question_id', 'is_correct', 'correct_subitems_count'
            ):
                answers_by_q.setdefault(a.question_id, []).append(a)

        q_row_idx = 4
        for ex in sorted(target_exams, key=lambda x: x.id):
            qs_sorted = sorted(
                exam_questions_map.get(ex.id, []),
                key=lambda x: (0 if x.part_type == 'PART_I' else 1, x.order_index, x.id)
            )
            for q in qs_sorted:
                q_ans = answers_by_q.get(q.id, [])
                cnt = len(q_ans)
                if q.part_type == 'PART_I':
                    rate = round((sum(1 for a in q_ans if a.is_correct) / cnt) * 100, 1) if cnt else 0.0
                else:
                    rate = round((sum(a.correct_subitems_count for a in q_ans) / (cnt * 4)) * 100, 1) if cnt else 0.0
                vals = [
                    ex.title,
                    q.order_index,
                    q.part_type,
                    q.branch,
                    q.difficulty_level,
                    (q.content or '').strip().replace('\n', ' ')[:120],
                    cnt,
                    rate,
                ]
                for col_i, v in enumerate(vals, start=1):
                    c = ws3.cell(row=q_row_idx, column=col_i, value=v)
                    c.font = body_font
                    c.border = border
                    c.alignment = left if col_i in (1, 6) else center
                q_row_idx += 1

        ws3.freeze_panes = 'C4'
        if q_row_idx > 4:
            ws3.auto_filter.ref = f"A3:{openpyxl.utils.get_column_letter(len(headers3))}{q_row_idx - 1}"
        _autofit_excel_columns(
            ws3, openpyxl,
            fixed_widths={1: 30, 2: 8, 3: 11, 4: 11, 5: 11, 6: 52, 7: 16, 8: 15}
        )

        # ---- SHEET 4: THONG KE THEO MA DE ----
        ws4 = wb.create_sheet('4. Thong ke theo Ma de')
        headers4 = [
            'STT', 'Mã đề thi', 'Tổng phân', 'Đã nộp', 'Đang làm',
            'Bị khóa', 'Điểm TB', 'Cao nhất', 'Thấp nhất'
        ]
        ws4.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers4))
        c_t4 = ws4.cell(row=1, column=1, value='THỐNG KÊ CÂN BẰNG PHÂN ĐỀ & KẾT QUẢ THEO MÃ ĐỀ')
        c_t4.font = title_font
        c_t4.alignment = center
        ws4.row_dimensions[1].height = 26

        for col_i, h in enumerate(headers4, start=1):
            cell = ws4.cell(row=3, column=col_i, value=h)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = center
            cell.border = border
        ws4.row_dimensions[3].height = 26

        for idx, eb in enumerate(summary['exams_breakdown'], start=1):
            vals = [
                idx, eb['exam_title'], eb['total_assigned'], eb['submitted'], eb['in_progress'],
                eb['locked'], eb['average_score'], eb['highest_score'], eb['lowest_score']
            ]
            r_idx = 3 + idx
            for col_i, v in enumerate(vals, start=1):
                c = ws4.cell(row=r_idx, column=col_i, value=v)
                c.font = body_font
                c.border = border
                c.alignment = left if col_i == 2 else center
                if col_i in (7, 8, 9) and v is not None:
                    c.number_format = '0.00'

        _autofit_excel_columns(
            ws4, openpyxl,
            fixed_widths={1: 7, 2: 38, 3: 12, 4: 10, 5: 11, 6: 10, 7: 11, 8: 11, 9: 11}
        )

        # Shared cell fills/fonts for per-student True/False sheets (5 & 6)
        from .hsg_report import evaluate_part2_subitems
        fill_right = openpyxl.styles.PatternFill('solid', fgColor='DCFCE7')
        fill_wrong = openpyxl.styles.PatternFill('solid', fgColor='FEE2E2')
        fill_skip = openpyxl.styles.PatternFill('solid', fgColor='F1F5F9')
        fill_key = openpyxl.styles.PatternFill('solid', fgColor='DBEAFE')
        fill_section = openpyxl.styles.PatternFill('solid', fgColor='E0E7FF')
        font_right = openpyxl.styles.Font(name='Times New Roman', size=10, bold=True, color='166534')
        font_wrong = openpyxl.styles.Font(name='Times New Roman', size=10, bold=True, color='991B1B')
        font_skip = openpyxl.styles.Font(name='Times New Roman', size=10, italic=True, color='64748B')
        font_section = openpyxl.styles.Font(name='Times New Roman', size=11, bold=True, color='1E3A8A')
        font_bold_body = openpyxl.styles.Font(name='Times New Roman', size=10, bold=True, color='0F172A')

        # Build fast lookup (session_id, question_id) -> StudentAnswer from already-prefetched sessions
        ans_lookup = {}
        for sid, s_obj in sessions_by_id.items():
            for a_obj in s_obj.answers.all():
                ans_lookup[(sid, a_obj.question_id)] = a_obj

        # Group completed student rows by exam_id so multi-exam sittings get one clean table per exam code
        completed_rows_by_exam = {}
        for r in results:
            if r.get('session_id') and r.get('total_score') is not None and r['session_id'] in sessions_by_id:
                completed_rows_by_exam.setdefault(r['exam_id'], []).append(r)

        def _branch_label_vn(br: str) -> str:
            if br == 'CS':
                return 'KHMT (CS)'
            if br == 'ICT':
                return 'THƯD (ICT)'
            return 'Phần chung'

        def _student_header_label(r: dict) -> str:
            name = r.get('student_name') or 'HS'
            cls = r.get('student_class') or ''
            return f"{name}\n({cls})" if cls else name

        # ---- SHEET 5: CHI TIET PHAN I (ĐÚNG / SAI TỪNG CÂU × TỪNG HỌC SINH) ----
        ws5 = wb.create_sheet('5. Chi tiet Phan I')
        max_stu_count = max((len(v) for v in completed_rows_by_exam.values()), default=0)
        s5_span = max(2 + max_stu_count + 4, 8)
        ws5.merge_cells(start_row=1, start_column=1, end_row=1, end_column=s5_span)
        c_t5 = ws5.cell(
            row=1, column=1,
            value=f"CHI TIẾT ĐÚNG / SAI TỪNG CÂU PHẦN I (TRẮC NGHIỆM) - {sitting.name.upper()}"
        )
        c_t5.font = title_font
        c_t5.alignment = center
        ws5.row_dimensions[1].height = 26

        ws5.merge_cells(start_row=2, start_column=1, end_row=2, end_column=s5_span)
        c_sub5 = ws5.cell(row=2, column=1, value='Ô xanh lá: HS trả lời ĐÚNG • Ô đỏ nhạt: HS trả lời SAI • Ô xám: Bỏ trống.')
        c_sub5.font = openpyxl.styles.Font(name='Times New Roman', size=10, italic=True, color='475569')
        c_sub5.alignment = left

        r_s5 = 4
        wrote_any_p1 = False
        for ex in sorted(target_exams, key=lambda x: x.id):
            p1_qs = sorted(
                [q for q in exam_questions_map.get(ex.id, []) if q.part_type == 'PART_I'],
                key=lambda x: (x.order_index, x.id)
            )
            ex_rows = completed_rows_by_exam.get(ex.id, [])
            if not p1_qs:
                continue
            wrote_any_p1 = True

            tbl_cols = 2 + len(ex_rows) + 4
            ws5.merge_cells(start_row=r_s5, start_column=1, end_row=r_s5, end_column=tbl_cols)
            c_sec = ws5.cell(
                row=r_s5, column=1,
                value=f"Mã đề: {ex.title} ({len(p1_qs)} câu Phần I • {len(ex_rows)} HS đã nộp)"
            )
            c_sec.font = font_section
            c_sec.fill = fill_section
            c_sec.alignment = left
            ws5.row_dimensions[r_s5].height = 22
            r_s5 += 1

            h5 = ['Câu', 'Đáp án chuẩn'] + [_student_header_label(r) for r in ex_rows] + [
                'Số HS đúng', 'Số HS sai', 'Tỷ lệ sai (%)', 'Danh sách HS làm sai'
            ]
            for ci, h in enumerate(h5, start=1):
                c = ws5.cell(row=r_s5, column=ci, value=h)
                c.font = header_font
                c.fill = header_fill
                c.alignment = center
                c.border = border
            ws5.row_dimensions[r_s5].height = 30
            r_s5 += 1

            for q in p1_qs:
                opts_sorted = sorted(list(q.options.all()), key=lambda o: (o.order_index, o.id))
                correct_opt = next((o for o in opts_sorted if o.is_correct), None)
                key_lbl = (correct_opt.label or '').upper().rstrip('.)') if correct_opt else '—'

                c_q = ws5.cell(row=r_s5, column=1, value=f"Câu {q.order_index}")
                c_q.font = font_bold_body
                c_q.alignment = center
                c_q.border = border

                c_k = ws5.cell(row=r_s5, column=2, value=key_lbl)
                c_k.font = font_bold_body
                c_k.fill = fill_key
                c_k.alignment = center
                c_k.border = border

                ok_cnt = 0
                wrong_names = []
                for s_idx, r in enumerate(ex_rows, start=3):
                    ans = ans_lookup.get((r['session_id'], q.id))
                    c_cell = ws5.cell(row=r_s5, column=s_idx)
                    c_cell.alignment = center
                    c_cell.border = border
                    has_choice = bool(ans and (ans.selected_option_id is not None or bool(ans.selected_option_label)))
                    if not has_choice:
                        c_cell.value = '—'
                        c_cell.font = font_skip
                        c_cell.fill = fill_skip
                        wrong_names.append(f"{r['student_name']} (—)")
                    else:
                        if ans.selected_option:
                            chosen = (ans.selected_option.label or '').upper().rstrip('.)')
                        else:
                            chosen = (ans.selected_option_label or '').upper().rstrip('.)')
                        if ans.is_correct:
                            ok_cnt += 1
                            c_cell.value = f"{chosen} ✓"
                            c_cell.font = font_right
                            c_cell.fill = fill_right
                        else:
                            c_cell.value = f"{chosen} ✗"
                            c_cell.font = font_wrong
                            c_cell.fill = fill_wrong
                            wrong_names.append(f"{r['student_name']} ({chosen})")

                total_stu = len(ex_rows)
                err_cnt = max(0, total_stu - ok_cnt)
                err_rate = round((err_cnt / total_stu) * 100, 1) if total_stu > 0 else 0.0
                b_col = 3 + len(ex_rows)
                for offset, val in enumerate([ok_cnt, err_cnt, err_rate]):
                    sc = ws5.cell(row=r_s5, column=b_col + offset, value=val)
                    sc.font = font_bold_body if offset == 0 else body_font
                    sc.alignment = center
                    sc.border = border
                c_who = ws5.cell(row=r_s5, column=b_col + 3, value=', '.join(wrong_names) if wrong_names else 'Không có')
                c_who.font = font_wrong if wrong_names else font_skip
                c_who.alignment = left
                c_who.border = border
                r_s5 += 1

            r_s5 += 1

        if not wrote_any_p1:
            ws5.cell(row=4, column=1, value='Không có câu hỏi Phần I trong phạm vi lọc hiện tại.').font = font_skip

        ws5.freeze_panes = 'C6'
        _autofit_excel_columns(
            ws5, openpyxl,
            fixed_widths={
                1: 11,
                2: 14,
                **{i: 14 for i in range(3, 3 + max_stu_count)},
                3 + max_stu_count: 12,
                4 + max_stu_count: 12,
                5 + max_stu_count: 14,
                6 + max_stu_count: 42,
            }
        )

        # ---- SHEET 6: CHI TIET PHAN II (ĐÚNG / SAI TỪNG CÂU & TỪNG Ý a/b/c/d × TỪNG HỌC SINH) ----
        ws6 = wb.create_sheet('6. Chi tiet Phan II')
        s6_span = max(6 + max_stu_count * 2, 4 + max_stu_count + 4, 10)
        ws6.merge_cells(start_row=1, start_column=1, end_row=1, end_column=s6_span)
        c_t6 = ws6.cell(
            row=1, column=1,
            value=f"CHI TIẾT ĐÚNG / SAI TỪNG CÂU & TỪNG Ý PHẦN II - {sitting.name.upper()}"
        )
        c_t6.font = title_font
        c_t6.alignment = center
        ws6.row_dimensions[1].height = 26

        ws6.merge_cells(start_row=2, start_column=1, end_row=2, end_column=s6_span)
        c_sub6 = ws6.cell(row=2, column=1, value='Ô xanh lá: ĐÚNG • Ô đỏ nhạt: SAI • Ô xám: Không thi nhánh này / bỏ trống.')
        c_sub6.font = openpyxl.styles.Font(name='Times New Roman', size=10, italic=True, color='475569')
        c_sub6.alignment = left

        branch_rank = {'COMMON': 0, 'CS': 1, 'ICT': 2}
        r_s6 = 4
        wrote_any_p2 = False
        for ex in sorted(target_exams, key=lambda x: x.id):
            p2_qs = sorted(
                [q for q in exam_questions_map.get(ex.id, []) if q.part_type != 'PART_I'],
                key=lambda x: (branch_rank.get(x.branch or 'COMMON', 9), x.order_index, x.id)
            )
            ex_rows = completed_rows_by_exam.get(ex.id, [])
            if not p2_qs:
                continue
            wrote_any_p2 = True

            # Precompute skipped branches per session for this exam
            skipped_br_map = {}
            for r in ex_rows:
                s_obj = sessions_by_id[r['session_id']]
                bd_s = ScoringMatrixEngine.compute_session_breakdown(s_obj, exam_questions=exam_questions_map.get(ex.id, []))
                sk_set = set()
                if bd_s['part2_cs']['status'] in ('NOT_SELECTED', 'SKIPPED'):
                    sk_set.add('CS')
                if bd_s['part2_ict']['status'] in ('NOT_SELECTED', 'SKIPPED'):
                    sk_set.add('ICT')
                skipped_br_map[r['session_id']] = sk_set

            # Title banner for this exam code
            tbl_span_a = max(6 + len(ex_rows) * 2, 10)
            ws6.merge_cells(start_row=r_s6, start_column=1, end_row=r_s6, end_column=tbl_span_a)
            c_sec_ex = ws6.cell(
                row=r_s6, column=1,
                value=f"Mã đề: {ex.title} ({len(p2_qs)} câu Phần II • {len(ex_rows)} HS đã nộp)"
            )
            c_sec_ex.font = font_section
            c_sec_ex.fill = fill_section
            c_sec_ex.alignment = left
            ws6.row_dimensions[r_s6].height = 22
            r_s6 += 1

            # 6A. Bảng chấm số ý đúng & điểm từng câu theo HS
            ws6.cell(row=r_s6, column=1, value='A. SỐ Ý ĐÚNG & ĐIỂM SỐ TỪNG CÂU PHẦN II THEO HỌC SINH').font = font_bold_body
            r_s6 += 1
            h6a = ['Câu', 'Phân ban', 'ĐA a)', 'ĐA b)', 'ĐA c)', 'ĐA d)']
            for r in ex_rows:
                h6a.append(f"{r['student_name']}\n(Ý đúng)")
                h6a.append(f"{r['student_name']}\n(Điểm)")
            for ci, h in enumerate(h6a, start=1):
                c = ws6.cell(row=r_s6, column=ci, value=h)
                c.font = header_font
                c.fill = header_fill
                c.alignment = center
                c.border = border
            ws6.row_dimensions[r_s6].height = 30
            r_s6 += 1

            for q in p2_qs:
                opts_sorted = sorted(list(q.options.all()), key=lambda o: (o.order_index, o.id))
                keys_4 = [('Đ' if o.is_correct else 'S') for o in opts_sorted[:4]]
                while len(keys_4) < 4:
                    keys_4.append('—')
                q_lbl = f"Câu {q.order_index}"
                br_lbl = _branch_label_vn(q.branch or 'COMMON')
                for ci, val in enumerate([q_lbl, br_lbl] + keys_4, start=1):
                    c = ws6.cell(row=r_s6, column=ci, value=val)
                    c.font = font_bold_body if ci == 1 else body_font
                    c.alignment = left if ci == 2 else center
                    c.border = border
                    if ci >= 3:
                        c.fill = fill_key

                for s_idx, r in enumerate(ex_rows):
                    sid = r['session_id']
                    ans = ans_lookup.get((sid, q.id))
                    eval_p2 = evaluate_part2_subitems(q, ans)
                    q_br = q.branch or 'COMMON'
                    is_br_skip = q_br != 'COMMON' and q_br in skipped_br_map.get(sid, set()) and not eval_p2['has_any']

                    c_sub = ws6.cell(row=r_s6, column=7 + s_idx * 2)
                    c_pts = ws6.cell(row=r_s6, column=8 + s_idx * 2)
                    c_sub.border = border
                    c_pts.border = border
                    c_sub.alignment = center
                    c_pts.alignment = center
                    if is_br_skip:
                        c_sub.value = '—'
                        c_pts.value = 'Không thi'
                        c_sub.font = font_skip
                        c_pts.font = font_skip
                        c_sub.fill = fill_skip
                        c_pts.fill = fill_skip
                    else:
                        total_subs = len(opts_sorted) or 4
                        c_ok_sub = eval_p2['correct_count']
                        score_val = float(ans.score_awarded) if ans else 0.0
                        c_sub.value = f"{c_ok_sub}/{total_subs}"
                        c_pts.value = score_val
                        c_pts.number_format = '0.00'
                        if c_ok_sub >= total_subs:
                            c_sub.font = font_right; c_sub.fill = fill_right
                            c_pts.font = font_right; c_pts.fill = fill_right
                        elif c_ok_sub == 0:
                            c_sub.font = font_wrong; c_sub.fill = fill_wrong
                            c_pts.font = font_wrong; c_pts.fill = fill_wrong
                        else:
                            c_sub.font = body_font
                            c_pts.font = body_font
                r_s6 += 1

            # 6B. Chi tiết Đúng/Sai từng ý (a, b, c, d) × từng HS
            r_s6 += 1
            ws6.cell(row=r_s6, column=1, value='B. ĐÚNG / SAI CHI TIẾT TỪNG Ý (a, b, c, d) VÀ DANH SÁCH HỌC SINH LÀM SAI').font = font_bold_body
            r_s6 += 1
            h6b = ['Câu', 'Ý', 'Đáp án chuẩn'] + [_student_header_label(r) for r in ex_rows] + [
                'Số HS đúng', 'Số HS sai', 'Tỷ lệ sai (%)', 'Danh sách HS làm sai'
            ]
            for ci, h in enumerate(h6b, start=1):
                c = ws6.cell(row=r_s6, column=ci, value=h)
                c.font = header_font
                c.fill = header_fill
                c.alignment = center
                c.border = border
            ws6.row_dimensions[r_s6].height = 30
            r_s6 += 1

            for q in p2_qs:
                opts_sorted = sorted(list(q.options.all()), key=lambda o: (o.order_index, o.id))
                q_br = q.branch or 'COMMON'
                q_lbl = f"Câu {q.order_index} ({q_br})" if q_br != 'COMMON' else f"Câu {q.order_index}"
                eval_cache = {
                    r['session_id']: evaluate_part2_subitems(q, ans_lookup.get((r['session_id'], q.id)))
                    for r in ex_rows
                }
                for o_idx, opt in enumerate(opts_sorted):
                    sub_lbl = (opt.label or chr(97 + o_idx)).lower().rstrip('.)')
                    key_txt = 'Đ' if opt.is_correct else 'S'
                    c1 = ws6.cell(row=r_s6, column=1, value=q_lbl)
                    c2 = ws6.cell(row=r_s6, column=2, value=f"Ý {sub_lbl})")
                    c3 = ws6.cell(row=r_s6, column=3, value=key_txt)
                    c1.font = font_bold_body; c1.alignment = center; c1.border = border
                    c2.font = body_font; c2.alignment = center; c2.border = border
                    c3.font = font_bold_body; c3.alignment = center; c3.border = border; c3.fill = fill_key

                    active_cnt = 0
                    ok_cnt = 0
                    wrong_names = []
                    for s_idx, r in enumerate(ex_rows, start=4):
                        sid = r['session_id']
                        ev = eval_cache[sid]
                        is_br_skip = q_br != 'COMMON' and q_br in skipped_br_map.get(sid, set()) and not ev['has_any']
                        sub_item = next((si for si in ev['subitems'] if si['label'] == sub_lbl), None)
                        c_cell = ws6.cell(row=r_s6, column=s_idx)
                        c_cell.alignment = center
                        c_cell.border = border
                        if is_br_skip:
                            c_cell.value = 'Không thi'
                            c_cell.font = font_skip
                            c_cell.fill = fill_skip
                        else:
                            active_cnt += 1
                            if sub_item and sub_item['is_correct'] is True:
                                ok_cnt += 1
                                c_cell.value = f"{sub_item['chosen']} ✓"
                                c_cell.font = font_right
                                c_cell.fill = fill_right
                            elif sub_item and sub_item['is_correct'] is False:
                                c_cell.value = f"{sub_item['chosen']} ✗"
                                c_cell.font = font_wrong
                                c_cell.fill = fill_wrong
                                wrong_names.append(f"{r['student_name']} ({sub_item['chosen']})")
                            else:
                                c_cell.value = '—'
                                c_cell.font = font_skip
                                c_cell.fill = fill_skip
                                wrong_names.append(f"{r['student_name']} (—)")

                    b_col = 4 + len(ex_rows)
                    if active_cnt == 0:
                        for off, v in enumerate(['—', '—', '—', f"Chưa có HS làm nhánh {q_br}"]):
                            c_end = ws6.cell(row=r_s6, column=b_col + off, value=v)
                            c_end.font = font_skip; c_end.fill = fill_skip; c_end.border = border
                            c_end.alignment = left if off == 3 else center
                    else:
                        err_cnt = max(0, active_cnt - ok_cnt)
                        err_rate = round((err_cnt / active_cnt) * 100, 1)
                        for off, v in enumerate([ok_cnt, err_cnt, err_rate]):
                            c_end = ws6.cell(row=r_s6, column=b_col + off, value=v)
                            c_end.font = font_bold_body if off == 0 else body_font
                            c_end.alignment = center
                            c_end.border = border
                        c_who = ws6.cell(row=r_s6, column=b_col + 3, value=', '.join(wrong_names) if wrong_names else 'Không có')
                        c_who.font = font_wrong if wrong_names else font_skip
                        c_who.alignment = left
                        c_who.border = border
                    r_s6 += 1

            r_s6 += 2

        if not wrote_any_p2:
            ws6.cell(row=4, column=1, value='Không có câu hỏi Phần II trong phạm vi lọc hiện tại.').font = font_skip

        for ci in range(1, s6_span + 1):
            ws6.column_dimensions[openpyxl.utils.get_column_letter(ci)].width = 16 if ci not in (1, 2) else 15
        if max_stu_count >= 0:
            ws6.column_dimensions[openpyxl.utils.get_column_letter(4 + max_stu_count + 3)].width = 40

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        resp = HttpResponse(
            buf.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        resp['Content-Disposition'] = f'attachment; filename="Bang_diem_Ca_thi_{sitting.room_code}.xlsx"'
        return resp

    @action(detail=True, methods=['get', 'post'])
    def broadcasts(self, request, pk=None):
        from .access_policy import can_teacher_control_sitting
        sitting = self.get_object()
        from assessment.models import ExamBroadcast

        if request.method == 'GET':
            broadcasts = ExamBroadcast.objects.filter(sitting=sitting).order_by('-created_at')
            data = [{"id": b.id, "message": b.message, "created_at": b.created_at} for b in broadcasts]
            return Response(data)

        elif request.method == 'POST':
            if not can_teacher_control_sitting(request.user, sitting):
                return Response({"detail": "Chỉ giáo viên chủ trì ca thi hoặc Quản trị viên mới có quyền gửi thông báo."}, status=status.HTTP_403_FORBIDDEN)

            message = request.data.get('message', '').strip()
            if not message:
                return Response({"detail": "Nội dung không được để trống."}, status=status.HTTP_400_BAD_REQUEST)

            broadcast = ExamBroadcast.objects.create(sitting=sitting, message=message)
            return Response({
                "id": broadcast.id,
                "message": broadcast.message,
                "created_at": broadcast.created_at
            }, status=status.HTTP_201_CREATED)




