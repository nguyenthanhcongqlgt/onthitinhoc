from django.core.management.base import BaseCommand
from django.db.models import Q
from exams.models import Question, BankQuestion
from exams.code_sanitizer import sanitize_question_code_fields


class Command(BaseCommand):
    help = 'Tự động dọn và phục hồi các câu hỏi có thẻ ``` bị lồng, nhân đôi hoặc khối code rỗng.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Chỉ kiểm tra và báo cáo số câu hỏi cần sửa, không ghi vào database.',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        fixed_questions = 0
        fixed_bank = 0

        qs = Question.objects.filter(
            Q(code_snippet__contains='```') | Q(content__contains='```')
        )
        for q in qs:
            new_content, new_code, new_lang = sanitize_question_code_fields(
                q.content, q.code_snippet, q.code_language
            )
            if (new_content != (q.content or '') or
                    new_code != (q.code_snippet or '') or
                    new_lang != (q.code_language or 'python')):
                fixed_questions += 1
                self.stdout.write(
                    f"[Question #{q.id} | Exam #{q.exam_id} | Câu {q.order_index}] "
                    f"len(code): {len(q.code_snippet or '')} -> {len(new_code)}"
                )
                if not dry_run:
                    q.content = new_content
                    q.code_snippet = new_code
                    q.code_language = new_lang
                    q.save(update_fields=['content', 'code_snippet', 'code_language'])

        bqs = BankQuestion.objects.filter(
            Q(code_snippet__contains='```') | Q(content__contains='```')
        )
        for bq in bqs:
            new_content, new_code, new_lang = sanitize_question_code_fields(
                bq.content, bq.code_snippet, bq.code_language
            )
            if (new_content != (bq.content or '') or
                    new_code != (bq.code_snippet or '') or
                    new_lang != (bq.code_language or 'python')):
                fixed_bank += 1
                self.stdout.write(
                    f"[BankQuestion #{bq.id}] len(code): {len(bq.code_snippet or '')} -> {len(new_code)}"
                )
                if not dry_run:
                    bq.content = new_content
                    bq.code_snippet = new_code
                    bq.code_language = new_lang
                    bq.save(update_fields=['content', 'code_snippet', 'code_language'])

        mode_label = 'DRY-RUN (chưa ghi DB)' if dry_run else 'ĐÃ CẬP NHẬT DB'
        self.stdout.write(self.style.SUCCESS(
            f"[{mode_label}] Hoàn tất: {fixed_questions} Question, {fixed_bank} BankQuestion."
        ))

