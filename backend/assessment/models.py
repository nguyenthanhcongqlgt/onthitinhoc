from django.db import models
from django.conf import settings
from exams.models import Exam, Question, QuestionOption

class ExamSession(models.Model):
    class Status(models.TextChoices):
        IN_PROGRESS = 'IN_PROGRESS', 'Đang làm bài'
        SUBMITTED = 'SUBMITTED', 'Đã nộp bài'
        LOCKED_VIOLATION = 'LOCKED_VIOLATION', 'Bị khóa do gian lận (Quá số lần chuyển tab)'
        CANCELLED = 'CANCELLED', 'Đã hủy'

    class BranchSelected(models.TextChoices):
        NONE = 'NONE', 'Chưa chọn'
        CS = 'CS', 'Khoa học Máy tính (CS)'
        ICT = 'ICT', 'Tin học Ứng dụng (ICT)'
        BOTH = 'BOTH', 'Cả CS và ICT'

    class SubmissionType(models.TextChoices):
        MANUAL = 'MANUAL', 'Tự bấm nộp'
        AUTO_TIMEOUT = 'AUTO_TIMEOUT', 'Hết giờ tự nộp'
        FORCE_TEACHER = 'FORCE_TEACHER', 'GV thu bài'
        AUTO_VIOLATION = 'AUTO_VIOLATION', 'Khóa do vi phạm'

    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='exam_sessions',
        verbose_name='Học sinh'
    )
    exam = models.ForeignKey(
        Exam,
        on_delete=models.CASCADE,
        related_name='sessions',
        verbose_name='Đề thi'
    )
    selected_branch = models.CharField(
        max_length=10,
        choices=BranchSelected.choices,
        default=BranchSelected.NONE,
        verbose_name='Nhánh Phần II đã chọn (Hard-lock)'
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.IN_PROGRESS,
        verbose_name='Trạng thái phiên thi'
    )
    start_time = models.DateTimeField(auto_now_add=True, verbose_name='Thời gian bắt đầu')
    last_activity_at = models.DateTimeField(null=True, blank=True, verbose_name='Hoạt động gần nhất')
    submit_time = models.DateTimeField(null=True, blank=True, verbose_name='Thời gian nộp bài')
    submission_type = models.CharField(
        max_length=20,
        choices=SubmissionType.choices,
        blank=True,
        default='',
        verbose_name='Hình thức nộp bài'
    )
    
    total_score = models.DecimalField(max_digits=5, decimal_places=2, default=0.00, verbose_name='Tổng điểm')
    part1_score = models.DecimalField(max_digits=5, decimal_places=2, default=0.00, verbose_name='Điểm Phần I')
    part2_score = models.DecimalField(max_digits=5, decimal_places=2, default=0.00, verbose_name='Điểm Phần II')
    
    part1_correct_count = models.IntegerField(default=0, verbose_name='Số câu đúng Phần I')
    part2_correct_subitems_count = models.IntegerField(default=0, verbose_name='Tổng số ý đúng Phần II')
    
    violation_count = models.IntegerField(default=0, verbose_name='Số lần cảnh báo vi phạm')
    is_locked = models.BooleanField(default=False, verbose_name='Đã bị khóa')
    lock_reason = models.CharField(max_length=255, blank=True, verbose_name='Lý do khóa bài')
    extra_time_minutes = models.IntegerField(default=0, verbose_name='Thời gian gia hạn thêm (phút)')
    draft_answers = models.JSONField(
        default=dict,
        blank=True,
        verbose_name='Dữ liệu câu trả lời lưu nháp định kỳ'
    )
    
    competency_scores = models.JSONField(
        default=dict,
        blank=True,
        verbose_name='Phân tích Năng lực (% Điểm theo danh mục)'
    )

    class Meta:
        verbose_name = 'Phiên làm bài thi'
        verbose_name_plural = 'Danh sách Phiên thi'
        ordering = ['-start_time']
        indexes = [
            models.Index(fields=['student', 'exam', 'status']),
            models.Index(fields=['exam', 'status']),
            models.Index(fields=['status', 'last_activity_at']),
        ]

    def get_resolved_submission_type(self):
        """Trả về cặp (code, label tiếng Việt) cho hình thức nộp bài (có fallback cho dữ liệu cũ)."""
        if self.submission_type:
            return self.submission_type, self.get_submission_type_display()
        if self.status == self.Status.IN_PROGRESS:
            return '', ''
        if self.status == self.Status.LOCKED_VIOLATION:
            reason_l = (self.lock_reason or '').lower()
            if 'quá thời gian' in reason_l or 'quá hạn' in reason_l or 'hết giờ' in reason_l:
                return self.SubmissionType.AUTO_TIMEOUT, 'Hết giờ tự nộp'
            return self.SubmissionType.AUTO_VIOLATION, 'Khóa do vi phạm'
        if self.status == self.Status.SUBMITTED:
            return self.SubmissionType.MANUAL, 'Đã nộp bài'
        return '', ''

    def get_duration_spent_seconds(self, now=None):
        """Tính số giây thực tế thí sinh đã làm bài (trả về None nếu bài đã nộp nhưng thiếu submit_time)."""
        from django.utils import timezone
        if not self.start_time:
            return None
        if self.status in [self.Status.SUBMITTED, self.Status.LOCKED_VIOLATION]:
            if not self.submit_time:
                return None
            return max(0, int((self.submit_time - self.start_time).total_seconds()))
        end_ts = now or timezone.now()
        return max(0, int((end_ts - self.start_time).total_seconds()))

    @staticmethod
    def format_duration_vn(seconds):
        if seconds is None:
            return '-'
        total = max(0, int(seconds))
        hours = total // 3600
        mins = (total % 3600) // 60
        secs = total % 60
        if hours > 0:
            return f"{hours}g {mins:02d}p {secs:02d}s"
        if mins > 0:
            return f"{mins}p {secs:02d}s"
        return f"{secs}s"

    def __str__(self):
        return f"{self.student.full_name or self.student.username} - {self.exam.title} ({self.total_score}đ - {self.get_status_display()})"


