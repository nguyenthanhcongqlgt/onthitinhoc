from rest_framework import serializers
from .models import ExamSession, StudentAnswer, ViolationLog
from exams.serializers import ExamSerializer, QuestionSerializer, QuestionOptionSerializer

class ViolationLogSerializer(serializers.ModelSerializer):
    violation_type_display = serializers.CharField(source='get_violation_type_display', read_only=True)

    class Meta:
        model = ViolationLog
        fields = ['id', 'session', 'violation_type', 'violation_type_display', 'violation_number', 'timestamp', 'details']
        read_only_fields = ['id', 'timestamp']

class StudentAnswerSerializer(serializers.ModelSerializer):
    question_content = serializers.CharField(source='question.content', read_only=True)
    question_code_snippet = serializers.CharField(source='question.code_snippet', read_only=True)
    question_code_language = serializers.CharField(source='question.code_language', read_only=True)
    question_part = serializers.CharField(source='question.part_type', read_only=True)
    question_branch = serializers.CharField(source='question.branch', read_only=True)
    question_point = serializers.DecimalField(source='question.point', max_digits=5, decimal_places=2, read_only=True)
    question_explanation = serializers.CharField(source='question.explanation', read_only=True)
    selected_option_label = serializers.CharField(source='selected_option.label', read_only=True)
    part1_options = serializers.SerializerMethodField()
    part2_details = serializers.SerializerMethodField()

    class Meta:
        model = StudentAnswer
        fields = [
            'id', 'question', 'question_content', 'question_code_snippet', 'question_code_language',
            'question_part', 'question_branch', 'question_point', 'question_explanation',
            'selected_option', 'selected_option_label', 'part1_options',
            'part2_answers', 'part2_details',
            'is_correct', 'correct_subitems_count', 'score_awarded'
        ]

    def get_part1_options(self, instance):
        if instance.question.part_type != 'PART_I':
            return []
        return [
            {
                'id': opt.id,
                'label': opt.label,
                'content': opt.content,
                'code_snippet': opt.code_snippet,
                'is_correct': opt.is_correct,
                'explanation': opt.explanation,
            }
            for opt in instance.question.options.all().order_by('order_index')
        ]

    def get_part2_details(self, instance):
        if instance.question.part_type != 'PART_II':
            return []
        user_sub_answers = instance.part2_answers or {}
        details = []
        for opt in instance.question.options.all().order_by('order_index'):
            opt_id_key = str(opt.id)
            label_key = opt.label.lower()
            if opt_id_key in user_sub_answers and user_sub_answers[opt_id_key] is not None:
                student_choice = bool(user_sub_answers[opt_id_key])
            elif label_key in user_sub_answers and user_sub_answers[label_key] is not None:
                student_choice = bool(user_sub_answers[label_key])
            else:
                student_choice = None

            is_sub_correct = (student_choice == opt.is_correct) if student_choice is not None else None
            details.append({
                'id': opt.id,
                'label': opt.label,
                'content': opt.content,
                'code_snippet': opt.code_snippet,
                'student_choice': student_choice,
                'correct_answer': opt.is_correct,
                'is_correct': is_sub_correct,
                'explanation': opt.explanation,
            })
        return details

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            user = request.user
            is_staff = user.role in ['ADMIN', 'TEACHER'] or user.is_superuser
            if not is_staff and user == instance.session.student:
                exam = instance.session.exam
                if not exam.show_score_after_test:
                    data['score_awarded'] = None
                    data['is_correct'] = None
                    data['correct_subitems_count'] = None
                    for item in data.get('part1_options') or []:
                        item['is_correct'] = None
                    for item in data.get('part2_details') or []:
                        item['correct_answer'] = None
                        item['is_correct'] = None
                if not exam.show_explanation_after_test:
                    data['question_explanation'] = None
                    for item in data.get('part1_options') or []:
                        item['explanation'] = None
                    for item in data.get('part2_details') or []:
                        item['explanation'] = None
        return data

class ExamSessionSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    student_class = serializers.CharField(source='student.class_name', read_only=True)
    exam_title = serializers.CharField(source='exam.title', read_only=True)
    exam_total_points = serializers.DecimalField(source='exam.total_points', max_digits=6, decimal_places=2, read_only=True)
    exam_part1_total_points = serializers.DecimalField(source='exam.part1_total_points', max_digits=6, decimal_places=2, read_only=True)
    exam_part2_total_points = serializers.DecimalField(source='exam.part2_total_points', max_digits=6, decimal_places=2, read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    show_score_after_test = serializers.BooleanField(source='exam.show_score_after_test', read_only=True)
    show_explanation_after_test = serializers.BooleanField(source='exam.show_explanation_after_test', read_only=True)
    exam_branch_mode = serializers.CharField(source='exam.branch_mode', read_only=True)

    class Meta:
        model = ExamSession
        fields = [
            'id', 'student', 'student_name', 'student_class', 'exam', 'exam_title',
            'exam_branch_mode',
            'exam_total_points', 'exam_part1_total_points', 'exam_part2_total_points',
            'selected_branch', 'status', 'status_display',
            'start_time', 'submit_time', 'total_score', 'part1_score', 'part2_score',
            'part1_correct_count', 'part2_correct_subitems_count',
            'violation_count', 'is_locked', 'lock_reason', 'competency_scores',
            'show_score_after_test', 'show_explanation_after_test'
        ]
        read_only_fields = [
            'id', 'student', 'start_time', 'submit_time', 'total_score',
            'part1_score', 'part2_score', 'part1_correct_count',
            'part2_correct_subitems_count', 'violation_count', 'is_locked',
            'lock_reason', 'competency_scores'
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            user = request.user
            is_staff = user.role in ['ADMIN', 'TEACHER'] or user.is_superuser
            if not is_staff and user == instance.student:
                if not instance.exam.show_score_after_test:
                    data['total_score'] = None
                    data['part1_score'] = None
                    data['part2_score'] = None
                    data['part1_correct_count'] = None
                    data['part2_correct_subitems_count'] = None
                    data['competency_scores'] = {}
        return data

class ExamSessionDetailSerializer(ExamSessionSerializer):
    answers = serializers.SerializerMethodField()
    violations = ViolationLogSerializer(many=True, read_only=True)
    branch_breakdown = serializers.SerializerMethodField()

    class Meta(ExamSessionSerializer.Meta):
        fields = ExamSessionSerializer.Meta.fields + ['branch_breakdown', 'answers', 'violations']

    def get_branch_breakdown(self, instance):
        if instance.selected_branch != 'BOTH' and instance.exam.branch_mode != 'BOTH':
            return None
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            user = request.user
            is_staff = user.role in ['ADMIN', 'TEACHER'] or user.is_superuser
            if not is_staff and user == instance.student and not instance.exam.show_score_after_test:
                return None

        from decimal import Decimal
        p1_score = Decimal('0.00')
        common_score = Decimal('0.00')
        cs_score = Decimal('0.00')
        ict_score = Decimal('0.00')
        common_sub = 0
        cs_sub = 0
        ict_sub = 0

        for ans in instance.answers.all():
            q = ans.question
            pts = ans.score_awarded or Decimal('0.00')
            if q.part_type == 'PART_I':
                p1_score += pts
            elif q.part_type == 'PART_II':
                sub = ans.correct_subitems_count or 0
                if q.branch == 'CS':
                    cs_score += pts
                    cs_sub += sub
                elif q.branch == 'ICT':
                    ict_score += pts
                    ict_sub += sub
                else:
                    common_score += pts
                    common_sub += sub

        cs_p2 = common_score + cs_score
        ict_p2 = common_score + ict_score
        cs_total = p1_score + cs_p2
        ict_total = p1_score + ict_p2

        return {
            'part1_score': float(p1_score),
            'common_score': float(common_score),
            'cs_only_score': float(cs_score),
            'ict_only_score': float(ict_score),
            'cs': {
                'part2_score': float(cs_p2),
                'total_score': float(cs_total),
                'correct_subitems': common_sub + cs_sub,
            },
            'ict': {
                'part2_score': float(ict_p2),
                'total_score': float(ict_total),
                'correct_subitems': common_sub + ict_sub,
            },
            'best_branch': 'CS' if cs_total >= ict_total else 'ICT',
        }

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            user = request.user
            is_staff = user.role in ['ADMIN', 'TEACHER'] or user.is_superuser
            if not is_staff and user == instance.student:
                if not instance.exam.show_score_after_test:
                    data['branch_breakdown'] = None
        return data

    def get_answers(self, obj):
        existing_answers = list(obj.answers.all())
        if obj.status in [ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]:
            existing_q_ids = {ans.question_id for ans in existing_answers}
            branch = obj.selected_branch
            exam_questions = obj.exam.questions.prefetch_related('options').all()
            missing_answers = []
            for q in exam_questions:
                if q.id in existing_q_ids:
                    continue
                if q.part_type == 'PART_II':
                    if branch in ('CS', 'ICT') and obj.exam.branch_mode != 'BOTH':
                        if q.branch not in ('COMMON', branch):
                            continue
                    # Nếu branch == 'BOTH', exam.branch_mode == 'BOTH', hoặc branch == 'NONE' (chưa chọn nhánh):
                    # hiển thị đầy đủ các câu Phần II của đề để tránh bị ẩn mất Phần II khi xem lại bài.
                missing_answers.append(
                    StudentAnswer(
                        id=-q.id,
                        session=obj,
                        question=q,
                        selected_option=None,
                        selected_option_label='',
                        question_order_index=q.order_index,
                        part2_answers={},
                        is_correct=False,
                        correct_subitems_count=0,
                        score_awarded=0,
                    )
                )
            if missing_answers:
                existing_answers.extend(missing_answers)
                existing_answers.sort(
                    key=lambda a: (
                        0 if a.question.part_type == 'PART_I' else 1,
                        a.question_order_index,
                        a.id if a.id and a.id > 0 else a.question_id,
                    )
                )

        serializer = StudentAnswerSerializer(existing_answers, many=True, context=self.context)
        return serializer.data

