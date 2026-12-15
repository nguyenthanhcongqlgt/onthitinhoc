from django.db import models
from django.contrib.auth.models import AbstractUser

class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = 'ADMIN', 'Super Admin (Thầy Công)'
        TEACHER = 'TEACHER', 'Giáo viên bộ môn'
        STUDENT = 'STUDENT', 'Học sinh / Đội tuyển HSG'

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Chờ phê duyệt'
        ACTIVE = 'ACTIVE', 'Đang hoạt động'
        REJECTED = 'REJECTED', 'Đã từ chối'

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.STUDENT)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    full_name = models.CharField(max_length=150, verbose_name='Họ và tên', blank=True)
    phone_number = models.CharField(max_length=20, verbose_name='Số điện thoại', blank=True)
    province = models.CharField(max_length=100, verbose_name='Tỉnh / Thành phố', blank=True, default='')
    school = models.CharField(max_length=150, verbose_name='Trường', default='THPT Quất Lâm')
    class_name = models.CharField(max_length=100, verbose_name='Lớp / Đội tuyển', blank=True)
    student_id = models.CharField(max_length=50, verbose_name='Mã học sinh / Số báo danh', blank=True)

    # Bảo mật 2 lớp (2FA - TOTP Google Authenticator)
    is_two_factor_enabled = models.BooleanField(default=False, verbose_name='Bật bảo mật 2 lớp (2FA)')
    two_factor_secret = models.CharField(max_length=255, blank=True, default='', verbose_name='Mã bí mật 2FA')
    two_factor_backup_codes = models.JSONField(default=list, blank=True, verbose_name='Mã khôi phục 2FA')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        # Teacher registration defaults to PENDING if newly created
        if self.role == self.Role.TEACHER and not self.pk and not self.is_superuser:
            self.status = self.Status.PENDING
        if not self.full_name and (self.first_name or self.last_name):
            self.full_name = f"{self.last_name} {self.first_name}".strip()
        super().save(*args, **kwargs)

    @property
    def is_admin(self):
        return self.role == self.Role.ADMIN or self.is_superuser

    @property
    def is_teacher(self):
        return self.role == self.Role.TEACHER

    @property
    def is_student(self):
        return self.role == self.Role.STUDENT

    def __str__(self):
        return f"{self.full_name or self.username} ({self.get_role_display()} - {self.get_status_display()})"


class ClassRoom(models.Model):
    class Grade(models.TextChoices):
        GRADE_10 = '10', 'Khối 10'
        GRADE_11 = '11', 'Khối 11'
        GRADE_12 = '12', 'Khối 12'
        HSG = 'HSG', 'Đội tuyển HSG'
        OTHER = 'OTHER', 'Khác'

    name = models.CharField(max_length=150, verbose_name='Tên lớp học')
    code = models.CharField(max_length=20, unique=True, blank=True, verbose_name='Mã tham gia lớp')
    grade = models.CharField(
        max_length=20,
        choices=Grade.choices,
        default=Grade.GRADE_12,
        verbose_name='Khối lớp'
    )
    school_year = models.CharField(max_length=50, default='2025-2026', blank=True, verbose_name='Năm học')
    description = models.TextField(blank=True, verbose_name='Mô tả / Ghi chú')
    teacher = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='managed_classes',
        verbose_name='Giáo viên phụ trách'
    )
    students = models.ManyToManyField(
        User,
        blank=True,
        related_name='enrolled_classrooms',
        verbose_name='Danh sách học sinh'
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='Ngày tạo')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='Cập nhật lần cuối')

    class Meta:
        verbose_name = 'Lớp học'
        verbose_name_plural = 'Danh sách lớp học'
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.code:
            import secrets
            # Sinh mã lớp ngẫu nhiên 6 ký tự viết hoa (vd: QL8F2A)
            for _ in range(10):
                new_code = f"QL{secrets.token_hex(2).upper()}"
                if not ClassRoom.objects.filter(code=new_code).exists():
                    self.code = new_code
                    break
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.get_grade_display()}) - GV: {self.teacher.full_name or self.teacher.username}"


class Province(models.Model):
    """Danh mục 34 Tỉnh / Thành phố trực thuộc Trung ương sau sáp nhập (Nghị quyết 202/2025/QH15)."""
    code = models.CharField(max_length=10, unique=True, db_index=True, verbose_name='Mã tỉnh/TP')
    name = models.CharField(max_length=120, verbose_name='Tên chính thức (mới)')
    short_name = models.CharField(max_length=80, verbose_name='Tên ngắn gọn')
    province_type = models.CharField(max_length=30, default='Tỉnh', verbose_name='Loại (Tỉnh / Thành phố)')
    merged_from = models.JSONField(default=list, blank=True, verbose_name='Các tỉnh/TP cũ hợp nhất')
    search_text = models.CharField(max_length=300, blank=True, db_index=True, verbose_name='Từ khóa tìm kiếm không dấu')
    order_index = models.IntegerField(default=0, verbose_name='Thứ tự sắp xếp')

    class Meta:
        verbose_name = 'Tỉnh / Thành phố'
        verbose_name_plural = 'Danh mục 34 Tỉnh / Thành phố'
        ordering = ['order_index', 'code']

    def __str__(self):
        return f"{self.code} - {self.name}"


class School(models.Model):
    """Danh mục trường THPT / Chuyên / GDTX theo tỉnh mới nhất (cập nhật 2025-2026)."""
    class SchoolType(models.TextChoices):
        CHUYEN = 'CHUYEN', 'THPT Chuyên / Năng khiếu'
        THPT = 'THPT', 'Trường THPT'
        GDTX = 'GDTX', 'TT GDTX / GDNN-GDTX'

    province = models.ForeignKey(
        Province,
        on_delete=models.CASCADE,
        related_name='schools',
        verbose_name='Tỉnh / Thành phố mới'
    )
    code = models.CharField(max_length=40, unique=True, db_index=True, verbose_name='Mã định danh duy nhất')
    moet_code = models.CharField(max_length=20, blank=True, verbose_name='Mã trường Bộ GD&ĐT')
    name = models.CharField(max_length=200, db_index=True, verbose_name='Tên trường mới nhất')
    old_name = models.CharField(max_length=200, blank=True, default='', verbose_name='Tên cũ trước đổi tên/sáp nhập')
    school_type = models.CharField(
        max_length=20,
        choices=SchoolType.choices,
        default=SchoolType.THPT,
        db_index=True,
        verbose_name='Loại trường'
    )
    old_province = models.CharField(max_length=100, blank=True, default='', verbose_name='Tỉnh cũ trước sáp nhập')
    district = models.CharField(max_length=120, blank=True, default='', verbose_name='Khu vực / Quận huyện cũ')
    address = models.CharField(max_length=300, blank=True, default='', verbose_name='Địa chỉ')
    search_text = models.CharField(max_length=500, blank=True, db_index=True, verbose_name='Từ khóa tìm kiếm không dấu')
    is_active = models.BooleanField(default=True, verbose_name='Đang hoạt động')
    is_custom = models.BooleanField(default=False, verbose_name='Trường bổ sung thủ công')

    class Meta:
        verbose_name = 'Trường THPT'
        verbose_name_plural = 'Danh mục Trường THPT'
        ordering = ['province__code', 'school_type', 'name']
        indexes = [
            models.Index(fields=['province', 'is_active', 'school_type']),
        ]

    def __str__(self):
        return f"{self.name} ({self.province.short_name})"