class StudentAnswer(models.Model):
    session = models.ForeignKey(ExamSession, on_delete=models.CASCADE, related_name='answers')
    question = models.ForeignKey(Question, on_delete=models.CASCADE)
    
    # For Part I (Single choice)
    selected_option = models.ForeignKey(
        QuestionOption,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='selected_by_answers'
    )
    selected_option_label = models.CharField(max_length=10, blank=True, verbose_name='Chữ cái đáp án chọn (A, B, C, D)')
    question_order_index = models.IntegerField(default=1, verbose_name='Thứ tự câu hỏi')
    
    # For Part II (True/False per subitem)
    # Format: {"<option_id>": true/false, ...} or {"a": true, "b": false, ...}
    part2_answers = models.JSONField(default=dict, blank=True)
    
    is_correct = models.BooleanField(default=False, verbose_name='Đúng hoàn toàn (Part I)')
    correct_subitems_count = models.IntegerField(default=0, verbose_name='Số ý đúng (Part II)')
    score_awarded = models.DecimalField(max_digits=4, decimal_places=2, default=0.00, verbose_name='Điểm đạt được')

    class Meta:
        verbose_name = 'Câu trả lời của thí sinh'
        verbose_name_plural = 'Chi tiết Câu trả lời'
        unique_together = ('session', 'question')
        ordering = ['question__part_type', 'question_order_index', 'id']
        indexes = [
            models.Index(fields=['session', 'question']),
        ]

    def __str__(self):
        return f"Session {self.session.id} - Q{self.question.id} ({self.score_awarded}đ)"


class ViolationLog(models.Model):
    class ViolationType(models.TextChoices):
        TAB_SWITCH = 'TAB_SWITCH', 'Chuyển Tab / Cửa sổ khác'
        FULLSCREEN_EXIT = 'FULLSCREEN_EXIT', 'Thoát chế độ Toàn màn hình'
        WINDOW_BLUR = 'WINDOW_BLUR', 'Mất tiêu điểm chuột (Window Blur)'
        DEVTOOLS_KEY = 'DEVTOOLS_KEY', 'Cố gắng nhấn phím mở DevTools (F12/Ctrl+Shift+I)'
        COPY_PASTE = 'COPY_PASTE', 'Cố gắng Sao chép / Dán dữ liệu'

    session = models.ForeignKey(ExamSession, on_delete=models.CASCADE, related_name='violations')
    violation_type = models.CharField(max_length=30, choices=ViolationType.choices, default=ViolationType.TAB_SWITCH)
    violation_number = models.IntegerField(default=1, verbose_name='Lần vi phạm thứ')
    timestamp = models.DateTimeField(auto_now_add=True)
    details = models.TextField(blank=True, verbose_name='Thông tin chi tiết (URL, user-agent...)')

    class Meta:
        verbose_name = 'Nhật ký Vi phạm'
        verbose_name_plural = 'Nhật ký Vi phạm thi cử'
        ordering = ['-timestamp']
        indexes = [
            models.Index(fields=['session', 'timestamp']),
        ]

    def __str__(self):
        return f"Session {self.session.id} - {self.get_violation_type_display()} (Lần {self.violation_number})"

class ExamBroadcast(models.Model):
    sitting = models.ForeignKey(
        'exams.ExamSitting',
        on_delete=models.CASCADE,
        related_name='broadcasts',
        verbose_name='Ca thi'
    )
    message = models.TextField(verbose_name='Nội dung thông báo')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='Thời gian tạo')

    class Meta:
        verbose_name = 'Thông báo phiên thi'
        verbose_name_plural = 'Thông báo phiên thi'
        ordering = ['-created_at']

    def __str__(self):
        return f"Broadcast for Session {self.sitting_id}"


class ProctorActionLog(models.Model):
    """Nhật ký tác động coi thi (mở khóa, cộng giờ, thu bài, công bố/đóng băng điểm)."""
    session = models.ForeignKey(
        ExamSession,
        on_delete=models.CASCADE,
        related_name='proctor_logs',
        verbose_name='Phiên thi'
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='proctor_actions',
        verbose_name='Người thực hiện'
    )
    action_type = models.CharField(max_length=30, verbose_name='Loại thao tác')
    details = models.CharField(max_length=255, blank=True, verbose_name='Chi tiết / Lý do')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='Thời gian')

    class Meta:
        verbose_name = 'Nhật ký coi thi'
        verbose_name_plural = 'Nhật ký coi thi'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.action_type} - Session {self.session_id} by {self.actor_id}"

