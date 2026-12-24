import re
import unicodedata
from typing import Any, Optional, Tuple
from django.db.models import Q


DEFAULT_LEGACY_SCHOOL = 'THPT Quất Lâm'


def normalize_school_key(name: Optional[str]) -> str:
    """
    Normalize Vietnamese school names for reliable matching:
    e.g., 'Trường THPT Quất Lâm', 'THPT Quất Lâm', and 'THPT Quat Lam'
    all normalize to 'thpt quat lam'.
    """
    if not name:
        return ''
    s = str(name).strip()
    if not s:
        return ''
    s = unicodedata.normalize('NFD', s)
    s = ''.join(ch for ch in s if unicodedata.category(ch) != 'Mn')
    s = s.replace('đ', 'd').replace('Đ', 'D')
    s = s.lower()
    s = re.sub(r'\s+', ' ', s).strip()
    if s.startswith('truong '):
        s = s[7:].strip()
    return s


def _get_user_school_key(user) -> str:
    if not user:
        return ''
    return normalize_school_key(getattr(user, 'school', '') or DEFAULT_LEGACY_SCHOOL)


def _get_exam_creator_school_key(exam) -> str:
    creator = getattr(exam, 'creator', None)
    if creator and (getattr(creator, 'school', '') or '').strip():
        return normalize_school_key(creator.school)
    return normalize_school_key(DEFAULT_LEGACY_SCHOOL)


def can_teacher_control_exam(user, exam) -> bool:
    """
    Returns True iff user can edit exam, unlock/extend/force-submit sessions,
    or release/freeze results (Admin, Superuser, Exam Creator, or Sitting Creator).
    """
    if not user or not user.is_authenticated:
        return False
    if getattr(user, 'is_superuser', False) or getattr(user, 'role', None) == 'ADMIN':
        return True
    if getattr(exam, 'creator_id', None) == user.id:
        return True
    if exam.sittings.filter(creator=user).exists():
        return True
    return False


def can_teacher_view_exam(user, exam) -> bool:
    """
    Returns True iff user can view analytics/reports and read-only Live Proctor:
    controllers, shared teachers, participating sitting teachers, or member-school
    teachers of an INTER_SCHOOL exam.
    """
    if not user or not user.is_authenticated:
        return False
    if can_teacher_control_exam(user, exam):
        return True
    if exam.shared_teachers.filter(id=user.id).exists():
        return True
    if getattr(exam, 'is_shared_with_all_teachers', False):
        return True
    if exam.sittings.filter(participating_teachers=user).exists():
        return True
    if getattr(user, 'role', None) == 'TEACHER' and getattr(exam, 'exam_scope', 'SCHOOL') == 'INTER_SCHOOL':
        schools = getattr(exam, 'participating_schools', None) or []
        if not schools:
            return True
        allowed_keys = {normalize_school_key(s) for s in schools if normalize_school_key(s)}
        if _get_user_school_key(user) in allowed_keys:
            return True
    if getattr(user, 'role', None) == 'TEACHER':
        u_sk = _get_user_school_key(user)
        for sitting in exam.sittings.filter(sitting_scope='INTER_SCHOOL'):
            s_schools = sitting.participating_schools or []
            if not s_schools:
                return True
            if u_sk in {normalize_school_key(s) for s in s_schools if normalize_school_key(s)}:
                return True
    return False


def _get_sitting_creator_school_key(sitting) -> str:
    creator = getattr(sitting, 'creator', None)
    if creator and (getattr(creator, 'school', '') or '').strip():
        return normalize_school_key(creator.school)
    return normalize_school_key(DEFAULT_LEGACY_SCHOOL)


def can_teacher_control_sitting(user, sitting) -> bool:
    """Returns True iff user can edit/activate/deactivate/delete/broadcast/release a sitting."""
    if not user or not user.is_authenticated:
        return False
    if getattr(user, 'is_superuser', False) or getattr(user, 'role', None) == 'ADMIN':
        return True
    if getattr(sitting, 'creator_id', None) == user.id:
        return True
    return False


def can_teacher_view_sitting(user, sitting) -> bool:
    """Returns True iff user can view sitting results & live proctor (read-only for member schools)."""
    if not user or not user.is_authenticated:
        return False
    if can_teacher_control_sitting(user, sitting):
        return True
    if sitting.participating_teachers.filter(id=user.id).exists():
        return True
    if getattr(user, 'role', None) == 'TEACHER' and getattr(sitting, 'sitting_scope', 'INTER_SCHOOL') == 'INTER_SCHOOL':
        schools = getattr(sitting, 'participating_schools', None) or []
        if not schools:
            return True
        allowed_keys = {normalize_school_key(s) for s in schools if normalize_school_key(s)}
        return _get_user_school_key(user) in allowed_keys
    return False


