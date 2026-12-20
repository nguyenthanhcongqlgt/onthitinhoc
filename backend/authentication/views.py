from rest_framework import generics, status, permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView
from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from .serializers import (
    UserSerializer,
    RegisterSerializer,
    CustomTokenObtainPairSerializer,
    TeacherApprovalSerializer
)

User = get_user_model()

class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

class CheckUsernameAvailabilityView(APIView):
    """Kiểm tra trùng username/email tức thì và gợi ý username không dấu từ Họ và tên."""
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        import re
        import unicodedata

        username = (request.query_params.get('username') or '').strip()
        email = (request.query_params.get('email') or '').strip()
        full_name = (request.query_params.get('full_name') or '').strip()

        username_available = True
        if username:
            username_available = not User.objects.filter(username__iexact=username).exists()

        email_available = True
        if email:
            email_available = not User.objects.filter(email__iexact=email).exists()

        suggested_username = ''
        if full_name:
            norm = unicodedata.normalize('NFD', full_name)
            norm = ''.join(ch for ch in norm if unicodedata.category(ch) != 'Mn')
            norm = norm.replace('đ', 'd').replace('Đ', 'D').lower()
            parts = [re.sub(r'[^a-z0-9]', '', p) for p in norm.split()]
            parts = [p for p in parts if p]
            if parts:
                if len(parts) == 1:
                    base = parts[0]
                else:
                    initials = ''.join(p[0] for p in parts[:-1])
                    base = f"{parts[-1]}_{initials}"
                candidate = base
                idx = 1
                while User.objects.filter(username__iexact=candidate).exists() and idx < 200:
                    candidate = f"{base}{idx}"
                    idx += 1
                suggested_username = candidate

        return Response({
            "username_available": username_available,
            "email_available": email_available,
            "suggested_username": suggested_username,
            "suggestions": [suggested_username] if suggested_username else [],
        })


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]

    def create(self, request, *args, **kwargs):
        from .models import ClassRoom
        from rest_framework_simplejwt.tokens import RefreshToken

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        joined_class_name = None
        class_code = (request.data.get('class_code') or '').strip().upper()
        if user.role == User.Role.STUDENT and class_code:
            classroom = ClassRoom.objects.filter(code__iexact=class_code).first()
            if classroom:
                classroom.students.add(user)
                joined_class_name = classroom.name
                if not (user.class_name or '').strip():
                    user.class_name = classroom.name
                    user.save(update_fields=['class_name'])

        user_data = UserSerializer(user).data

        msg = "Đăng ký thành công!"
        resp_payload = {
            "message": msg,
            "user": user_data,
            "joined_class_name": joined_class_name,
        }
        if user.role == User.Role.TEACHER:
            resp_payload["message"] = "Đăng ký tài khoản Giáo viên thành công. Vui lòng chờ Super Admin duyệt trước khi đăng nhập."
        else:
            if joined_class_name:
                resp_payload["message"] = f"Đăng ký thành công và đã tham gia lớp '{joined_class_name}'!"
            refresh = RefreshToken.for_user(user)
            resp_payload["access"] = str(refresh.access_token)
            resp_payload["refresh"] = str(refresh)

        return Response(resp_payload, status=status.HTTP_201_CREATED)

class UserProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user

class TeacherApprovalListView(generics.ListAPIView):
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if not (user.is_superuser or user.role == User.Role.ADMIN):
            return User.objects.none()
        return User.objects.filter(role=User.Role.TEACHER)

class TeacherApproveView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, user_id):
        if not (request.user.is_superuser or request.user.role == User.Role.ADMIN):
            return Response({"detail": "Chỉ có Super Admin mới có quyền duyệt giáo viên."}, status=status.HTTP_403_FORBIDDEN)
        
        try:
            target_user = User.objects.get(id=user_id, role=User.Role.TEACHER)
        except User.DoesNotExist:
            return Response({"detail": "Không tìm thấy tài khoản giáo viên này."}, status=status.HTTP_404_NOT_FOUND)

        new_status = request.data.get('status')
        if new_status not in [User.Status.ACTIVE, User.Status.REJECTED]:
            return Response({"detail": "Trạng thái không hợp lệ. Chọn ACTIVE hoặc REJECTED."}, status=status.HTTP_400_BAD_REQUEST)

        target_user.status = new_status
        target_user.save()
        return Response({
            "message": f"Đã cập nhật trạng thái giáo viên {target_user.full_name or target_user.username} thành {target_user.get_status_display()}.",
            "user": UserSerializer(target_user).data
        })


