from decimal import Decimal
from typing import Dict, Any, List, Optional
from exams.models import Exam, Question, QuestionOption
from .models import ExamSession, StudentAnswer

class ScoringMatrixEngine:
    @classmethod
    def calculate_part2_question_score(
        cls,
        correct_subitems_count: int,
        matrix_rules: dict,
        question_point: Optional[Decimal] = None,
        matrix_preset: str = 'HSG_QUAT_LAM'
    ) -> Decimal:
        """
        Calculates Part II score based on number of correct sub-items (k) and individual question point.
        If question_point is provided (> 0), scales score proportionally based on preset or matrix rules.
        """
        if correct_subitems_count <= 0:
            return Decimal('0.00')

        if question_point is not None and question_point > 0:
            if correct_subitems_count >= 4:
                return question_point

            # Proportions for 1, 2, 3 correct sub-items
            if matrix_preset in ['HSG_NINHBINH', 'HSG_QUAT_LAM']:
                # 1 ý: 0.3đ, 2 ý: 0.6đ, 3 ý: 1.0đ, 4 ý: 1.6đ (Tối đa 1.6đ)
                # Tỷ lệ: 0.3 / 1.6 = 0.1875, 0.6 / 1.6 = 0.375, 1.0 / 1.6 = 0.625
                ratios = {
                    1: Decimal('0.30') / Decimal('1.60'),
                    2: Decimal('0.60') / Decimal('1.60'),
                    3: Decimal('1.00') / Decimal('1.60')
                }
            elif matrix_preset == 'BGD_2025':
                # 1 ý: 0.10đ, 2 ý: 0.25đ, 3 ý: 0.50đ, 4 ý: 1.00đ (Tối đa 1.0đ)
                # 0.1 / 1.0 = 0.10, 0.25 / 1.0 = 0.25, 0.5 / 1.0 = 0.50
                ratios = {
                    1: Decimal('0.10'),
                    2: Decimal('0.25'),
                    3: Decimal('0.50')
                }
            elif matrix_preset == 'LINEAR_EQUAL':
                ratios = {
                    1: Decimal('0.25'),
                    2: Decimal('0.50'),
                    3: Decimal('0.75')
                }
            else:
                # Custom matrix proportion relative to 4 correct items
                v4 = Decimal(str(matrix_rules.get("4", 1.6))) if matrix_rules else Decimal('1.6')
                vk = Decimal(str(matrix_rules.get(str(correct_subitems_count), 0.0))) if matrix_rules else Decimal('0.0')
                ratio = vk / v4 if v4 > 0 else Decimal('0.0')
                return Decimal(str(round(float(question_point * ratio), 2)))

            ratio = ratios.get(correct_subitems_count, Decimal('0.00'))
            return Decimal(str(round(float(question_point * ratio), 2)))

        # Fallback to direct matrix lookup if no question_point given
        k_str = str(correct_subitems_count)
        if matrix_rules and k_str in matrix_rules:
            return Decimal(str(matrix_rules[k_str]))
        
        fallback_matrix = {
            1: Decimal('0.30'),
            2: Decimal('0.60'),
            3: Decimal('1.00'),
            4: Decimal('1.60')
        }
        return fallback_matrix.get(correct_subitems_count, Decimal('0.00'))

    @staticmethod
    def _resolve_part2_totals(selected_branch: str, part2_by_branch: Dict[str, Dict[str, Any]]) -> Dict[str, Any]:
        """
        Compute effective Part II score and subitem count without double-counting CS + ICT.
        Unattempted branches (attempted == 0) never win as best_branch when another branch was attempted,
        and if neither CS nor ICT was attempted, best_branch is 'NONE'.
        """
        common = part2_by_branch.get('COMMON', {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0})
        cs = part2_by_branch.get('CS', {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0})
        ict = part2_by_branch.get('ICT', {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0})

        cs_attempted = int(cs.get('attempted', 0) or 0)
        ict_attempted = int(ict.get('attempted', 0) or 0)

        cs_score = common['score'] + cs['score']
        cs_sub = common['subitems'] + cs['subitems']
        ict_score = common['score'] + ict['score']
        ict_sub = common['subitems'] + ict['subitems']

        if selected_branch == 'BOTH':
            if cs_attempted == 0 and ict_attempted == 0:
                return {
                    'part2_score': common['score'],
                    'part2_subitems': common['subitems'],
                    'best_branch': 'NONE',
                    'cs_part2_score': common['score'],
                    'ict_part2_score': common['score'],
                }
            if cs_attempted > 0 and ict_attempted == 0:
                best_branch = 'CS'
            elif ict_attempted > 0 and cs_attempted == 0:
                best_branch = 'ICT'
            else:
                best_branch = 'CS' if cs_score >= ict_score else 'ICT'

            if best_branch == 'CS':
                return {
                    'part2_score': cs_score,
                    'part2_subitems': cs_sub,
                    'best_branch': 'CS',
                    'cs_part2_score': cs_score,
                    'ict_part2_score': ict_score,
                }
            return {
                'part2_score': ict_score,
                'part2_subitems': ict_sub,
                'best_branch': 'ICT',
                'cs_part2_score': cs_score,
                'ict_part2_score': ict_score,
            }
        elif selected_branch == 'CS':
            return {
                'part2_score': cs_score,
                'part2_subitems': cs_sub,
                'best_branch': 'CS' if cs_attempted > 0 else 'NONE',
                'cs_part2_score': cs_score,
                'ict_part2_score': common['score'],
            }
        elif selected_branch == 'ICT':
            return {
                'part2_score': ict_score,
                'part2_subitems': ict_sub,
                'best_branch': 'ICT' if ict_attempted > 0 else 'NONE',
                'cs_part2_score': common['score'],
                'ict_part2_score': ict_score,
            }
        return {
            'part2_score': common['score'],
            'part2_subitems': common['subitems'],
            'best_branch': 'NONE',
            'cs_part2_score': common['score'],
            'ict_part2_score': common['score'],
        }

    @staticmethod
    def _has_part2_attempt(user_sub_answers: Any) -> bool:
        if not isinstance(user_sub_answers, dict):
            return False
        return any(val is not None for val in user_sub_answers.values())

    @staticmethod
    def _new_competency_buckets() -> Dict[str, Dict[str, Dict[str, Decimal]]]:
        return {
            bucket: {
                cat.value: {'earned': Decimal('0.00'), 'max': Decimal('0.00')}
                for cat in Question.CompetencyCategory
            }
            for bucket in ('BASE', 'CS', 'ICT')
        }

    @staticmethod
    def _finalize_competency_scores(
        buckets: Dict[str, Dict[str, Dict[str, Decimal]]],
        effective_branch: str,
    ) -> Dict[str, Dict[str, float]]:
        active_buckets = ['BASE']
        if effective_branch in ('CS', 'ICT'):
            active_buckets.append(effective_branch)

        competency_scores: Dict[str, Dict[str, float]] = {}
        for cat in Question.CompetencyCategory:
            cat_key = cat.value
            earned = sum(buckets[b][cat_key]['earned'] for b in active_buckets)
            max_pts = sum(buckets[b][cat_key]['max'] for b in active_buckets)
            pct = round(float((earned / max_pts) * 100), 1) if max_pts > 0 else 0.0
            competency_scores[cat_key] = {
                'earned': float(earned),
                'max': float(max_pts),
                'percentage': pct,
            }
        return competency_scores

    @classmethod
    def grade_exam_session(
        cls,
        session: ExamSession,
        part1_submissions: List[Dict[str, Any]],
        part2_submissions: List[Dict[str, Any]],
        selected_branch: str
    ) -> Dict[str, Any]:
        """
        Grades the whole exam session and updates database:
        - Locks branch choice
        - Grades Part 1 based on individual question points
        - Grades Part 2 based on question points and matrix proportions
        - Computes competency breakdown for Radar chart
        """
        exam = session.exam
        session.selected_branch = selected_branch

        part1_score = Decimal('0.00')
        part2_score = Decimal('0.00')
        part1_correct_count = 0
        part2_correct_subitems_total = 0

        # Map questions for fast lookup
        questions_map = {q.id: q for q in exam.questions.prefetch_related('options').all()}

        # Competency tracking split by BASE (Part I + Common), CS, ICT
        comp_buckets = cls._new_competency_buckets()

        # 1. GRADE PART 1 (Trắc nghiệm nhiều lựa chọn)
        default_part1_point = Decimal(str(exam.part1_point_per_question))
        part1_map = {
            p1_item.get('question_id'): p1_item
            for p1_item in (part1_submissions or [])
            if p1_item.get('question_id') is not None
        }

        part1_questions = sorted(
            [q for q in questions_map.values() if q.part_type == Question.PartType.PART_I],
            key=lambda q: (q.order_index, q.id)
        )

        for question in part1_questions:
            p1_item = part1_map.get(question.id, {})
            opt_id = p1_item.get('selected_option_id')

            q_point = Decimal(str(question.point)) if question.point and question.point > 0 else default_part1_point

            cat = question.competency_category
            if cat in comp_buckets['BASE']:
                comp_buckets['BASE'][cat]['max'] += q_point

            selected_option = None
            is_correct = False
            q_score = Decimal('0.00')

            if opt_id:
                for opt in question.options.all():
                    if str(opt.id) == str(opt_id):  # H1: tránh int != str
                        selected_option = opt
                        if opt.is_correct:
                            is_correct = True
                            q_score = q_point
                            part1_correct_count += 1
                        break

            part1_score += q_score
            if cat in comp_buckets['BASE']:
                comp_buckets['BASE'][cat]['earned'] += q_score

            StudentAnswer.objects.update_or_create(
                session=session,
                question=question,
                defaults={
                    'selected_option': selected_option,
                    'selected_option_label': selected_option.label if selected_option else '',
                    'question_order_index': question.order_index,
                    'is_correct': is_correct,
                    'score_awarded': q_score
                }
            )

        # 2. GRADE PART 2 (Đúng / Sai phân hóa CS hoặc ICT)
        matrix_rules = exam.get_effective_matrix_rules()
        part2_map = {
            p2_item.get('question_id'): p2_item
            for p2_item in (part2_submissions or [])
            if p2_item.get('question_id') is not None
        }

        part2_questions = sorted(
            [
                q for q in questions_map.values()
                if q.part_type == Question.PartType.PART_II
                and (
                    selected_branch == 'BOTH'
                    or q.branch == Question.Branch.COMMON
                    or q.branch == selected_branch
                )
            ],
            key=lambda q: (q.order_index, q.id)
        )

        part2_by_branch = {
            'COMMON': {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0},
            'CS': {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0},
            'ICT': {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0},
        }

        for question in part2_questions:
            p2_item = part2_map.get(question.id, {})
            user_sub_answers = p2_item.get('sub_answers', {}) or {}
            is_attempted = cls._has_part2_attempt(user_sub_answers)

            q_point = Decimal(str(question.point)) if question.point and question.point > 0 else Decimal('2.00')

            # Compute theoretical max for this question (max points if all 4 correct = q_point)
            max_p2_q_score = cls.calculate_part2_question_score(4, matrix_rules, q_point, exam.matrix_preset)
            branch_bucket = question.branch if question.branch in part2_by_branch else 'COMMON'
            comp_bucket_name = branch_bucket if branch_bucket in ('CS', 'ICT') else 'BASE'

            cat = question.competency_category
            if cat in comp_buckets[comp_bucket_name]:
                comp_buckets[comp_bucket_name][cat]['max'] += max_p2_q_score

            correct_subitems = 0
            for opt in question.options.all():
                opt_key_str = str(opt.id)
                if opt_key_str in user_sub_answers and user_sub_answers[opt_key_str] is not None:
                    user_val = bool(user_sub_answers[opt_key_str])
                    if user_val == opt.is_correct:
                        correct_subitems += 1
                elif opt.label.lower() in user_sub_answers and user_sub_answers[opt.label.lower()] is not None:
                    user_val = bool(user_sub_answers[opt.label.lower()])
                    if user_val == opt.is_correct:
                        correct_subitems += 1

            q_score = cls.calculate_part2_question_score(correct_subitems, matrix_rules, q_point, exam.matrix_preset)
            part2_by_branch[branch_bucket]['score'] += q_score
            part2_by_branch[branch_bucket]['subitems'] += correct_subitems
            if is_attempted:
                part2_by_branch[branch_bucket]['attempted'] += 1

            if cat in comp_buckets[comp_bucket_name]:
                comp_buckets[comp_bucket_name][cat]['earned'] += q_score

            StudentAnswer.objects.update_or_create(
                session=session,
                question=question,
                defaults={
                    'part2_answers': user_sub_answers,
                    'question_order_index': question.order_index,
                    'correct_subitems_count': correct_subitems,
                    'score_awarded': q_score
                }
            )

        resolved_p2 = cls._resolve_part2_totals(selected_branch, part2_by_branch)
        part2_score = resolved_p2['part2_score']
        part2_correct_subitems_total = resolved_p2['part2_subitems']
        total_score = part1_score + part2_score

        # 3. Calculate competency radar score percentages (only over active/winning branch)
        comp_branch = resolved_p2['best_branch'] if selected_branch == 'BOTH' else selected_branch
        competency_scores = cls._finalize_competency_scores(comp_buckets, comp_branch)

        session.part1_score = part1_score
        session.part2_score = part2_score
        session.total_score = total_score
        session.part1_correct_count = part1_correct_count
        session.part2_correct_subitems_count = part2_correct_subitems_total
        session.competency_scores = competency_scores
        session.save()

        return {
            'total_score': float(total_score),
            'part1_score': float(part1_score),
            'part2_score': float(part2_score),
            'part1_correct_count': part1_correct_count,
            'part2_correct_subitems_count': part2_correct_subitems_total,
            'matrix_preset_applied': exam.matrix_preset,
            'matrix_rules_applied': matrix_rules,
            'competency_scores': competency_scores
        }

    @classmethod
    def simulate_matrix_grading(
        cls,
        exam: Exam,
        part1_submissions: List[Dict[str, Any]],
        part2_submissions: List[Dict[str, Any]],
        selected_branch: str,
        custom_matrix: Optional[dict] = None
    ) -> Dict[str, Any]:
        """
        Simulates grading without modifying database state:
        Useful for Teachers previewing score distributions and matrix tuning.
        """
        matrix_rules = custom_matrix or exam.get_effective_matrix_rules()
        questions_map = {q.id: q for q in exam.questions.prefetch_related('options').all()}

        part1_score = Decimal('0.00')
        part2_score = Decimal('0.00')
        part1_correct_count = 0
        part2_correct_subitems_total = 0
        default_part1_point = Decimal(str(exam.part1_point_per_question))

        detailed_results = {
            'part1': [],
            'part2': []
        }

        # Part 1 Simulation
        for p1_item in part1_submissions:
            q_id = p1_item.get('question_id')
            opt_id = p1_item.get('selected_option_id')
            if q_id not in questions_map: continue
            q = questions_map[q_id]
            if q.part_type != Question.PartType.PART_I: continue

            q_point = Decimal(str(q.point)) if q.point and q.point > 0 else default_part1_point
            is_correct = False
            q_score = Decimal('0.00')
            selected_opt = None
            correct_opt = None

            for opt in q.options.all():
                if opt.is_correct:
                    correct_opt = opt
                if str(opt.id) == str(opt_id):  # H1: tránh int != str
                    selected_opt = opt
                    if opt.is_correct:
                        is_correct = True
                        q_score = q_point
                        part1_correct_count += 1

            part1_score += q_score
            detailed_results['part1'].append({
                'question_id': q.id,
                'is_correct': is_correct,
                'score_awarded': float(q_score),
                'selected_option': selected_opt.label if selected_opt else None,
                'correct_option': correct_opt.label if correct_opt else None
            })

        # Part 2 Simulation
        sim_p2_by_branch = {
            'COMMON': {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0},
            'CS': {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0},
            'ICT': {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0},
        }
        for p2_item in part2_submissions:
            q_id = p2_item.get('question_id')
            user_sub_answers = p2_item.get('sub_answers', {})
            if q_id not in questions_map: continue
            q = questions_map[q_id]
            if q.part_type != Question.PartType.PART_II: continue
            if selected_branch != 'BOTH' and q.branch != Question.Branch.COMMON and q.branch != selected_branch: continue

            q_point = Decimal(str(q.point)) if q.point and q.point > 0 else Decimal('2.00')
            sub_eval = []
            correct_subitems = 0
            for opt in q.options.all():
                user_val = user_sub_answers.get(str(opt.id))
                is_match = (user_val is not None and bool(user_val) == opt.is_correct)
                if is_match:
                    correct_subitems += 1
                sub_eval.append({
                    'option_id': opt.id,
                    'label': opt.label,
                    'user_value': user_val,
                    'correct_value': opt.is_correct,
                    'is_match': is_match,
                    'explanation': opt.explanation
                })

            q_score = cls.calculate_part2_question_score(correct_subitems, matrix_rules, q_point, exam.matrix_preset)
            branch_bucket = q.branch if q.branch in sim_p2_by_branch else 'COMMON'
            sim_p2_by_branch[branch_bucket]['score'] += q_score
            sim_p2_by_branch[branch_bucket]['subitems'] += correct_subitems
            if cls._has_part2_attempt(user_sub_answers):
                sim_p2_by_branch[branch_bucket]['attempted'] += 1
            detailed_results['part2'].append({
                'question_id': q.id,
                'correct_subitems': correct_subitems,
                'score_awarded': float(q_score),
                'sub_eval': sub_eval
            })

        resolved_sim_p2 = cls._resolve_part2_totals(selected_branch, sim_p2_by_branch)
        part2_score = resolved_sim_p2['part2_score']
        part2_correct_subitems_total = resolved_sim_p2['part2_subitems']
        total_score = part1_score + part2_score

        return {
            'total_score': float(total_score),
            'part1_score': float(part1_score),
            'part2_score': float(part2_score),
            'part1_correct_count': part1_correct_count,
            'part2_correct_subitems_count': part2_correct_subitems_total,
            'matrix_rules_applied': matrix_rules,
            'detailed_results': detailed_results
        }

    @classmethod
    def regrade_all_sessions_for_exam(cls, exam_id: int) -> Dict[str, Any]:
        """
        Re-grades and recalculates scores, competency ratings, and analytics reports
        for ALL completed student sessions when an exam's questions or answer keys are updated.
        Also repairs legacy exams where all questions defaulted to PROG_BASIC.
        """
        from exams.competency_classifier import infer_competency_category

        exam = Exam.objects.prefetch_related('questions__options').get(id=exam_id)
        all_exam_questions = list(exam.questions.all())
        if len(all_exam_questions) >= 3:
            distinct_cats = {q.competency_category or 'PROG_BASIC' for q in all_exam_questions}
            if distinct_cats == {'PROG_BASIC'}:
                for q in all_exam_questions:
                    inferred_cat = infer_competency_category(
                        content=q.content,
                        code_snippet=q.code_snippet,
                        code_language=q.code_language,
                        branch=q.branch,
                        options_texts=[o.content for o in q.options.all()],
                        explanation=q.explanation,
                    )
                    if inferred_cat != q.competency_category:
                        q.competency_category = inferred_cat
                        q.save(update_fields=['competency_category'])

        sessions = ExamSession.objects.filter(
            exam=exam,
            status__in=[ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]
        ).prefetch_related('answers__question__options', 'answers__selected_option')

        matrix_rules = exam.get_effective_matrix_rules()
        default_part1_point = Decimal(str(exam.part1_point_per_question))

        # Index fresh questions by order_index and part_type
        questions_by_order = {}
        for q in all_exam_questions:
            key = (q.part_type, q.order_index, q.branch)
            questions_by_order[key] = q
            questions_by_order[q.id] = q

        regraded_sessions_count = 0
        score_changes = []

        for session in sessions:
            old_total = session.total_score
            part1_score = Decimal('0.00')
            part1_correct_count = 0
            regrade_p2_by_branch = {
                'COMMON': {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0},
                'CS': {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0},
                'ICT': {'score': Decimal('0.00'), 'subitems': 0, 'attempted': 0},
            }

            comp_buckets = cls._new_competency_buckets()
            graded_question_ids = set()

            for ans in session.answers.all():
                q = ans.question
                if q.id in questions_by_order:
                    fresh_q = questions_by_order[q.id]
                else:
                    lookup_key = (q.part_type, ans.question_order_index or q.order_index, q.branch)
                    fresh_q = questions_by_order.get(lookup_key, q)

                cat = fresh_q.competency_category

                if fresh_q.part_type == Question.PartType.PART_I:
                    graded_question_ids.add(fresh_q.id)
                    q_point = Decimal(str(fresh_q.point)) if fresh_q.point and fresh_q.point > 0 else default_part1_point

                    if cat in comp_buckets['BASE']:
                        comp_buckets['BASE'][cat]['max'] += q_point

                    is_correct = False
                    q_score = Decimal('0.00')
                    matching_opt = None

                    chosen_label = ans.selected_option_label or (ans.selected_option.label if ans.selected_option else '')
                    chosen_opt_id = ans.selected_option_id

                    for opt in fresh_q.options.all():
                        if (chosen_opt_id and opt.id == chosen_opt_id) or (chosen_label and opt.label.upper() == chosen_label.upper()):
                            matching_opt = opt
                            if opt.is_correct:
                                is_correct = True
                                q_score = q_point
                                part1_correct_count += 1
                            break

                    part1_score += q_score
                    if cat in comp_buckets['BASE']:
                        comp_buckets['BASE'][cat]['earned'] += q_score

                    ans.question = fresh_q
                    if matching_opt:
                        ans.selected_option = matching_opt
                    ans.is_correct = is_correct
                    ans.score_awarded = q_score
                    ans.save()

                elif fresh_q.part_type == Question.PartType.PART_II:
                    if fresh_q.branch == Question.Branch.COMMON or session.selected_branch == 'BOTH' or fresh_q.branch == session.selected_branch:
                        graded_question_ids.add(fresh_q.id)
                        q_point = Decimal(str(fresh_q.point)) if fresh_q.point and fresh_q.point > 0 else Decimal('2.00')
                        max_p2_q_score = cls.calculate_part2_question_score(4, matrix_rules, q_point, exam.matrix_preset)
                        branch_bucket = fresh_q.branch if fresh_q.branch in regrade_p2_by_branch else 'COMMON'
                        comp_bucket_name = branch_bucket if branch_bucket in ('CS', 'ICT') else 'BASE'

                        if cat in comp_buckets[comp_bucket_name]:
                            comp_buckets[comp_bucket_name][cat]['max'] += max_p2_q_score

                        correct_subitems = 0
                        user_sub_answers = ans.part2_answers or {}

                        for opt in fresh_q.options.all():
                            user_val = None
                            opt_id_str = str(opt.id)
                            opt_label_lower = opt.label.lower()

                            if opt_id_str in user_sub_answers and user_sub_answers[opt_id_str] is not None:
                                user_val = bool(user_sub_answers[opt_id_str])
                            elif opt_label_lower in user_sub_answers and user_sub_answers[opt_label_lower] is not None:
                                user_val = bool(user_sub_answers[opt_label_lower])

                            if user_val is not None:
                                if user_val == opt.is_correct:
                                    correct_subitems += 1

                        q_score = cls.calculate_part2_question_score(correct_subitems, matrix_rules, q_point, exam.matrix_preset)
                        regrade_p2_by_branch[branch_bucket]['score'] += q_score
                        regrade_p2_by_branch[branch_bucket]['subitems'] += correct_subitems
                        if cls._has_part2_attempt(user_sub_answers):
                            regrade_p2_by_branch[branch_bucket]['attempted'] += 1

                        if cat in comp_buckets[comp_bucket_name]:
                            comp_buckets[comp_bucket_name][cat]['earned'] += q_score

                        ans.question = fresh_q
                        ans.correct_subitems_count = correct_subitems
                        ans.score_awarded = q_score
                        ans.save()

            # Include max points in competency_scores for any exam question lacking a StudentAnswer row
            for fresh_q in all_exam_questions:
                if fresh_q.id in graded_question_ids:
                    continue
                cat = fresh_q.competency_category
                if fresh_q.part_type == Question.PartType.PART_I:
                    q_point = Decimal(str(fresh_q.point)) if fresh_q.point and fresh_q.point > 0 else default_part1_point
                    if cat in comp_buckets['BASE']:
                        comp_buckets['BASE'][cat]['max'] += q_point
                elif fresh_q.part_type == Question.PartType.PART_II:
                    if fresh_q.branch == Question.Branch.COMMON or session.selected_branch == 'BOTH' or fresh_q.branch == session.selected_branch:
                        q_point = Decimal(str(fresh_q.point)) if fresh_q.point and fresh_q.point > 0 else Decimal('2.00')
                        max_p2_q_score = cls.calculate_part2_question_score(4, matrix_rules, q_point, exam.matrix_preset)
                        comp_bucket_name = fresh_q.branch if fresh_q.branch in ('CS', 'ICT') else 'BASE'
                        if cat in comp_buckets[comp_bucket_name]:
                            comp_buckets[comp_bucket_name][cat]['max'] += max_p2_q_score

            resolved_regrade_p2 = cls._resolve_part2_totals(session.selected_branch, regrade_p2_by_branch)
            part2_score = resolved_regrade_p2['part2_score']
            part2_correct_subitems_total = resolved_regrade_p2['part2_subitems']
            total_score = part1_score + part2_score

            comp_branch = resolved_regrade_p2['best_branch'] if session.selected_branch == 'BOTH' else session.selected_branch
            competency_scores = cls._finalize_competency_scores(comp_buckets, comp_branch)

            session.part1_score = part1_score
            session.part2_score = part2_score
            session.total_score = total_score
            session.part1_correct_count = part1_correct_count
            session.part2_correct_subitems_count = part2_correct_subitems_total
            session.competency_scores = competency_scores
            session.save()

            regraded_sessions_count += 1
            if old_total != total_score:
                score_changes.append({
                    'session_id': session.id,
                    'student_name': session.student.full_name or session.student.username,
                    'student_class': session.student.class_name or 'Học sinh',
                    'old_score': float(old_total),
                    'new_score': float(total_score),
                    'diff': round(float(total_score - old_total), 2)
                })

        return {
            'exam_id': exam.id,
            'exam_title': exam.title,
            'regraded_sessions_count': regraded_sessions_count,
            'score_changed_count': len(score_changes),
            'score_changes': score_changes
        }

    @classmethod
    def compute_session_breakdown(
        cls,
        session: ExamSession,
        exam_questions: Optional[List[Question]] = None,
    ) -> Dict[str, Any]:
        """
        Single source of truth for per-section breakdown (Part I, Part II Common, CS, ICT)
        and the explicit score conclusion formula. Any skipped or unselected branch earns 0
        and is excluded from the conclusion formula.
        """
        exam = session.exam
        if exam_questions is None:
            exam_questions = list(exam.questions.prefetch_related('options').all())

        ans_map = {ans.question_id: ans for ans in session.answers.all()}
        default_p1_pt = Decimal(str(exam.part1_point_per_question))

        part1 = {
            'total_questions': 0,
            'answered_questions': 0,
            'correct_questions': 0,
            'score': Decimal('0.00'),
            'max_score': Decimal('0.00'),
        }
        p2_buckets = {
            name: {
                'total_questions': 0,
                'answered_questions': 0,
                'full_correct_questions': 0,
                'correct_subitems': 0,
                'total_subitems': 0,
                'score': Decimal('0.00'),
                'max_score': Decimal('0.00'),
            }
            for name in ('COMMON', 'CS', 'ICT')
        }

        for q in exam_questions:
            ans = ans_map.get(q.id)
            if q.part_type == Question.PartType.PART_I:
                q_max = Decimal(str(q.point)) if q.point and q.point > 0 else default_p1_pt
                part1['total_questions'] += 1
                part1['max_score'] += q_max
                if ans is not None:
                    is_att = ans.selected_option_id is not None or bool(ans.selected_option_label)
                    if is_att:
                        part1['answered_questions'] += 1
                    if ans.is_correct:
                        part1['correct_questions'] += 1
                    part1['score'] += Decimal(str(ans.score_awarded or 0))
            elif q.part_type == Question.PartType.PART_II:
                br = q.branch if q.branch in p2_buckets else 'COMMON'
                bucket = p2_buckets[br]
                q_max = Decimal(str(q.point)) if q.point and q.point > 0 else Decimal('2.00')
                sub_count = len(q.options.all()) or 4
                bucket['total_questions'] += 1
                bucket['total_subitems'] += sub_count
                bucket['max_score'] += q_max
                if ans is not None:
                    if cls._has_part2_attempt(ans.part2_answers):
                        bucket['answered_questions'] += 1
                    c_sub = int(ans.correct_subitems_count or 0)
                    bucket['correct_subitems'] += c_sub
                    if c_sub >= sub_count:
                        bucket['full_correct_questions'] += 1
                    bucket['score'] += Decimal(str(ans.score_awarded or 0))

        is_both_mode = (
            exam.branch_mode == Exam.BranchMode.BOTH
            or session.selected_branch == ExamSession.BranchSelected.BOTH
        )

        def _branch_status(br_name: str) -> str:
            b = p2_buckets[br_name]
            if b['total_questions'] == 0:
                return 'NO_QUESTIONS'
            if not is_both_mode:
                if session.selected_branch in ('CS', 'ICT') and session.selected_branch != br_name:
                    return 'NOT_SELECTED'
                if session.selected_branch == 'NONE' and b['answered_questions'] == 0:
                    return 'SKIPPED'
            if b['answered_questions'] == 0:
                return 'SKIPPED'
            return 'ATTEMPTED'

        cs_status = _branch_status('CS')
        ict_status = _branch_status('ICT')

        # Skipped / unselected / non-existent branches earn 0 and never count toward score
        cs_eff_score = p2_buckets['CS']['score'] if cs_status == 'ATTEMPTED' else Decimal('0.00')
        ict_eff_score = p2_buckets['ICT']['score'] if ict_status == 'ATTEMPTED' else Decimal('0.00')
        cs_eff_sub = p2_buckets['CS']['correct_subitems'] if cs_status == 'ATTEMPTED' else 0
        ict_eff_sub = p2_buckets['ICT']['correct_subitems'] if ict_status == 'ATTEMPTED' else 0

        if is_both_mode:
            if cs_status != 'ATTEMPTED' and ict_status != 'ATTEMPTED':
                effective_branch = 'NONE'
            elif cs_status == 'ATTEMPTED' and ict_status != 'ATTEMPTED':
                effective_branch = 'CS'
            elif ict_status == 'ATTEMPTED' and cs_status != 'ATTEMPTED':
                effective_branch = 'ICT'
            else:
                effective_branch = 'CS' if cs_eff_score >= ict_eff_score else 'ICT'
        else:
            if session.selected_branch == 'CS' and cs_status == 'ATTEMPTED':
                effective_branch = 'CS'
            elif session.selected_branch == 'ICT' and ict_status == 'ATTEMPTED':
                effective_branch = 'ICT'
            else:
                effective_branch = 'NONE'

        p1_f = round(float(part1['score']), 2)
        cm_f = round(float(p2_buckets['COMMON']['score']), 2)
        cs_f = round(float(cs_eff_score), 2)
        ict_f = round(float(ict_eff_score), 2)

        if effective_branch == 'CS':
            branch_f = cs_f
            p2_f = round(cm_f + cs_f, 2)
        elif effective_branch == 'ICT':
            branch_f = ict_f
            p2_f = round(cm_f + ict_f, 2)
        else:
            branch_f = 0.0
            p2_f = cm_f

        total_f = round(p1_f + p2_f, 2)
        max_total = float(exam.total_points or (exam.part1_total_points + exam.part2_total_points) or 20.0)

        parts_expr = [f"Phần I ({p1_f:.2f}đ)"]
        if p2_buckets['COMMON']['total_questions'] > 0:
            parts_expr.append(f"Phần II Chung ({cm_f:.2f}đ)")
        if effective_branch == 'CS':
            parts_expr.append(f"CS ({cs_f:.2f}đ)")
        elif effective_branch == 'ICT':
            parts_expr.append(f"ICT ({ict_f:.2f}đ)")

        if effective_branch == 'NONE' and (p2_buckets['CS']['total_questions'] > 0 or p2_buckets['ICT']['total_questions'] > 0):
            formula_text = f"{' + '.join(parts_expr)} = {total_f:.2f}đ (Chưa làm phần riêng CS/ICT nên không tính)"
        else:
            formula_text = f"{' + '.join(parts_expr)} = {total_f:.2f} / {max_total:.2f}đ"

        def _serialize_p2(name: str, status_val: Optional[str] = None) -> Dict[str, Any]:
            b = p2_buckets[name]
            eff_score = round(float(b['score']), 2) if (status_val is None or status_val == 'ATTEMPTED') else 0.0
            eff_sub = b['correct_subitems'] if (status_val is None or status_val == 'ATTEMPTED') else 0
            eff_full = b['full_correct_questions'] if (status_val is None or status_val == 'ATTEMPTED') else 0
            out = {
                'total_questions': b['total_questions'],
                'answered_questions': b['answered_questions'],
                'full_correct_questions': eff_full,
                'correct_subitems': eff_sub,
                'total_subitems': b['total_subitems'],
                'score': eff_score,
                'max_score': round(float(b['max_score']), 2),
            }
            if status_val is not None:
                out['status'] = status_val
            return out

        return {
            'is_both_mode': is_both_mode,
            'selected_branch': session.selected_branch,
            'part1': {
                'total_questions': part1['total_questions'],
                'answered_questions': part1['answered_questions'],
                'correct_questions': part1['correct_questions'],
                'score': p1_f,
                'max_score': round(float(exam.part1_total_points or part1['max_score']), 2),
            },
            'part2_common': _serialize_p2('COMMON'),
            'part2_cs': _serialize_p2('CS', cs_status),
            'part2_ict': _serialize_p2('ICT', ict_status),
            'conclusion': {
                'effective_branch': effective_branch,
                'part1_score': p1_f,
                'common_score': cm_f,
                'branch_score': branch_f,
                'part2_score': p2_f,
                'total_score': total_f,
                'max_total_score': round(max_total, 2),
                'formula_text': formula_text,
            },
            # Legacy-compatible breakdown values
            'legacy_branch_breakdown': {
                'part1_score': p1_f,
                'common_score': cm_f,
                'cs_only_score': cs_f,
                'ict_only_score': ict_f,
                'cs': {
                    'part2_score': round(cm_f + cs_f, 2),
                    'total_score': round(p1_f + cm_f + cs_f, 2),
                    'correct_subitems': p2_buckets['COMMON']['correct_subitems'] + cs_eff_sub,
                },
                'ict': {
                    'part2_score': round(cm_f + ict_f, 2),
                    'total_score': round(p1_f + cm_f + ict_f, 2),
                    'correct_subitems': p2_buckets['COMMON']['correct_subitems'] + ict_eff_sub,
                },
                'best_branch': effective_branch,
            } if is_both_mode else None,
        }