def is_student_eligible_for_sitting(student, sitting) -> Tuple[bool, str]:
    """Check whether a student is allowed to enter a centralized ExamSitting."""
    if not getattr(sitting, 'is_active', False):
        return False, 'Ca thi này hiện chưa được mở hoặc đã thu hồi.'

    scope = getattr(sitting, 'sitting_scope', 'INTER_SCHOOL') or 'INTER_SCHOOL'
    student_school_key = _get_user_school_key(student)

    if scope == 'INTER_SCHOOL':
        schools = getattr(sitting, 'participating_schools', None) or []
        if schools:
            allowed_keys = {normalize_school_key(s) for s in schools if normalize_school_key(s)}
            if student_school_key not in allowed_keys:
                return False, 'Ca thi liên trường này không mở cho trường của bạn.'
    else:
        creator_school_key = _get_sitting_creator_school_key(sitting)
        in_creator_classroom = (
            sitting.creator_id is not None
            and student.enrolled_classrooms.filter(teacher_id=sitting.creator_id).exists()
        )
        if not in_creator_classroom and creator_school_key and student_school_key != creator_school_key:
            return False, 'Ca thi này chỉ dành cho học sinh thuộc trường tổ chức.'

    # Only enforce class-level filtering when the sitting is explicitly scoped to CLASS.
    # Prevents stale assigned_classes values from blocking SCHOOL / INTER_SCHOOL participants.
    if scope == 'CLASS':
        assigned_raw = (sitting.assigned_classes or '').strip()
        if assigned_raw and not _is_open_all_classes(assigned_raw):
            allowed_cls = [c.strip().lower() for c in assigned_raw.split(',') if c.strip()]
            s_cls = (student.class_name or '').strip().lower()
            s_enrolled = {n.strip().lower() for n in student.enrolled_classrooms.values_list('name', flat=True) if n}
            if (s_cls and s_cls in allowed_cls) or (s_enrolled & set(allowed_cls)):
                return True, ''
            return False, f"Ca thi này chỉ dành cho các lớp: {sitting.assigned_classes}. Lớp của bạn là '{student.class_name or 'Chưa phân lớp'}'."

    return True, ''


def get_active_sitting_assignment(student, exam):
    """Return latest SittingAssignment for (student, exam) whose sitting is active."""
    if not student or not getattr(student, 'is_authenticated', False):
        return None
    from exams.models import SittingAssignment
    return (
        SittingAssignment.objects.filter(
            student=student,
            exam=exam,
            sitting__is_active=True,
        )
        .select_related('sitting')
        .order_by('-id')
        .first()
    )


def are_results_released_for_student(exam, student=None, now=None) -> Tuple[bool, bool, Optional[Any]]:
    """
    Resolve (score_released, explanation_released, result_release_at) honoring
    the student's sitting assignment (preferring active sitting, then latest sitting)
    before falling back to the standalone exam settings.
    """
    if student is not None:
        from exams.models import SittingAssignment
        assign = (
            SittingAssignment.objects.filter(student=student, exam=exam, sitting__is_active=True)
            .select_related('sitting')
            .order_by('-id')
            .first()
        )
        if not assign:
            assign = (
                SittingAssignment.objects.filter(student=student, exam=exam)
                .select_related('sitting')
                .order_by('-id')
                .first()
            )
        if assign and assign.sitting:
            s_ok, e_ok = assign.sitting.are_results_released(now=now)
            return s_ok, e_ok, assign.sitting.result_release_at
    s_ok, e_ok = exam.are_results_released(now=now)
    return s_ok, e_ok, exam.result_release_at


def _is_open_all_classes(assigned_classes: Optional[str]) -> bool:
    if not assigned_classes or not assigned_classes.strip():
        return True
    low = assigned_classes.strip().lower()
    norm = normalize_school_key(assigned_classes)
    return 'toàn trường' in low or 'toan truong' in norm


