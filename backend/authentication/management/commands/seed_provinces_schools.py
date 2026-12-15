from django.core.management.base import BaseCommand
from authentication.location_service import ensure_provinces_schools_seeded


class Command(BaseCommand):
    help = 'Nạp danh mục 34 Tỉnh/Thành phố mới (NQ 202/2025/QH15) và danh sách trường THPT mới nhất vào CSDL.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--force',
            action='store_true',
            help='Cập nhật đồng bộ lại toàn bộ danh mục ngay cả khi CSDL đã có dữ liệu.',
        )

    def handle(self, *args, **options):
        res = ensure_provinces_schools_seeded(force_sync=options['force'])
        self.stdout.write(
            self.style.SUCCESS(
                f"Hoàn tất đồng bộ danh mục Tỉnh/Trường: {res.get('provinces_count', 0)} tỉnh/TP, "
                f"{res.get('schools_count', 0)} trường (skipped={res.get('skipped', False)})."
            )
        )
