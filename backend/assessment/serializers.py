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
                from exams.access_policy import are_results_released_for_student
                score_ok, explain_ok, _ = are_results_released_for_student(instance.session.exam, instance.session.student)
                if not score_ok:
                    data['score_awarded'] = None
                    data['is_correct'] = None
                    data['correct_subitems_count'] = None
                    for item in data.get('part1_options') or []:
                        item['is_correct'] = None
                    for item in data.get('part2_details') or []:
                        item['correct_answer'] = None
                        item['is_correct'] = None
                if not explain_ok:
                    data['question_explanation'] = None
                    for item in data.get('part1_options') or []:
                        item['explanation'] = None
                    for item in data.get('part2_details') or []:
                        item['explanation'] = None
        return data

class ExamSessionSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    student_class = serializers.CharField(source='student.class_name', read_only=True)
    student_school = serializers.CharField(source='student.school', read_only=True)
    exam_title = serializers.CharField(source='exam.title', read_only=True)
    exam_total_points = serializers.DecimalField(source='exam.total_points', max_digits=6, decimal_places=2, read_only=True)
    exam_part1_total_points = serializers.DecimalField(source='exam.part1_total_points', max_digits=6, decimal_places=2, read_only=True)
    exam_part2_total_points = serializers.DecimalField(source='exam.part2_total_points', max_digits=6, decimal_places=2, read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    submission_type = serializers.SerializerMethodField()
    submission_type_display = serializers.SerializerMethodField()
    duration_spent_seconds = serializers.SerializerMethodField()
    show_score_after_test = serializers.SerializerMethodField()
    show_explanation_after_test = serializers.SerializerMethodField()
    result_release_at = serializers.SerializerMethodField()
    exam_branch_mode = serializers.CharField(source='exam.branch_mode', read_only=True)

    def _get_release_tuple(self, obj):
        cache_key = '_cached_release_tuple'
        if not hasattr(obj, cache_key):
            from exams.access_policy import are_results_released_for_student
            setattr(obj, cache_key, are_results_released_for_student(obj.exam, obj.student))
        return getattr(obj, cache_key)

    def get_show_score_after_test(self, obj):
        return self._get_release_tuple(obj)[0]

    def get_show_explanation_after_test(self, obj):
        return self._get_release_tuple(obj)[1]

    def get_result_release_at(self, obj):
        rel = self._get_release_tuple(obj)[2]
        return rel.isoformat() if rel else None

    def get_submission_type(self, obj):
        code, _ = obj.get_resolved_submission_type()
        return code

    def get_submission_type_display(self, obj):
        _, label = obj.get_resolved_submission_type()
        return label

    def get_duration_spent_seconds(self, obj):
        return obj.get_duration_spent_seconds()

    class Meta:
        model = ExamSession
        fields = [
            'id', 'student', 'student_name', 'student_class', 'student_school', 'exam', 'exam_title',
            'exam_branch_mode',
            'exam_total_points', 'exam_part1_total_points', 'exam_part2_total_points',
            'selected_branch', 'status', 'status_display',
            'submission_type', 'submission_type_display',
            'start_time', 'submit_time', 'extra_time_minutes', 'duration_spent_seconds',
            'total_score', 'part1_score', 'part2_score',
            'part1_correct_count', 'part2_correct_subitems_count',
            'violation_count', 'is_locked', 'lock_reason', 'competency_scores',
            'show_score_after_test', 'show_explanation_after_test', 'result_release_at'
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
                score_ok = self._get_release_tuple(instance)[0]
                if not score_ok:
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
    section_summary = serializers.SerializerMethodField()

    class Meta(ExamSessionSerializer.Meta):
        fields = ExamSessionSerializer.Meta.fields + ['branch_breakdown', 'section_summary', 'answers', 'violations']

    def _can_view_scores(self, instance) -> bool:
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            user = request.user
            is_staff = user.role in ['ADMIN', 'TEACHER'] or user.is_superuser
            if not is_staff and user == instance.student:
                return bool(self._get_release_tuple(instance)[0])
        return True

    def _get_cached_breakdown(self, instance):
        cache_key = '_cached_section_breakdown'
        if not hasattr(instance, cache_key):
            from .matrix_engine import ScoringMatrixEngine
            setattr(instance, cache_key, ScoringMatrixEngine.compute_session_breakdown(instance))
        return getattr(instance, cache_key)

    def get_section_summary(self, instance):
        if not self._can_view_scores(instance):
            return None
        breakdown = self._get_cached_breakdown(instance)
        return {k: v for k, v in breakdown.items() if k != 'legacy_branch_breakdown'}

    def get_branch_breakdown(self, instance):
        if instance.selected_branch != 'BOTH' and instance.exam.branch_mode != 'BOTH':
            return None
        if not self._can_view_scores(instance):
            return None
        return self._get_cached_breakdown(instance).get('legacy_branch_breakdown')

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if not self._can_view_scores(instance):
            data['branch_breakdown'] = None
            data['section_summary'] = None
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

