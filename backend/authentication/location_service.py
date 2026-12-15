import json
import os
import re
import unicodedata
from django.db import transaction

DATA_FILE_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    'data',
    'vietnam_provinces_schools_2025.json',
)


def strip_vn_accents(text: str) -> str:
    """Chuẩn hóa chuỗi tiếng Việt không dấu, viết thường để tìm kiếm Combobox siêu nhanh."""
    if not text:
        return ''
    s = unicodedata.normalize('NFD', str(text))
    s = ''.join(ch for ch in s if unicodedata.category(ch) != 'Mn')
    s = s.replace('đ', 'd').replace('Đ', 'D')
    return re.sub(r'\s+', ' ', s).strip().lower()


def _build_province_search_text(p: dict) -> str:
    parts = [
        p.get('code', ''),
        p.get('name', ''),
        p.get('short_name', ''),
        ' '.join(p.get('merged_from') or []),
    ]
    return strip_vn_accents(' '.join(parts))[:300]


def _build_school_search_text(s: dict) -> str:
    parts = [
        s.get('name', ''),
        s.get('old_name', ''),
        s.get('moet_code', ''),
        s.get('old_province', ''),
        s.get('district', ''),
        s.get('address', ''),
    ]
    return strip_vn_accents(' '.join(parts))[:500]


def ensure_provinces_schools_seeded(force_sync: bool = False) -> dict:
    """
    Nạp danh mục 34 Tỉnh/TP mới & danh sách Trường THPT mới nhất vào DB.
    - Nếu force_sync=False: tự động bỏ qua nếu DB đã có đủ dữ liệu (>= 34 tỉnh và > 0 trường).
    - Nếu force_sync=True: đồng bộ lại toàn bộ bản ghi chuẩn (giữ nguyên các trường is_custom=True).
    """
    from .models import Province, School

    if not force_sync and Province.objects.count() >= 34 and School.objects.exists():
        return {
            'skipped': True,
            'provinces_count': Province.objects.count(),
            'schools_count': School.objects.count(),
        }

    if not os.path.exists(DATA_FILE_PATH):
        return {'skipped': True, 'error': 'Không tìm thấy file dữ liệu danh mục tỉnh/trường.'}

    with open(DATA_FILE_PATH, 'r', encoding='utf-8') as f:
        payload = json.load(f)

    provinces_raw = payload.get('provinces', [])
    schools_raw = payload.get('schools', [])

    with transaction.atomic():
        # 1. Upsert Provinces
        existing_provinces = {p.code: p for p in Province.objects.all()}
        provs_to_create = []
        provs_to_update = []
        for idx, p in enumerate(provinces_raw, start=1):
            code = str(p['code']).strip()
            search_txt = _build_province_search_text(p)
            if code in existing_provinces:
                obj = existing_provinces[code]
                obj.name = p['name']
                obj.short_name = p['short_name']
                obj.province_type = p.get('province_type', 'Tỉnh')
                obj.merged_from = p.get('merged_from', [])
                obj.search_text = search_txt
                obj.order_index = idx
                provs_to_update.append(obj)
            else:
                provs_to_create.append(Province(
                    code=code,
                    name=p['name'],
                    short_name=p['short_name'],
                    province_type=p.get('province_type', 'Tỉnh'),
                    merged_from=p.get('merged_from', []),
                    search_text=search_txt,
                    order_index=idx,
                ))

        if provs_to_create:
            Province.objects.bulk_create(provs_to_create, ignore_conflicts=True)
        if provs_to_update:
            Province.objects.bulk_update(
                provs_to_update,
                ['name', 'short_name', 'province_type', 'merged_from', 'search_text', 'order_index']
            )

        prov_by_code = {p.code: p for p in Province.objects.all()}

        # 2. Upsert Schools
        existing_schools = {s.code: s for s in School.objects.filter(is_custom=False)}
        schools_to_create = []
        schools_to_update = []

        for s in schools_raw:
            p_obj = prov_by_code.get(str(s['province_code']).strip())
            if not p_obj:
                continue
            scode = str(s['code']).strip()
            search_txt = _build_school_search_text(s)
            if scode in existing_schools:
                obj = existing_schools[scode]
                obj.province = p_obj
                obj.moet_code = s.get('moet_code', '')
                obj.name = s['name']
                obj.old_name = s.get('old_name', '')
                obj.school_type = s.get('school_type', School.SchoolType.THPT)
                obj.old_province = s.get('old_province', '')
                obj.district = s.get('district', '')
                obj.address = s.get('address', '')
                obj.search_text = search_txt
                obj.is_active = True
                schools_to_update.append(obj)
            else:
                schools_to_create.append(School(
                    province=p_obj,
                    code=scode,
                    moet_code=s.get('moet_code', ''),
                    name=s['name'],
                    old_name=s.get('old_name', ''),
                    school_type=s.get('school_type', School.SchoolType.THPT),
                    old_province=s.get('old_province', ''),
                    district=s.get('district', ''),
                    address=s.get('address', ''),
                    search_text=search_txt,
                    is_active=True,
                    is_custom=False,
                ))

        if schools_to_create:
            School.objects.bulk_create(schools_to_create, batch_size=500, ignore_conflicts=True)
        if schools_to_update:
            School.objects.bulk_update(
                schools_to_update,
                [
                    'province', 'moet_code', 'name', 'old_name', 'school_type',
                    'old_province', 'district', 'address', 'search_text', 'is_active',
                ],
                batch_size=500,
            )

    return {
        'skipped': False,
        'version': payload.get('version', ''),
        'provinces_count': Province.objects.count(),
        'schools_count': School.objects.count(),
    }