def is_student_eligible_for_exam(student, exam) -> Tuple[bool, str]:
    """
    Single source of truth for student exam eligibility across ExamViewSet,
    ExamLobbyView, and StartExamSessionView.
    """
    from exams.models import SittingAssignment

    if SittingAssignment.objects.filter(
        student=student,
        exam=exam,
        sitting__is_active=True
    ).exists():
        return True, ''

    if not exam.is_active or not exam.is_assigned:
        return False, 'Đề thi này đang ở dạng bản nháp trong ngân hàng và chưa được Giáo viên giao. Vui lòng liên hệ Thầy/Cô để được mở đề!'

    # Explicitly assigned via ClassRoom M2M IDs
    assigned_cr_ids = list(exam.assigned_classrooms.values_list('id', flat=True))
    if assigned_cr_ids:
        if student.enrolled_classrooms.filter(id__in=assigned_cr_ids).exists():
            return True, ''

    scope = getattr(exam, 'exam_scope', 'SCHOOL') or 'SCHOOL'
    student_school_key = _get_user_school_key(student)

    if scope == 'INTER_SCHOOL':
        schools = getattr(exam, 'participating_schools', None) or []
        if schools:
            allowed_keys = {normalize_school_key(s) for s in schools if normalize_school_key(s)}
            if student_school_key not in allowed_keys:
                return False, 'Đề thi liên trường này không mở cho trường của bạn.'
    else:
        creator_school_key = _get_exam_creator_school_key(exam)
        in_creator_classroom = (
            exam.creator_id is not None
            and student.enrolled_classrooms.filter(teacher_id=exam.creator_id).exists()
        )
        if not in_creator_classroom and creator_school_key and student_school_key != creator_school_key:
            return False, 'Đề thi này chỉ lưu hành nội bộ trong trường của giáo viên giao đề.'

    # Class restriction check
    if scope == 'CLASS' and assigned_cr_ids:
        # Already checked M2M enrollment above; allow fallback string match within same school
        assigned_raw = (exam.assigned_classes or '').strip()
        if assigned_raw and not _is_open_all_classes(assigned_raw):
            allowed_cls = [c.strip().lower() for c in assigned_raw.split(',') if c.strip()]
            s_cls = (student.class_name or '').strip().lower()
            s_enrolled = {n.strip().lower() for n in student.enrolled_classrooms.values_list('name', flat=True) if n}
            if (s_cls and s_cls in allowed_cls) or (s_enrolled & set(allowed_cls)):
                return True, ''
        return False, 'Bạn không thuộc lớp/đội tuyển được giao đề thi này.'

    assigned_raw = (exam.assigned_classes or '').strip()
    if assigned_raw and not _is_open_all_classes(assigned_raw):
        allowed_cls = [c.strip().lower() for c in assigned_raw.split(',') if c.strip()]
        s_cls = (student.class_name or '').strip().lower()
        s_enrolled = {n.strip().lower() for n in student.enrolled_classrooms.values_list('name', flat=True) if n}
        if (s_cls and s_cls in allowed_cls) or (s_enrolled & set(allowed_cls)):
            return True, ''
        return False, f'Đề thi này chỉ dành cho lớp: {exam.assigned_classes}.'

    return True, ''


def get_assigned_students_queryset(exam):
    """
    Returns active STUDENT User queryset accurately scoped to this exam's
    SittingAssignments, ClassRooms, or School/Inter-school rules.
    """
    from authentication.models import User
    from exams.models import SittingAssignment

    base_qs = User.objects.filter(role=User.Role.STUDENT, status=User.Status.ACTIVE)

    sitting_student_ids = list(
        SittingAssignment.objects.filter(sitting__exams=exam)
        .values_list('student_id', flat=True)
        .distinct()
    )
    if sitting_student_ids:
        return base_qs.filter(id__in=sitting_student_ids).distinct()

    if not exam.is_assigned:
        return User.objects.none()

    scope = getattr(exam, 'exam_scope', 'SCHOOL') or 'SCHOOL'
    assigned_cr_ids = list(exam.assigned_classrooms.values_list('id', flat=True))

    if scope == 'CLASS' and assigned_cr_ids:
        return base_qs.filter(enrolled_classrooms__id__in=assigned_cr_ids).distinct()

    # Candidate school pool
    if scope == 'INTER_SCHOOL':
        schools = getattr(exam, 'participating_schools', None) or []
        if schools:
            allowed_keys = {normalize_school_key(s) for s in schools if normalize_school_key(s)}
            school_ids = [
                u.id for u in base_qs.only('id', 'school')
                if _get_user_school_key(u) in allowed_keys
            ]
            pool_qs = base_qs.filter(id__in=school_ids)
        else:
            pool_qs = base_qs
    else:
        creator_school_key = _get_exam_creator_school_key(exam)
        creator_classroom_stu_ids = set()
        if exam.creator_id:
            creator_classroom_stu_ids = set(
                base_qs.filter(enrolled_classrooms__teacher_id=exam.creator_id)
                .values_list('id', flat=True)
            )
        matching_ids = [
            u.id for u in base_qs.only('id', 'school')
            if _get_user_school_key(u) == creator_school_key or u.id in creator_classroom_stu_ids
        ]
        pool_qs = base_qs.filter(id__in=matching_ids)

    assigned_raw = (exam.assigned_classes or '').strip()
    if assigned_raw and not _is_open_all_classes(assigned_raw):
        assigned_list = [c.strip() for c in assigned_raw.split(',') if c.strip()]
        q_assign = Q()
        for c in assigned_list:
            q_assign |= Q(class_name__iexact=c) | Q(enrolled_classrooms__name__iexact=c)
        if assigned_cr_ids:
            q_assign |= Q(enrolled_classrooms__id__in=assigned_cr_ids)
        pool_qs = pool_qs.filter(q_assign).distinct()

    return pool_qs.distinct()
