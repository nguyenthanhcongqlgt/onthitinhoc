from django.db.models import Case, Count, IntegerField, Q, Value, When
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .location_service import ensure_provinces_schools_seeded, strip_vn_accents
from .models import Province, School


class ProvinceListView(APIView):
    """
    API trả về danh sách 34 Tỉnh / Thành phố mới nhất (Nghị quyết 202/2025/QH15).
    Hỗ trợ tìm kiếm tiếng Việt không dấu theo tên mới, mã tỉnh hoặc tên tỉnh cũ trước sáp nhập
    (vd: ?search=nam+dinh -> Tỉnh Ninh Bình).
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        ensure_provinces_schools_seeded()

        search = (request.query_params.get('search') or '').strip()
        qs = Province.objects.annotate(
            schools_count=Count('schools', filter=Q(schools__is_active=True))
        ).order_by('order_index', 'code')

        if search:
            tokens = [t for t in strip_vn_accents(search).split(' ') if t]
            for tok in tokens:
                qs = qs.filter(search_text__icontains=tok)

        results = [
            {
                'code': p.code,
                'name': p.name,
                'short_name': p.short_name,
                'province_type': p.province_type,
                'merged_from': p.merged_from or [],
                'schools_count': p.schools_count,
            }
            for p in qs
        ]
        return Response({
            'count': len(results),
            'results': results,
        }, status=status.HTTP_200_OK)


class SchoolListView(APIView):
    """
    API trả về danh sách Trường THPT / Chuyên / GDTX mới nhất theo Tỉnh/Thành phố.
    Query params:
    - province: mã tỉnh mới (vd: 37) hoặc tên tỉnh mới/cũ (vd: Ninh Bình, Nam Định)
    - search: từ khóa tìm kiếm tiếng Việt không dấu (khớp tên mới, tên cũ, huyện, mã trường)
    - school_type: ALL (mặc định) | THPT_ONLY | CHUYEN | THPT | GDTX
    - limit: số bản ghi tối đa (mặc định 250, tối đa 600)
    """
    permission_classes = [permissions.AllowAny]

    def _resolve_province(self, raw_province: str):
        if not raw_province:
            return None
        val = raw_province.strip()
        # 1. Exact code match (e.g. "37", "01")
        code_try = val.zfill(2) if val.isdigit() else val
        prov = Province.objects.filter(code__iexact=code_try).first()
        if prov:
            return prov
        # 2. Exact name / short_name match
        prov = Province.objects.filter(Q(name__iexact=val) | Q(short_name__iexact=val)).first()
        if prov:
            return prov
        # 3. Accent-insensitive match including merged_from (e.g. "nam dinh" -> Ninh Binh)
        norm = strip_vn_accents(val)
        if norm:
            prov = Province.objects.filter(search_text__icontains=norm).first()
            if prov:
                return prov
        return None

    def get(self, request):
        ensure_provinces_schools_seeded()

        province_param = (request.query_params.get('province') or '').strip()
        search = (request.query_params.get('search') or '').strip()
        school_type = (request.query_params.get('school_type') or 'ALL').strip().upper()
        try:
            limit = int(request.query_params.get('limit', 250))
        except (TypeError, ValueError):
            limit = 250
        limit = max(1, min(limit, 600))

        qs = School.objects.filter(is_active=True).select_related('province')

        resolved_province = None
        if province_param:
            resolved_province = self._resolve_province(province_param)
            if not resolved_province:
                return Response({
                    'province': None,
                    'count': 0,
                    'total': 0,
                    'results': [],
                }, status=status.HTTP_200_OK)
            qs = qs.filter(province=resolved_province)

        if school_type == 'THPT_ONLY':
            qs = qs.filter(school_type__in=[School.SchoolType.CHUYEN, School.SchoolType.THPT])
        elif school_type in [School.SchoolType.CHUYEN, School.SchoolType.THPT, School.SchoolType.GDTX]:
            qs = qs.filter(school_type=school_type)

        if search:
            tokens = [t for t in strip_vn_accents(search).split(' ') if t]
            for tok in tokens:
                qs = qs.filter(search_text__icontains=tok)

        # Ưu tiên xếp THPT Chuyên lên đầu -> THPT -> GDTX, sau đó theo tên A-Z
        qs = qs.annotate(
            type_order=Case(
                When(school_type=School.SchoolType.CHUYEN, then=Value(0)),
                When(school_type=School.SchoolType.THPT, then=Value(1)),
                default=Value(2),
                output_field=IntegerField(),
            )
        ).order_by('type_order', 'name')

        total = qs.count()
        items = list(qs[:limit])

        results = [
            {
                'id': s.id,
                'code': s.code,
                'moet_code': s.moet_code,
                'name': s.name,
                'old_name': s.old_name,
                'school_type': s.school_type,
                'school_type_display': s.get_school_type_display(),
                'old_province': s.old_province,
                'district': s.district,
                'address': s.address,
                'province_code': s.province.code,
                'province_name': s.province.name,
            }
            for s in items
        ]

        province_payload = None
        if resolved_province:
            province_payload = {
                'code': resolved_province.code,
                'name': resolved_province.name,
                'short_name': resolved_province.short_name,
                'province_type': resolved_province.province_type,
                'merged_from': resolved_province.merged_from or [],
            }

        return Response({
            'province': province_payload,
            'count': len(results),
            'total': total,
            'results': results,
        }, status=status.HTTP_200_OK)