class UserManagementListView(generics.ListCreateAPIView):
    """
    Super Admin API to list, search, filter and create users.
    """
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if not (user.is_superuser or user.role == User.Role.ADMIN):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Bạn không có quyền truy cập danh sách người dùng.")

        qs = User.objects.defer('password', 'two_factor_secret').order_by('-created_at')
        role = self.request.query_params.get('role')
        status_param = self.request.query_params.get('status')
        class_name = self.request.query_params.get('class_name')
        search = self.request.query_params.get('search')

        if role:
            qs = qs.filter(role=role)
        if status_param:
            qs = qs.filter(status=status_param)
        if class_name:
            qs = qs.filter(class_name__icontains=class_name)
        if search:
            from django.db.models import Q
            qs = qs.filter(
                Q(username__icontains=search) |
                Q(full_name__icontains=search) |
                Q(student_id__icontains=search) |
                Q(email__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        if not (self.request.user.is_superuser or self.request.user.role == User.Role.ADMIN):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Chỉ có Super Admin mới có quyền tạo người dùng trực tiếp.")
        user = serializer.save()
        raw_password = self.request.data.get('password')
        if raw_password:
            user.set_password(raw_password)
            user.save()


class UserBulkImportView(APIView):
    """
    API nhập tài khoản hàng loạt:
    - Super Admin: nhập mọi vai trò, mọi trường.
    - Giáo viên ACTIVE: chỉ nhập HỌC SINH thuộc đúng trường của mình, tự động sinh SBD
      theo tiền tố (sbd_prefix) và ghi danh vào lớp học (classroom_id) nếu có.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        import re
        import secrets
        from .models import ClassRoom
        from exams.access_policy import normalize_school_key

        caller = request.user
        is_admin = bool(caller.is_superuser or caller.role == User.Role.ADMIN)
        is_active_teacher = bool(caller.role == User.Role.TEACHER and caller.status == User.Status.ACTIVE)

        if not (is_admin or is_active_teacher):
            return Response(
                {"detail": "Chỉ có Quản trị viên hoặc Giáo viên đang hoạt động mới có quyền nhập danh sách học sinh."},
                status=status.HTTP_403_FORBIDDEN
            )

        users_data = request.data.get('users', [])
        if not isinstance(users_data, list) or len(users_data) == 0:
            return Response({"detail": "Danh sách người dùng trống hoặc không hợp lệ."}, status=status.HTTP_400_BAD_REQUEST)

        classroom_id = request.data.get('classroom_id')
        target_classroom = None
        if classroom_id:
            target_classroom = ClassRoom.objects.filter(id=classroom_id).first()
            if not target_classroom:
                return Response({"detail": "Không tìm thấy lớp học được chọn."}, status=status.HTTP_404_NOT_FOUND)
            if not is_admin and target_classroom.teacher_id != caller.id:
                return Response({"detail": "Bạn chỉ có thể nhập học sinh vào lớp do chính mình phụ trách."}, status=status.HTTP_403_FORBIDDEN)

        raw_prefix = (request.data.get('sbd_prefix') or '').strip().upper()
        sbd_prefix = re.sub(r'[^A-Z0-9_-]', '', raw_prefix)

        default_school = (
            (caller.school or 'THPT Quất Lâm').strip()
            if not is_admin
            else (request.data.get('default_school') or caller.school or 'THPT Quất Lâm').strip()
        )
        default_province = (
            (caller.province or '').strip()
            if not is_admin
            else (request.data.get('default_province') or caller.province or '').strip()
        )

        # Prepare SBD collision avoidance set for target school
        existing_sbds = set()
        if sbd_prefix:
            prefix_dash = f"{sbd_prefix}-"
            norm_def_school = normalize_school_key(default_school)
            for stu in User.objects.filter(student_id__istartswith=prefix_dash).only('student_id', 'school'):
                if normalize_school_key(stu.school) == norm_def_school or not is_admin:
                    existing_sbds.add((stu.student_id or '').strip().upper())

        seq_counter = 1

        def _next_auto_sbd() -> str:
            nonlocal seq_counter
            while True:
                candidate = f"{sbd_prefix}-{seq_counter:03d}"
                seq_counter += 1
                if candidate.upper() not in existing_sbds:
                    existing_sbds.add(candidate.upper())
                    return candidate

        created_count = 0
        updated_count = 0
        errors = []
        imported_accounts = []

        caller_school_key = normalize_school_key(caller.school or 'THPT Quất Lâm')

        for idx, item in enumerate(users_data):
            username_raw = item.get('username')
            username = str(username_raw).strip() if username_raw is not None else ''
            if not username:
                errors.append(f"Dòng {idx + 1}: Thiếu username.")
                continue

            full_name = str(item.get('full_name', '') or '').strip()
            if is_admin:
                role = str(item.get('role', User.Role.STUDENT)).upper()
                if role not in [User.Role.ADMIN, User.Role.TEACHER, User.Role.STUDENT]:
                    role = User.Role.STUDENT
                school = str(item.get('school') or default_school).strip()
                province = str(item.get('province') or default_province).strip()
            else:
                # Teacher is strictly restricted to STUDENT role in their own school
                role = User.Role.STUDENT
                school = default_school
                province = default_province

            status_val = User.Status.ACTIVE
            provided_password = item.get('password')
            raw_password = str(provided_password).strip() if provided_password is not None and str(provided_password).strip() != '' else None
            class_name = str(item.get('class_name', '') or '').strip()
            if not class_name and target_classroom:
                class_name = target_classroom.name

            student_id = str(item.get('student_id', '') or '').strip()
            if not student_id and sbd_prefix and role == User.Role.STUDENT:
                student_id = _next_auto_sbd()

            email = str(item.get('email') or f"{username}@local.edu.vn").strip()
            phone_number = str(item.get('phone_number', '') or '').strip()

            user_obj = User.objects.filter(username=username).first()
            if user_obj:
                if not is_admin:
                    if user_obj.role != User.Role.STUDENT or normalize_school_key(user_obj.school) != caller_school_key:
                        errors.append(f"Dòng {idx + 1}: Tài khoản '{username}' đã tồn tại ở trường/vai trò khác, không thể ghi đè.")
                        continue
                user_obj.full_name = full_name or user_obj.full_name
                if is_admin:
                    user_obj.role = role
                    user_obj.school = school or user_obj.school
                    user_obj.province = province or user_obj.province
                user_obj.class_name = class_name or user_obj.class_name
                if student_id:
                    user_obj.student_id = student_id
                user_obj.email = email or user_obj.email
                user_obj.phone_number = phone_number or user_obj.phone_number
                user_obj.status = status_val
                if raw_password:
                    user_obj.set_password(raw_password)
                    pwd_display = raw_password
                else:
                    pwd_display = '(Giữ nguyên mật khẩu cũ)'
                user_obj.save()
                updated_count += 1
            else:
                if not raw_password:
                    raw_password = secrets.token_urlsafe(6)
                pwd_display = raw_password
                user_obj = User.objects.create_user(
                    username=username,
                    email=email,
                    password=raw_password,
                    full_name=full_name,
                    role=role,
                    status=status_val,
                    class_name=class_name,
                    student_id=student_id,
                    school=school,
                    province=province,
                    phone_number=phone_number
                )
                created_count += 1

            if target_classroom and user_obj.role == User.Role.STUDENT:
                target_classroom.students.add(user_obj)

            imported_accounts.append({
                "username": user_obj.username,
                "full_name": user_obj.full_name or user_obj.username,
                "school": user_obj.school,
                "province": user_obj.province,
                "class_name": user_obj.class_name,
                "student_id": user_obj.student_id,
                "password_display": pwd_display,
            })

        return Response({
            "message": f"Nhập dữ liệu thành công! Đã tạo mới {created_count} tài khoản, cập nhật {updated_count} tài khoản." + (
                f" (Bỏ qua {len(errors)} dòng lỗi)" if errors else ""
            ),
            "created_count": created_count,
            "updated_count": updated_count,
            "errors": errors,
            "imported_accounts": imported_accounts,
            "classroom_name": target_classroom.name if target_classroom else None,
        })


class UserStatusToggleView(APIView):
    """
    Super Admin API to activate/deactivate/reject any user account.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, user_id):
        if not (request.user.is_superuser or request.user.role == User.Role.ADMIN):
            return Response({"detail": "Chỉ có Super Admin mới có quyền thay đổi trạng thái tài khoản."}, status=status.HTTP_403_FORBIDDEN)

        try:
            target_user = User.objects.get(id=user_id)
        except User.DoesNotExist:
            return Response({"detail": "Không tìm thấy người dùng này."}, status=status.HTTP_404_NOT_FOUND)

        # Chặn Admin tự khóa chính mình
        if target_user.id == request.user.id:
            return Response({"detail": "Bạn không thể thay đổi trạng thái tài khoản của chính mình."}, status=status.HTTP_400_BAD_REQUEST)

        new_status = request.data.get('status')
        if new_status not in [User.Status.ACTIVE, User.Status.REJECTED, User.Status.PENDING]:
            return Response({"detail": "Trạng thái không hợp lệ."}, status=status.HTTP_400_BAD_REQUEST)

        target_user.status = new_status
        target_user.save()
        return Response({
            "message": f"Đã cập nhật tài khoản {target_user.username} thành '{target_user.get_status_display()}'.",
            "user": UserSerializer(target_user).data
        })


class UserPasswordResetView(APIView):
    """
    Super Admin API to reset password for a user.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, user_id):
        if not (request.user.is_superuser or request.user.role == User.Role.ADMIN):
            return Response({"detail": "Chỉ có Super Admin mới có quyền đặt lại mật khẩu người dùng."}, status=status.HTTP_403_FORBIDDEN)

        try:
            target_user = User.objects.get(id=user_id)
        except User.DoesNotExist:
            return Response({"detail": "Không tìm thấy người dùng này."}, status=status.HTTP_404_NOT_FOUND)

        new_password = (request.data.get('new_password') or '').strip()  # M1: xử lý null
        if not new_password or len(new_password) < 6:
            return Response({"detail": "Mật khẩu mới phải có tối thiểu 6 ký tự."}, status=status.HTTP_400_BAD_REQUEST)

        target_user.set_password(new_password)
        target_user.save()
        return Response({
            "message": f"Đã đặt lại mật khẩu cho tài khoản {target_user.username} thành công!"
        })


class UserDetailUpdateView(generics.RetrieveUpdateAPIView):  # M2: bỏ Destroy để chặn xóa tài khoản
    """
    API for Super Admin and Teacher to view and update student/user info:
    - class_name (sửa lớp học)
    - full_name (sửa họ và tên)
    - student_id (sửa mã định danh/SBD)
    - phone_number, email
    """
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]
    queryset = User.objects.all()

    def get_object(self):
        user = self.request.user
        target_user = get_object_or_404(User, id=self.kwargs.get('pk'))

        # Permission check:
        # Admin can update anyone
        # Teacher can update Students
        # Student can update own profile only
        if user.is_superuser or user.role == User.Role.ADMIN:
            return target_user
        if user.role == User.Role.TEACHER and target_user.role == User.Role.STUDENT:
            return target_user
        if user.id == target_user.id:
            return target_user

        from rest_framework.exceptions import PermissionDenied
        raise PermissionDenied("Bạn không có quyền chỉnh sửa thông tin tài khoản này.")

    def perform_update(self, serializer):
        user = self.request.user
        target = serializer.instance  # Tránh gọi get_object() lần 2

        # Only admin can change roles or status
        if not (user.is_superuser or user.role == User.Role.ADMIN):
            serializer.save(role=target.role, status=target.status)
        else:
            serializer.save()


class SystemStatsView(APIView):
    """
    Super Admin & Teacher System Overview KPI Stats.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not (request.user.is_superuser or request.user.role in [User.Role.ADMIN, User.Role.TEACHER]):
            return Response({"detail": "Chỉ có Giáo viên hoặc Super Admin mới có quyền xem thống kê hệ thống."}, status=status.HTTP_403_FORBIDDEN)

        from exams.models import Exam, Question
        from assessment.models import ExamSession
        from django.db.models import Avg, Count

        total_students = User.objects.filter(role=User.Role.STUDENT).count()
        total_teachers = User.objects.filter(role=User.Role.TEACHER, status=User.Status.ACTIVE).count()
        pending_teachers = User.objects.filter(role=User.Role.TEACHER, status=User.Status.PENDING).count()
        total_exams = Exam.objects.count()
        active_exams = Exam.objects.filter(is_active=True, is_assigned=True).count()
        total_questions = Question.objects.count()

        sessions_qs = ExamSession.objects.filter(status__in=[ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION])
        total_sessions = sessions_qs.count()
        avg_score = sessions_qs.aggregate(Avg('total_score'))['total_score__avg'] or 0.0

        # Classes distribution
        classes = User.objects.filter(role=User.Role.STUDENT).exclude(class_name='').values('class_name').annotate(count=Count('id')).order_by('-count')[:8]

        return Response({
            "total_students": total_students,
            "total_teachers": total_teachers,
            "pending_teachers": pending_teachers,
            "total_exams": total_exams,
            "active_exams": active_exams,
            "total_questions": total_questions,
            "total_completed_sessions": total_sessions,
            "average_score": round(float(avg_score), 2),
            "classes_distribution": list(classes)
        })


class ChangePasswordView(APIView):
    """
    API cho phép người dùng tự đổi mật khẩu.
    POST /auth/change-password/
    Body: { "current_password": "...", "new_password": "..." }
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        current_password = (request.data.get('current_password') or '').strip()  # M1: xử lý null
        new_password = (request.data.get('new_password') or '').strip()  # M1: xử lý null

        if not current_password or not new_password:
            return Response(
                {"detail": "Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not user.check_password(current_password):
            return Response(
                {"detail": "Mật khẩu hiện tại không đúng."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if len(new_password) < 6:
            return Response(
                {"detail": "Mật khẩu mới phải có ít nhất 6 ký tự."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if current_password == new_password:
            return Response(
                {"detail": "Mật khẩu mới phải khác mật khẩu hiện tại."},
                status=status.HTTP_400_BAD_REQUEST
            )

        user.set_password(new_password)
        user.save()

        return Response({"detail": "Đổi mật khẩu thành công! Vui lòng đăng nhập lại."})


# ==========================================
# 2FA (TWO-FACTOR AUTHENTICATION) APIS
# ==========================================
import io
import base64
import secrets
import pyotp
import qrcode
import jwt
from django.conf import settings
from rest_framework_simplejwt.tokens import RefreshToken
from core import crypto


class TwoFactorSetupView(APIView):
    """
    Tạo Secret Key và sinh ảnh QR Code cho Google Authenticator.
    POST /api/auth/2fa/setup/
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        secret = pyotp.random_base32()

        # Lưu tạm secret (mã hóa an toàn) vào tài khoản
        user.two_factor_secret = crypto.encrypt_value(secret)
        user.save(update_fields=['two_factor_secret'])

        # Tạo URL dạng otpauth://
        issuer = "THPT Quất Lâm"
        provisioning_uri = pyotp.totp.TOTP(secret).provisioning_uri(
            name=user.username,
            issuer_name=issuer
        )

        # Sinh mã QR code dạng ảnh PNG base64
        qr = qrcode.QRCode(version=1, box_size=8, border=2)
        qr.add_data(provisioning_uri)
        qr.make(fit=True)
        img = qr.make_image(fill_color="black", back_color="white")
        
        buffer = io.BytesIO()
        img.save(buffer, format="PNG")
        qr_b64 = base64.b64encode(buffer.getvalue()).decode('utf-8')

        return Response({
            "secret": secret,
            "qr_code": f"data:image/png;base64,{qr_b64}",
            "provisioning_uri": provisioning_uri,
        })


class TwoFactorConfirmView(APIView):
    """
    Người dùng nhập mã 6 số từ app Google Authenticator để xác nhận và kích hoạt 2FA.
    Tự động sinh 5 mã khôi phục dự phòng.
    POST /api/auth/2fa/confirm/
    Body: { "code": "123456" }
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        code = str(request.data.get('code') or '').strip()

        if not code or not user.two_factor_secret:
            return Response(
                {"detail": "Vui lòng nhập mã xác thực từ ứng dụng."},
                status=status.HTTP_400_BAD_REQUEST
            )

        secret = crypto.decrypt_value(user.two_factor_secret)
        totp = pyotp.TOTP(secret)

        if not totp.verify(code, valid_window=1):
            return Response(
                {"detail": "Mã xác thực không hợp lệ. Vui lòng kiểm tra lại đồng hồ điện thoại và nhập lại."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Sinh 5 mã khôi phục dự phòng ngẫu nhiên
        backup_codes = [f"{secrets.token_hex(2).upper()}-{secrets.token_hex(2).upper()}" for _ in range(5)]

        user.is_two_factor_enabled = True
        user.two_factor_backup_codes = backup_codes
        user.save(update_fields=['is_two_factor_enabled', 'two_factor_backup_codes'])

        return Response({
            "success": True,
            "detail": "Kích hoạt Bảo mật 2 lớp thành công!",
            "backup_codes": backup_codes,
            "user": UserSerializer(user).data
        })


class TwoFactorDisableView(APIView):
    """
    Tắt Bảo mật 2 lớp (yêu cầu nhập đúng mật khẩu hiện tại để xác nhận).
    POST /api/auth/2fa/disable/
    Body: { "password": "..." }
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        password = str(request.data.get('password') or '').strip()

        if not password:
            return Response(
                {"detail": "Vui lòng nhập mật khẩu hiện tại để xác nhận tắt 2FA."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not user.check_password(password):
            return Response(
                {"detail": "Mật khẩu không chính xác."},
                status=status.HTTP_400_BAD_REQUEST
            )

        user.is_two_factor_enabled = False
        user.two_factor_secret = ''
        user.two_factor_backup_codes = []
        user.save(update_fields=['is_two_factor_enabled', 'two_factor_secret', 'two_factor_backup_codes'])

        return Response({
            "success": True,
            "detail": "Đã tắt Bảo mật 2 lớp thành công.",
            "user": UserSerializer(user).data
        })


class TwoFactorVerifyLoginView(APIView):
    """
    Xác thực mã 6 số (hoặc mã dự phòng) trong quá trình Đăng nhập.
    POST /api/auth/2fa/verify/
    Body: { "temp_token": "...", "code": "..." }
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        temp_token = request.data.get('temp_token')
        code = str(request.data.get('code') or '').strip().upper()

        if not temp_token or not code:
            return Response(
                {"detail": "Vui lòng nhập đầy đủ mã xác thực."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            payload = jwt.decode(temp_token, settings.SECRET_KEY, algorithms=['HS256'])
            if payload.get('purpose') != '2fa_verification':
                raise ValueError("Invalid token purpose")
            user_id = payload.get('user_id')
            user = User.objects.get(id=user_id, is_active=True)
        except (jwt.ExpiredSignatureError, jwt.InvalidTokenError, User.DoesNotExist, Exception):
            return Response(
                {"detail": "Phiên đăng nhập tạm thời đã hết hạn. Vui lòng đăng nhập lại từ đầu."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        # 1. Thử xác thực với mã TOTP 6 số
        secret = crypto.decrypt_value(user.two_factor_secret)
        is_valid = False

        if secret:
            try:
                totp = pyotp.TOTP(secret)
                is_valid = totp.verify(code, valid_window=1)
            except Exception:
                is_valid = False

        # 2. Nếu không đúng TOTP, kiểm tra xem có khớp mã khôi phục dự phòng không
        used_backup = False
        if not is_valid and user.two_factor_backup_codes:
            clean_code = code.replace(" ", "")
            if clean_code in user.two_factor_backup_codes:
                is_valid = True
                used_backup = True
                # Đã dùng mã dự phòng thì xóa mã đó đi
                user.two_factor_backup_codes.remove(clean_code)
                user.save(update_fields=['two_factor_backup_codes'])

        if not is_valid:
            return Response(
                {"detail": "Mã xác thực hoặc mã dự phòng không đúng. Vui lòng kiểm tra lại."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Cấp token JWT chính thức
        refresh = RefreshToken.for_user(user)
        return Response({
            "access": str(refresh.access_token),
            "refresh": str(refresh),
            "user": UserSerializer(user).data,
            "used_backup_code": used_backup,
            "remaining_backup_codes": len(user.two_factor_backup_codes)
        })
