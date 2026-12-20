import io
import math
import statistics
from typing import Dict, Any, List, Optional
from decimal import Decimal
from django.db.models import Q
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter


def _format_branch_label(branch: str) -> str:
    mapping = {
        'COMMON': 'Phần chung',
        'CS': 'B1. KHMT (CS)',
        'ICT': 'B2. THƯD (ICT)',
        'BOTH': 'Cả CS & ICT',
    }
    return mapping.get(branch or 'COMMON', branch or 'Phần chung')


def _parse_subitem_bool(raw) -> bool:
    if isinstance(raw, bool):
        return raw
    if isinstance(raw, str):
        low = raw.strip().lower()
        if low in ('true', '1', 'đ', 'd', 'yes'):
            return True
        if low in ('false', '0', 's', 'no'):
            return False
    return bool(raw)


def evaluate_part2_subitems(question, ans) -> Dict[str, Any]:
    """Đánh giá chi tiết từng ý (a, b, c, d) cho 1 câu Phần II của 1 bài làm."""
    opts = sorted(list(question.options.all()), key=lambda o: (o.order_index, o.id))
    user_sub = (ans.part2_answers or {}) if (ans and isinstance(ans.part2_answers, dict)) else {}
    has_any = any(v is not None for v in user_sub.values())

    subitem_keys = []
    subitems = []
    correct_items = []
    wrong_items = []
    unanswered_items = []

    for o_idx, opt in enumerate(opts):
        lbl = (opt.label or chr(97 + o_idx)).lower().rstrip('.)')
        expected_bool = bool(opt.is_correct)
        expected_txt = 'Đ' if expected_bool else 'S'
        subitem_keys.append({'label': lbl, 'key': expected_txt})

        opt_id_str = str(opt.id)
        val = None
        if opt_id_str in user_sub and user_sub[opt_id_str] is not None:
            val = _parse_subitem_bool(user_sub[opt_id_str])
        elif lbl in user_sub and user_sub[lbl] is not None:
            val = _parse_subitem_bool(user_sub[lbl])
        elif lbl.upper() in user_sub and user_sub[lbl.upper()] is not None:
            val = _parse_subitem_bool(user_sub[lbl.upper()])

        if val is None:
            chosen_txt = '—'
            is_ok = None
            unanswered_items.append(lbl)
        else:
            chosen_txt = 'Đ' if val else 'S'
            is_ok = (val == expected_bool)
            if is_ok:
                correct_items.append(lbl)
            else:
                wrong_items.append(lbl)

        subitems.append({
            'label': lbl,
            'chosen': chosen_txt,
            'expected': expected_txt,
            'is_correct': is_ok,
        })

    return {
        'has_any': has_any,
        'subitem_keys': subitem_keys,
        'subitems': subitems,
        'correct_items': correct_items,
        'wrong_items': wrong_items,
        'unanswered_items': unanswered_items,
        'correct_count': len(correct_items),
        'total_subitems': len(opts),
    }


def _get_student_class_display(student) -> str:
    if student.class_name and student.class_name.strip():
        return student.class_name.strip()
    enrolled = student.enrolled_classrooms.first()
    if enrolled and enrolled.name:
        return enrolled.name.strip()
    return 'Chưa phân lớp'


def _compute_descriptive_stats(values: List[float]) -> Dict[str, float]:
    if not values:
        return {'mean': 0.0, 'median': 0.0, 'min': 0.0, 'max': 0.0, 'sd': 0.0}
    mean_v = round(statistics.mean(values), 2)
    median_v = round(statistics.median(values), 2)
    min_v = round(min(values), 2)
    max_v = round(max(values), 2)
    sd_v = round(statistics.stdev(values), 2) if len(values) > 1 else 0.0
    return {
        'mean': mean_v,
        'median': median_v,
        'min': min_v,
        'max': max_v,
        'sd': sd_v,
    }


DEFAULT_AWARD_CONFIG = {
    'pct_first': 5.0,
    'pct_second': 15.0,
    'pct_third': 20.0,
    'pct_honorable': 20.0,
    'min_score': 0.0,
}

AWARD_LABELS = {
    'FIRST': 'Giải Nhất',
    'SECOND': 'Giải Nhì',
    'THIRD': 'Giải Ba',
    'HONORABLE': 'Khuyến khích',
    'NONE': '—',
}


def _safe_float(val, default: float, min_v: float = 0.0, max_v: float = 100.0) -> float:
    try:
        num = float(val)
        if math.isnan(num) or math.isinf(num):
            return default
        return round(max(min_v, min(max_v, num)), 2)
    except (TypeError, ValueError):
        return default


def normalize_award_config(raw: Optional[Dict[str, Any]]) -> Dict[str, float]:
    src = raw or {}
    return {
        'pct_first': _safe_float(src.get('pct_first'), DEFAULT_AWARD_CONFIG['pct_first'], 0.0, 100.0),
        'pct_second': _safe_float(src.get('pct_second'), DEFAULT_AWARD_CONFIG['pct_second'], 0.0, 100.0),
        'pct_third': _safe_float(src.get('pct_third'), DEFAULT_AWARD_CONFIG['pct_third'], 0.0, 100.0),
        'pct_honorable': _safe_float(src.get('pct_honorable'), DEFAULT_AWARD_CONFIG['pct_honorable'], 0.0, 100.0),
        'min_score': _safe_float(src.get('min_score'), DEFAULT_AWARD_CONFIG['min_score'], 0.0, 100.0),
    }


def resolve_award_config(exam, query_params=None) -> Dict[str, float]:
    base = normalize_award_config(getattr(exam, 'award_config', None))
    if not query_params:
        return base
    override = dict(base)
    for k in ('pct_first', 'pct_second', 'pct_third', 'pct_honorable', 'min_score'):
        if k in query_params and str(query_params.get(k)).strip() != '':
            override[k] = _safe_float(query_params.get(k), base[k], 0.0, 100.0)
    return override


def compute_hsg_awards(rows: List[Dict[str, Any]], award_config: Dict[str, float]) -> Dict[str, Any]:
    """
    Tính giải thưởng HSG theo tỷ lệ % tích lũy (công bằng với các thí sinh đồng điểm cùng hạng):
    - Nhất: rank <= round(N * pct_first / 100)
    - Nhì:  rank <= round(N * (pct_first + pct_second) / 100)
    - Ba:   rank <= round(N * (pct_first + pct_second + pct_third) / 100)
    - KK:   rank <= round(N * (pct_first + pct_second + pct_third + pct_honorable) / 100)
    Yêu cầu: total_score > 0 và total_score >= min_score.
    """
    cfg = normalize_award_config(award_config)
    n = len(rows)
    p1 = cfg['pct_first']
    p2 = cfg['pct_second']
    p3 = cfg['pct_third']
    p4 = cfg['pct_honorable']
    min_score = cfg['min_score']

    def _q(cum_pct: float) -> int:
        return int(math.floor(n * cum_pct / 100.0 + 0.5))

    q1 = _q(p1) if p1 > 0 else 0
    q2 = _q(p1 + p2) if p2 > 0 else q1
    q3 = _q(p1 + p2 + p3) if p3 > 0 else q2
    q4 = _q(p1 + p2 + p3 + p4) if p4 > 0 else q3

    # Ensure rows are ranked properly by score descending (handle ties)
    ranked_rows = sorted(
        rows,
        key=lambda r: (-float(r.get('total_score') or 0.0), str(r.get('student_name') or '').lower())
    )
    last_score = None
    last_rank = 0
    counts = {'first': 0, 'second': 0, 'third': 0, 'honorable': 0}

    for idx, r in enumerate(ranked_rows, start=1):
        sc = float(r.get('total_score') or 0.0)
        if last_score is None or abs(sc - last_score) > 1e-6:
            rank = idx
            last_score = sc
            last_rank = rank
        else:
            rank = last_rank

        if sc <= 0 or sc + 1e-6 < min_score:
            code = 'NONE'
        elif p1 > 0 and rank <= q1:
            code = 'FIRST'
            counts['first'] += 1
        elif p2 > 0 and rank <= q2:
            code = 'SECOND'
            counts['second'] += 1
        elif p3 > 0 and rank <= q3:
            code = 'THIRD'
            counts['third'] += 1
        elif p4 > 0 and rank <= q4:
            code = 'HONORABLE'
            counts['honorable'] += 1
        else:
            code = 'NONE'

        r['award_code'] = code
        r['award_label'] = AWARD_LABELS[code]

    from .access_policy import normalize_school_key
    import re

    total_awards = sum(counts.values())
    school_map: Dict[str, Dict[str, Any]] = {}

    def _pick_better_school_name(curr: str, cand: str) -> str:
        c_clean = re.sub(r'^trường\s+', '', cand.strip(), flags=re.IGNORECASE).strip() or cand.strip()
        if not curr:
            return c_clean
        curr_has_uni = any(ord(ch) > 127 for ch in curr)
        cand_has_uni = any(ord(ch) > 127 for ch in c_clean)
        if cand_has_uni and not curr_has_uni:
            return c_clean
        if len(c_clean) < len(curr) and (cand_has_uni == curr_has_uni):
            return c_clean
        return curr

    for r in ranked_rows:
        sn = (r.get('school_name') or r.get('student_school') or 'Chưa rõ trường').strip()
        skey = normalize_school_key(sn) or 'chua ro truong'
        if skey not in school_map:
            school_map[skey] = {
                'school_name': _pick_better_school_name('', sn),
                'student_count': 0,
                'scores': [],
                'first_count': 0,
                'second_count': 0,
                'third_count': 0,
                'honorable_count': 0,
            }
        else:
            school_map[skey]['school_name'] = _pick_better_school_name(school_map[skey]['school_name'], sn)
        entry = school_map[skey]
        entry['student_count'] += 1
        entry['scores'].append(float(r.get('total_score') or 0.0))
        ac = r.get('award_code')
        if ac == 'FIRST':
            entry['first_count'] += 1
        elif ac == 'SECOND':
            entry['second_count'] += 1
        elif ac == 'THIRD':
            entry['third_count'] += 1
        elif ac == 'HONORABLE':
            entry['honorable_count'] += 1

    school_medal_tally = []
    for _skey, e in school_map.items():
        sn = e['school_name']
        cnt = e['student_count']
        tot_aw = e['first_count'] + e['second_count'] + e['third_count'] + e['honorable_count']
        school_medal_tally.append({
            'school_name': sn,
            'student_count': cnt,
            'avg_score': round(sum(e['scores']) / cnt, 2) if cnt else 0.0,
            'highest_score': round(max(e['scores']), 2) if e['scores'] else 0.0,
            'first_count': e['first_count'],
            'second_count': e['second_count'],
            'third_count': e['third_count'],
            'honorable_count': e['honorable_count'],
            'total_awards': tot_aw,
            'award_rate': round((tot_aw / cnt) * 100, 1) if cnt else 0.0,
        })
    school_medal_tally.sort(
        key=lambda x: (-x['first_count'], -x['second_count'], -x['third_count'], -x['honorable_count'], -x['avg_score'])
    )

    return {
        'award_config': cfg,
        'award_summary': {
            'total_candidates': n,
            'total_awards': total_awards,
            'total_award_pct_config': round(p1 + p2 + p3 + p4, 2),
            'total_award_pct_actual': round((total_awards / n) * 100, 1) if n else 0.0,
            'quotas': {
                'first': q1,
                'second': max(0, q2 - q1) if p2 > 0 else 0,
                'third': max(0, q3 - q2) if p3 > 0 else 0,
                'honorable': max(0, q4 - q3) if p4 > 0 else 0,
            },
            'counts': counts,
        },
        'school_medal_tally': school_medal_tally,
    }


def _get_student_school_display(student) -> str:
    val = (getattr(student, 'school', '') or '').strip()
    return val if val else 'THPT Quất Lâm'


def build_hsg_report_data(
    exam,
    requested_class: str = 'ALL',
    requested_school: str = 'ALL',
    award_config_override: Optional[Dict[str, float]] = None,
    award_scope: str = 'ALL',
) -> Dict[str, Any]:
    """
    Xây dựng bộ dữ liệu báo cáo thống kê chuyên sâu cho đối tượng Đội tuyển HSG:
    - Bảng I: Tổng hợp điểm, xếp hạng cụm/trường, xét giải & nhận xét cá nhân
    - Bảng II: Tham số thống kê mô tả của nhóm (Mean, Median, Min, Max, SD)
    - Bảng III: Điểm chi tiết từng câu Phần II theo học sinh (có phân ban B1/B2)
    - Bảng IV: Chi tiết bài làm & thống kê sai sót Phần I
    - Bảng V: Chi tiết chấm ý & thống kê từng ý (a, b, c, d) Phần II
    - Bảng VI: Tổng hợp lỗ hổng kiến thức theo chuyên đề & danh sách câu cần dạy bù
    """
    from assessment.models import ExamSession
    from assessment.matrix_engine import ScoringMatrixEngine
    from exams.models import Question
    from exams.competency_classifier import infer_competency_category
    from exams.access_policy import normalize_school_key

    full_sessions_qs = ExamSession.objects.filter(
        exam=exam,
        status__in=[ExamSession.Status.SUBMITTED, ExamSession.Status.LOCKED_VIOLATION]
    ).select_related('student', 'exam').prefetch_related(
        'student__enrolled_classrooms',
        'answers__question__options',
        'answers__selected_option',
    ).order_by('-submit_time', '-start_time')

    # Keep best attempt per student across FULL cohort first for accurate overall/school ranks & awards
    best_all_by_student: Dict[int, ExamSession] = {}
    available_schools_set = set()
    available_classes_set = set()
    for s in full_sessions_qs:
        available_schools_set.add(_get_student_school_display(s.student))
        available_classes_set.add(_get_student_class_display(s.student))
        prev = best_all_by_student.get(s.student_id)
        if prev is None or float(s.total_score) > float(prev.total_score):
            best_all_by_student[s.student_id] = s

    all_ranked_sessions = sorted(
        best_all_by_student.values(),
        key=lambda s: (-float(s.total_score), (s.student.full_name or s.student.username).lower())
    )

    # Overall ranks & in-school ranks
    rank_overall_by_stu: Dict[int, int] = {}
    last_sc_ov = None
    last_rk_ov = 0
    for idx, s in enumerate(all_ranked_sessions, start=1):
        sc = float(s.total_score)
        if last_sc_ov is None or abs(sc - last_sc_ov) > 1e-6:
            last_rk_ov = idx
            last_sc_ov = sc
        rank_overall_by_stu[s.student_id] = last_rk_ov

    rank_in_school_by_stu: Dict[int, int] = {}
    school_groups: Dict[str, List[Any]] = {}
    for s in all_ranked_sessions:
        sk = normalize_school_key(_get_student_school_display(s.student))
        school_groups.setdefault(sk, []).append(s)
    for sk, grp in school_groups.items():
        lsc = None
        lrk = 0
        for idx, s in enumerate(grp, start=1):
            sc = float(s.total_score)
            if lsc is None or abs(sc - lsc) > 1e-6:
                lrk = idx
                lsc = sc
            rank_in_school_by_stu[s.student_id] = lrk

    active_award_cfg = normalize_award_config(award_config_override if award_config_override is not None else getattr(exam, 'award_config', None))

    # Full-cohort award computation
    all_cohort_rows = [
        {
            'student_id': s.student_id,
            'student_name': s.student.full_name or s.student.username,
            'school_name': _get_student_school_display(s.student),
            'total_score': round(float(s.total_score), 2),
        }
        for s in all_ranked_sessions
    ]
    full_award_result = compute_hsg_awards(all_cohort_rows, active_award_cfg)
    award_by_stu = {r['student_id']: (r['award_code'], r['award_label']) for r in all_cohort_rows}

    # Apply school & class filters for displayed tables
    req_school_clean = (requested_school or 'ALL').strip()
    req_class_clean = (requested_class or 'ALL').strip()
    req_school_key = normalize_school_key(req_school_clean) if req_school_clean and req_school_clean != 'ALL' else ''

    sessions_list = []
    for s in all_ranked_sessions:
        if req_school_key and normalize_school_key(_get_student_school_display(s.student)) != req_school_key:
            continue
        if req_class_clean and req_class_clean != 'ALL':
            stu_cls = (s.student.class_name or '').strip().lower()
            enr_cls = {c.name.strip().lower() for c in s.student.enrolled_classrooms.all() if c.name}
            if stu_cls != req_class_clean.lower() and req_class_clean.lower() not in enr_cls:
                continue
        sessions_list.append(s)

    all_questions = list(exam.questions.prefetch_related('options').all())
    cat_display_map = dict(Question.CompetencyCategory.choices)
    needs_cat_infer = (
        len(all_questions) >= 3
        and {(q.competency_category or 'PROG_BASIC') for q in all_questions} == {'PROG_BASIC'}
    )
    resolved_cat_by_qid: Dict[int, str] = {}
    for q in all_questions:
        if needs_cat_infer:
            resolved_cat_by_qid[q.id] = infer_competency_category(
                content=q.content,
                code_snippet=q.code_snippet,
                code_language=q.code_language,
                branch=q.branch,
                options_texts=[o.content for o in q.options.all()],
                explanation=q.explanation,
            )
        else:
            resolved_cat_by_qid[q.id] = q.competency_category or 'PROG_BASIC'

    branch_rank = {'COMMON': 0, 'CS': 1, 'ICT': 2}
    part1_questions = sorted(
        [q for q in all_questions if q.part_type == Question.PartType.PART_I],
        key=lambda q: (q.order_index, q.id)
    )
    part2_questions = sorted(
        [q for q in all_questions if q.part_type == Question.PartType.PART_II],
        key=lambda q: (branch_rank.get(q.branch or 'COMMON', 9), q.order_index, q.id)
    )

    p1_total_q = len(part1_questions)
    p1_max_points = float(exam.part1_total_points)
    p2_max_points = float(exam.part2_total_points)
    total_max_points = float(exam.total_points or (p1_max_points + p2_max_points) or 20.0)
    matrix_rules = exam.get_effective_matrix_rules()
    rule_summary = (
        f"1 ý = {matrix_rules.get('1', 0.3)}đ; 2 ý = {matrix_rules.get('2', 0.6)}đ; "
        f"3 ý = {matrix_rules.get('3', 1.0)}đ; 4 ý = {matrix_rules.get('4', 1.6)}đ"
    )

    # Map session answers by (session_id, question_id)
    answers_by_session: Dict[int, Dict[int, Any]] = {}
    for s in sessions_list:
        ans_map = {}
        for ans in s.answers.all():
            ans_map[ans.question_id] = ans
        answers_by_session[s.id] = ans_map

    # Xác định số ý Phần II tối đa 1 thí sinh phải làm (Chung + phân ban phổ biến nhất)
    common_p2_count = sum(1 for q in part2_questions if (q.branch or 'COMMON') == 'COMMON')
    cs_p2_count = sum(1 for q in part2_questions if q.branch == 'CS')
    ict_p2_count = sum(1 for q in part2_questions if q.branch == 'ICT')

    # Kiểm tra các phân ban thực sự có thí sinh dự thi
    branches_taken = set(s.selected_branch for s in sessions_list if s.selected_branch in ('CS', 'ICT', 'BOTH'))
    if not branches_taken and cs_p2_count + ict_p2_count > 0:
        default_branch_count = max(cs_p2_count, ict_p2_count)
    elif 'CS' in branches_taken and 'ICT' not in branches_taken:
        default_branch_count = cs_p2_count
    elif 'ICT' in branches_taken and 'CS' not in branches_taken:
        default_branch_count = ict_p2_count
    else:
        default_branch_count = max(cs_p2_count, ict_p2_count)

    expected_p2_questions_per_student = common_p2_count + default_branch_count
    expected_p2_subitems = expected_p2_questions_per_student * 4

    # =========================================================================
    # BẢNG I: TỔNG HỢP ĐIỂM & XẾP HẠNG THEO HỌC SINH
    # =========================================================================
    student_summaries = []
    p1_scores_arr = []
    p2_scores_arr = []
    total_scores_arr = []

    # Tính trước điểm trung bình sơ bộ để sinh ghi chú đối chiếu
    raw_p1_list = [float(s.part1_score) for s in sessions_list]
    raw_p2_list = [float(s.part2_score) for s in sessions_list]
    avg_p1_raw = statistics.mean(raw_p1_list) if raw_p1_list else 0.0
    avg_p2_raw = statistics.mean(raw_p2_list) if raw_p2_list else 0.0

    # Tính rank chuẩn (xử lý đồng hạng)
    last_score = None
    last_rank = 0
    for idx, s in enumerate(sessions_list, start=1):
        sc_tot = float(s.total_score)
        if last_score is None or abs(sc_tot - last_score) > 1e-6:
            rank = idx
            last_score = sc_tot
            last_rank = rank
        else:
            rank = last_rank

        p1_correct = int(s.part1_correct_count or 0)
        p1_wrong = max(0, p1_total_q - p1_correct)
        p1_rate = round((p1_correct / p1_total_q) * 100, 1) if p1_total_q > 0 else 0.0
        p1_sc = round(float(s.part1_score), 2)
        p2_sc = round(float(s.part2_score), 2)
        p2_sub = int(s.part2_correct_subitems_count or 0)

        p1_scores_arr.append(p1_sc)
        p2_scores_arr.append(p2_sc)
        total_scores_arr.append(round(sc_tot, 2))

        # Tính chi tiết theo từng phần (Phần I, Phần II Chung, CS, ICT) & kết luận nhánh
        bd = ScoringMatrixEngine.compute_session_breakdown(s, exam_questions=all_questions)
        eff_br = bd['conclusion']['effective_branch']
        skipped_branches = set()
        if bd['part2_cs']['status'] in ('NOT_SELECTED', 'SKIPPED'):
            skipped_branches.add('CS')
        if bd['part2_ict']['status'] in ('NOT_SELECTED', 'SKIPPED'):
            skipped_branches.add('ICT')

        # Sinh nhận xét tự động sát thực tế HSG (bỏ qua nhánh không làm / không chọn)
        ans_map = answers_by_session.get(s.id, {})
        max_p2_q_nums = []
        weak_p2_q_nums = []
        for q_idx, q in enumerate(part2_questions, start=1):
            q_branch = q.branch or 'COMMON'
            if q_branch != 'COMMON' and q_branch in skipped_branches:
                continue
            ans = ans_map.get(q.id)
            if ans:
                if int(ans.correct_subitems_count or 0) >= 4:
                    max_p2_q_nums.append(f"Câu {q_idx}")
                elif int(ans.correct_subitems_count or 0) <= 1:
                    weak_p2_q_nums.append(f"Câu {q_idx}")

        notes = []
        if rank == 1 and len(sessions_list) > 1:
            notes.append(f"Dẫn đầu nhóm ({round(sc_tot, 2):.2f}đ)")
        if p1_sc >= avg_p1_raw and p2_sc >= avg_p2_raw:
            if not notes:
                notes.append("Ổn định cả hai phần")
        elif p1_sc >= avg_p1_raw and p2_sc < avg_p2_raw:
            notes.append(f"Phần I tốt ({p1_sc:.2f}đ); mất nhiều điểm ở Phần II ({p2_sc:.2f}đ)")
        elif p1_sc < avg_p1_raw and p2_sc >= avg_p2_raw:
            notes.append(f"Bứt phá mạnh ở Phần II ({p2_sc:.2f}đ); cần cải thiện Phần I")
        else:
            notes.append("Cần củng cố đồng thời cả Phần I và Phần II")

        if max_p2_q_nums:
            notes.append(f"Đạt điểm tối đa {', '.join(max_p2_q_nums)} P.II")
        if weak_p2_q_nums:
            notes.append(f"Cần cải thiện {', '.join(weak_p2_q_nums)} P.II")

        aw_code, aw_label = award_by_stu.get(s.student_id, ('NONE', '—'))
        student_summaries.append({
            'stt': idx,
            'session_id': s.id,
            'student_id': s.student_id,
            'student_code': s.student.student_id or s.student.username,
            'student_name': s.student.full_name or s.student.username,
            'username': s.student.username,
            'school_name': _get_student_school_display(s.student),
            'province': getattr(s.student, 'province', '') or '',
            'class_name': _get_student_class_display(s.student),
            'selected_branch': s.selected_branch,
            'effective_branch': eff_br,
            'skipped_branches': sorted(list(skipped_branches)),
            'p1_correct': p1_correct,
            'p1_wrong': p1_wrong,
            'p1_total': p1_total_q,
            'p1_rate': p1_rate,
            'p1_score': p1_sc,
            'p2_correct_subitems': p2_sub,
            'p2_total_subitems': expected_p2_subitems,
            'p2_score': p2_sc,
            'p2_common': bd['part2_common'],
            'p2_cs': bd['part2_cs'],
            'p2_ict': bd['part2_ict'],
            'conclusion_formula': bd['conclusion']['formula_text'],
            'total_score': round(sc_tot, 2),
            'rank': rank,
            'rank_overall': rank_overall_by_stu.get(s.student_id, rank),
            'rank_in_school': rank_in_school_by_stu.get(s.student_id, rank),
            'award_code': aw_code,
            'award_label': aw_label,
            'note': '; '.join(notes),
        })

    if (award_scope or 'ALL').upper() == 'FILTERED':
        award_meta = compute_hsg_awards(student_summaries, active_award_cfg)
    else:
        award_meta = full_award_result

    # =========================================================================
    # BẢNG II: CÁC THAM SỐ THỐNG KÊ MÔ TẢ CỦA NHÓM
    # =========================================================================
    p1_stats = _compute_descriptive_stats(p1_scores_arr)
    p2_stats = _compute_descriptive_stats(p2_scores_arr)
    tot_stats = _compute_descriptive_stats(total_scores_arr)
    rate_stats = _compute_descriptive_stats(
        [round((v / total_max_points) * 100, 1) for v in total_scores_arr] if total_max_points > 0 else []
    )

    mean_pct = round((tot_stats['mean'] / total_max_points) * 100, 1) if total_max_points > 0 else 0.0
    min_student = next((st['student_name'] for st in student_summaries if st['total_score'] == tot_stats['min']), '')
    max_student = next((st['student_name'] for st in student_summaries if st['total_score'] == tot_stats['max']), '')

    if p1_stats['sd'] > 0 and p2_stats['sd'] > 0:
        ratio_sd = round(p2_stats['sd'] / p1_stats['sd'], 1)
        sd_comment = (
            f"Phần II biến động mạnh gấp {ratio_sd} lần Phần I"
            if p2_stats['sd'] > p1_stats['sd']
            else f"Phần I biến động mạnh hơn Phần II (SD P.I = {p1_stats['sd']}, P.II = {p2_stats['sd']})"
        )
    else:
        sd_comment = "Cần thêm bài làm để đánh giá độ phân tán"

    descriptive_stats = [
        {
            'metric': 'Trung bình cộng (Mean)',
            'part1': p1_stats['mean'],
            'part2': p2_stats['mean'],
            'total': tot_stats['mean'],
            'rate_pct': mean_pct,
            'comment': f"Mức điểm trung bình đạt {mean_pct}% thang điểm",
        },
        {
            'metric': 'Trung vị (Median)',
            'part1': p1_stats['median'],
            'part2': p2_stats['median'],
            'total': tot_stats['median'],
            'rate_pct': rate_stats['median'],
            'comment': f"50% học sinh đạt từ {tot_stats['median']} điểm trở lên",
        },
        {
            'metric': 'Điểm thấp nhất (Min)',
            'part1': p1_stats['min'],
            'part2': p2_stats['min'],
            'total': tot_stats['min'],
            'rate_pct': rate_stats['min'],
            'comment': f"{min_student} có tổng điểm thấp nhất ({tot_stats['min']}đ)" if min_student else "—",
        },
        {
            'metric': 'Điểm cao nhất (Max)',
            'part1': p1_stats['max'],
            'part2': p2_stats['max'],
            'total': tot_stats['max'],
            'rate_pct': rate_stats['max'],
            'comment': f"{max_student} dẫn đầu toàn nhóm ({tot_stats['max']}đ)" if max_student else "—",
        },
        {
            'metric': 'Độ lệch chuẩn (SD)',
            'part1': p1_stats['sd'],
            'part2': p2_stats['sd'],
            'total': tot_stats['sd'],
            'rate_pct': rate_stats['sd'],
            'comment': sd_comment,
        },
    ]

    # =========================================================================
    # BẢNG III: ĐIỂM CHI TIẾT TỪNG CÂU PHẦN II THEO HỌC SINH
    # =========================================================================
    part2_question_headers = []
    for q_idx, q in enumerate(part2_questions, start=1):
        q_cat = resolved_cat_by_qid.get(q.id, q.competency_category or 'PROG_BASIC')
        part2_question_headers.append({
            'question_id': q.id,
            'order_number': q_idx,
            'label': f"Câu {q_idx}",
            'branch': q.branch or 'COMMON',
            'branch_label': _format_branch_label(q.branch or 'COMMON'),
            'competency_category': q_cat,
            'competency_display': cat_display_map.get(q_cat, q.get_competency_category_display()),
        })

    part2_matrix_by_student = []
    for st in student_summaries:
        sid = st['session_id']
        ans_map = answers_by_session.get(sid, {})
        sel_br = st['selected_branch']
        stu_skipped = set(st.get('skipped_branches') or [])
        cells = []
        for q_idx, q in enumerate(part2_questions, start=1):
            q_br = q.branch or 'COMMON'
            if q_br != 'COMMON' and q_br in stu_skipped:
                cells.append({
                    'question_id': q.id,
                    'skipped': True,
                    'score': None,
                    'subitems': None,
                    'subitem_details': [],
                    'correct_items': [],
                    'wrong_items': [],
                    'unanswered_items': [],
                })
            else:
                ans = ans_map.get(q.id)
                sc_val = round(float(ans.score_awarded), 2) if ans else 0.0
                sub_val = int(ans.correct_subitems_count or 0) if ans else 0
                eval_p2 = evaluate_part2_subitems(q, ans)
                cells.append({
                    'question_id': q.id,
                    'skipped': False,
                    'score': sc_val,
                    'subitems': sub_val,
                    'subitem_details': eval_p2['subitems'],
                    'correct_items': eval_p2['correct_items'],
                    'wrong_items': eval_p2['wrong_items'],
                    'unanswered_items': eval_p2['unanswered_items'],
                })
        part2_matrix_by_student.append({
            'student_id': st['student_id'],
            'student_name': st['student_name'],
            'selected_branch': sel_br,
            'cells': cells,
            'total_part2_score': st['p2_score'],
        })

    # =========================================================================
    # BẢNG IV: CHI TIẾT BÀI LÀM & THỐNG KÊ SAI SÓT PHẦN I
    # =========================================================================
    num_students = len(student_summaries)
    part1_details = []
    competency_tracker: Dict[str, Dict[str, Any]] = {}

    def _track_competency(q_obj, is_wrong_flag: bool, wrong_increment: int = 0, total_increment: int = 0, label: str = ''):
        cat = resolved_cat_by_qid.get(q_obj.id, q_obj.competency_category or 'PROG_BASIC')
        if cat not in competency_tracker:
            competency_tracker[cat] = {
                'category': cat,
                'category_display': cat_display_map.get(cat, q_obj.get_competency_category_display()),
                'total_checks': 0,
                'wrong_checks': 0,
                'weak_questions': [],
            }
        competency_tracker[cat]['total_checks'] += total_increment
        competency_tracker[cat]['wrong_checks'] += wrong_increment
        if is_wrong_flag and label and label not in competency_tracker[cat]['weak_questions']:
            competency_tracker[cat]['weak_questions'].append(label)

    for q_idx, q in enumerate(part1_questions, start=1):
        opts = list(q.options.all().order_by('order_index', 'id'))
        correct_opt = next((o for o in opts if o.is_correct), None)
        correct_lbl = (correct_opt.label or '').upper().rstrip('.') if correct_opt else '—'

        choices = []
        wrong_names = []
        correct_cnt = 0
        wrong_cnt = 0

        for st in student_summaries:
            ans = answers_by_session.get(st['session_id'], {}).get(q.id)
            chosen_lbl = '—'
            is_right = False
            if ans:
                if ans.selected_option:
                    chosen_lbl = (ans.selected_option.label or '').upper().rstrip('.')
                elif ans.selected_option_label:
                    chosen_lbl = ans.selected_option_label.upper().rstrip('.')
                is_right = bool(ans.is_correct)

            if is_right:
                correct_cnt += 1
            else:
                wrong_cnt += 1
                wrong_names.append(st['student_name'])

            choices.append({
                'student_id': st['student_id'],
                'student_name': st['student_name'],
                'chosen': chosen_lbl or '—',
                'is_correct': is_right,
            })

        wrong_rate = round((wrong_cnt / num_students) * 100, 1) if num_students > 0 else 0.0
        if wrong_rate >= 75:
            observed_level = 'Rất khó / Dễ bẫy'
        elif wrong_rate >= 50:
            observed_level = 'Khó (Vận dụng)'
        elif wrong_rate >= 25:
            observed_level = 'Trung bình'
        else:
            observed_level = 'Dễ / Vững'

        _track_competency(
            q,
            is_wrong_flag=(wrong_rate >= 50),
            wrong_increment=wrong_cnt,
            total_increment=num_students,
            label=f"P.I - Câu {q_idx} (sai {wrong_rate}%)",
        )

        snippet = (q.content or '').strip().replace('\n', ' ')
        if len(snippet) > 90:
            snippet = snippet[:87] + '...'

        q_cat = resolved_cat_by_qid.get(q.id, q.competency_category or 'PROG_BASIC')
        part1_details.append({
            'question_id': q.id,
            'number': q_idx,
            'content_snippet': snippet,
            'competency_category': q_cat,
            'competency_display': cat_display_map.get(q_cat, q.get_competency_category_display()),
            'difficulty_level': q.difficulty_level,
            'difficulty_display': q.get_difficulty_level_display(),
            'observed_level': observed_level,
            'correct_answer': correct_lbl,
            'choices': choices,
            'correct_count': correct_cnt,
            'wrong_count': wrong_cnt,
            'wrong_rate': wrong_rate,
            'wrong_students': wrong_names,
        })

    # =========================================================================
    # BẢNG V: CHI TIẾT BÀI LÀM & THỐNG KÊ TỪNG Ý PHẦN II
    # =========================================================================
    part2_question_scores = []  # V.A
    part2_subitem_details = []  # V.B

    for q_idx, q in enumerate(part2_questions, start=1):
        opts = list(q.options.all().order_by('order_index', 'id'))
        q_br = q.branch or 'COMMON'

        # V.A row
        sub_keys = []
        for o_idx, opt in enumerate(opts):
            lbl = (opt.label or chr(97 + o_idx)).lower().rstrip('.)')
            sub_keys.append((opt, lbl))

        key_map = {lbl: ('Đ' if opt.is_correct else 'S') for opt, lbl in sub_keys}
        stu_scores_row = []
        for st in student_summaries:
            stu_skipped = set(st.get('skipped_branches') or [])
            if q_br != 'COMMON' and q_br in stu_skipped:
                stu_scores_row.append({
                    'student_id': st['student_id'],
                    'skipped': True,
                    'subitems_correct': None,
                    'score': None,
                    'subitem_details': [],
                    'correct_items': [],
                    'wrong_items': [],
                    'unanswered_items': [],
                })
            else:
                ans = answers_by_session.get(st['session_id'], {}).get(q.id)
                eval_p2 = evaluate_part2_subitems(q, ans)
                stu_scores_row.append({
                    'student_id': st['student_id'],
                    'skipped': False,
                    'subitems_correct': int(ans.correct_subitems_count or 0) if ans else 0,
                    'score': round(float(ans.score_awarded), 2) if ans else 0.0,
                    'subitem_details': eval_p2['subitems'],
                    'correct_items': eval_p2['correct_items'],
                    'wrong_items': eval_p2['wrong_items'],
                    'unanswered_items': eval_p2['unanswered_items'],
                })

        q_cat = resolved_cat_by_qid.get(q.id, q.competency_category or 'PROG_BASIC')
        part2_question_scores.append({
            'question_id': q.id,
            'number': q_idx,
            'label': f"Câu {q_idx}",
            'branch': q_br,
            'branch_label': _format_branch_label(q_br),
            'competency_display': cat_display_map.get(q_cat, q.get_competency_category_display()),
            'key_a': key_map.get('a', '—'),
            'key_b': key_map.get('b', '—'),
            'key_c': key_map.get('c', '—'),
            'key_d': key_map.get('d', '—'),
            'student_results': stu_scores_row,
        })

        # V.B rows (từng ý a, b, c, d)
        q_wrong_subitems_total = 0
        q_checked_subitems_total = 0
        for opt, lbl in sub_keys:
            expected_bool = bool(opt.is_correct)
            expected_txt = 'Đ' if expected_bool else 'S'

            sub_choices = []
            c_cnt = 0
            w_cnt = 0
            active_stu_cnt = 0
            wrong_stu_names = []

            for st in student_summaries:
                stu_skipped = set(st.get('skipped_branches') or [])
                if q_br != 'COMMON' and q_br in stu_skipped:
                    sub_choices.append({
                        'student_id': st['student_id'],
                        'skipped': True,
                        'chosen': '—',
                        'is_correct': None,
                    })
                    continue

                active_stu_cnt += 1
                ans = answers_by_session.get(st['session_id'], {}).get(q.id)
                user_sub = (ans.part2_answers or {}) if ans else {}
                opt_id_str = str(opt.id)
                val = None
                if opt_id_str in user_sub and user_sub[opt_id_str] is not None:
                    val = bool(user_sub[opt_id_str])
                elif lbl in user_sub and user_sub[lbl] is not None:
                    val = bool(user_sub[lbl])

                if val is None:
                    chosen_txt = '—'
                    is_ok = False
                else:
                    chosen_txt = 'Đ' if val else 'S'
                    is_ok = (val == expected_bool)

                if is_ok:
                    c_cnt += 1
                else:
                    w_cnt += 1
                    wrong_stu_names.append(st['student_name'])

                sub_choices.append({
                    'student_id': st['student_id'],
                    'skipped': False,
                    'chosen': chosen_txt,
                    'is_correct': is_ok,
                })

            q_wrong_subitems_total += w_cnt
            q_checked_subitems_total += active_stu_cnt
            w_rate = round((w_cnt / active_stu_cnt) * 100, 1) if active_stu_cnt > 0 else 0.0

            part2_subitem_details.append({
                'question_id': q.id,
                'question_number': q_idx,
                'question_label': f"Câu {q_idx}",
                'branch': q_br,
                'branch_label': _format_branch_label(q_br),
                'sub_label': f"Ý {lbl})",
                'correct_answer': expected_txt,
                'active_students': active_stu_cnt,
                'choices': sub_choices,
                'correct_count': c_cnt,
                'wrong_count': w_cnt,
                'wrong_rate': w_rate,
                'wrong_students': wrong_stu_names,
            })

        q_wrong_pct = round((q_wrong_subitems_total / q_checked_subitems_total) * 100, 1) if q_checked_subitems_total > 0 else 0.0
        _track_competency(
            q,
            is_wrong_flag=(q_wrong_pct >= 35),
            wrong_increment=q_wrong_subitems_total,
            total_increment=q_checked_subitems_total,
            label=f"P.II - Câu {q_idx} ({_format_branch_label(q_br)}, sai {q_wrong_pct}% ý)",
        )

    # =========================================================================
    # BẢNG VI: TỔNG HỢP CHỦ ĐỀ KIẾN THỨC CẦN BỔ SUNG
    # =========================================================================
    knowledge_gaps = []
    for cat_data in competency_tracker.values():
        tot_c = cat_data['total_checks']
        err_c = cat_data['wrong_checks']
        err_rate = round((err_c / tot_c) * 100, 1) if tot_c > 0 else 0.0
        acc_rate = round(100.0 - err_rate, 1) if tot_c > 0 else 0.0
        if err_rate >= 50:
            priority = 'CAO'
            recommendation = 'Ưu tiên dạy lại lý thuyết trọng tâm và luyện bộ câu hỏi phân hóa dạng này.'
        elif err_rate >= 30:
            priority = 'TRUNG BÌNH'
            recommendation = 'Cần bổ sung bài tập củng cố và rà soát các lỗi bẫy thường gặp.'
        else:
            priority = 'ỔN ĐỊNH'
            recommendation = 'Nhóm nắm khá vững; duy trì luyện đề nâng cao tốc độ.'

        knowledge_gaps.append({
            'category': cat_data['category'],
            'category_display': cat_data['category_display'],
            'total_checks': tot_c,
            'wrong_checks': err_c,
            'error_rate': err_rate,
            'accuracy_rate': acc_rate,
            'priority': priority,
            'weak_questions': cat_data['weak_questions'],
            'recommendation': recommendation,
        })

    knowledge_gaps.sort(key=lambda x: x['error_rate'], reverse=True)

    return {
        'exam_id': exam.id,
        'exam_title': exam.title,
        'selected_class': req_class_clean or 'ALL',
        'selected_school': req_school_clean or 'ALL',
        'available_schools': sorted(list(available_schools_set)),
        'available_classes': sorted(list(available_classes_set)),
        'student_count': num_students,
        'award_scope': (award_scope or 'ALL').upper(),
        'award_config': award_meta['award_config'],
        'award_summary': award_meta['award_summary'],
        'school_medal_tally': award_meta['school_medal_tally'],
        'scoring_rule_text': (
            f"Quy chế chấm: Phần I ({p1_total_q} câu = {p1_max_points:.1f}đ) | "
            f"Phần II ({expected_p2_questions_per_student} câu thi = {p2_max_points:.1f}đ; "
            f"lũy tiến: {rule_summary}) | Tổng thang điểm: {total_max_points:.1f}đ"
        ),
        'max_scales': {
            'part1': p1_max_points,
            'part2': p2_max_points,
            'total': total_max_points,
            'p1_questions': p1_total_q,
            'p2_subitems': expected_p2_subitems,
        },
        'student_summaries': student_summaries,
        'descriptive_stats': descriptive_stats,
        'part2_question_headers': part2_question_headers,
        'part2_matrix_by_student': part2_matrix_by_student,
        'part1_details': part1_details,
        'part2_question_scores': part2_question_scores,
        'part2_subitem_details': part2_subitem_details,
        'knowledge_gaps': knowledge_gaps,
    }


def generate_hsg_excel(report_data: Dict[str, Any]) -> io.BytesIO:
    """
    Xuất Báo cáo Thống kê Đội tuyển HSG ra file Excel (.xlsx) nhiều sheet chuyên nghiệp,
    có tô màu ô sai sót, công thức thống kê động và sheet tổng hợp chủ đề cần bổ trợ.
    """
    wb = openpyxl.Workbook()

    # Palette & Styles
    font_title = Font(name='Times New Roman', size=14, bold=True, color='1E3A8A')
    font_subtitle = Font(name='Times New Roman', size=10, italic=True, color='334155')
    font_section = Font(name='Times New Roman', size=11, bold=True, color='0F172A')
    font_header = Font(name='Times New Roman', size=10, bold=True, color='FFFFFF')
    font_body = Font(name='Times New Roman', size=10, color='0F172A')
    font_bold = Font(name='Times New Roman', size=10, bold=True, color='0F172A')
    font_wrong = Font(name='Times New Roman', size=10, bold=True, color='991B1B')
    font_right = Font(name='Times New Roman', size=10, bold=True, color='166534')
    font_muted = Font(name='Times New Roman', size=10, italic=True, color='64748B')

    fill_header = PatternFill('solid', fgColor='1E3A8A')
    fill_subheader = PatternFill('solid', fgColor='334155')
    fill_section = PatternFill('solid', fgColor='E2E8F0')
    fill_zebra = PatternFill('solid', fgColor='F8FAFC')
    fill_wrong = PatternFill('solid', fgColor='FEE2E2')
    fill_right = PatternFill('solid', fgColor='DCFCE7')
    fill_skipped = PatternFill('solid', fgColor='F1F5F9')
    fill_summary = PatternFill('solid', fgColor='EFF6FF')

    thin_side = Side(style='thin', color='CBD5E1')
    border_cell = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    align_center = Alignment(horizontal='center', vertical='center', wrap_text=True)
    align_left = Alignment(horizontal='left', vertical='center', wrap_text=True)
    align_right = Alignment(horizontal='right', vertical='center', wrap_text=True)

    students = report_data['student_summaries']
    n_stu = len(students)
    max_scales = report_data['max_scales']

    def _style_range(ws, min_row, max_row, min_col, max_col, font=font_body, fill=None, border=border_cell, alignment=align_center):
        for r in range(min_row, max_row + 1):
            for c in range(min_col, max_col + 1):
                cell = ws.cell(row=r, column=c)
                if font:
                    cell.font = font
                if fill:
                    cell.fill = fill
                if border:
                    cell.border = border
                if alignment:
                    cell.alignment = alignment

    # =========================================================================
    # SHEET 1: TỔNG HỢP & THỐNG KÊ MÔ TẢ
    # =========================================================================
    ws1 = wb.active
    ws1.title = '1. Tong hop & Mo ta'

    # Section I (19 columns: STT, SBD, Học sinh, Trường, Lớp, P1 đúng, P1 sai, Tỷ lệ P1, Điểm P1, Tổng ý P2, Điểm P2, TỔNG, Hạng cụm, Hạng trường, Giải thưởng, P2 Chung, P2 CS, P2 ICT, Kết luận, Ghi chú => 20 cols)
    ws1.merge_cells('A1:T1')
    ws1['A1'] = f"BÁO CÁO THỐNG KÊ KẾT QUẢ KIỂM TRA HSG - {report_data['exam_title'].upper()}"
    ws1['A1'].font = font_title
    ws1['A1'].alignment = align_left

    ws1.merge_cells('A2:T2')
    ws1['A2'] = report_data['scoring_rule_text']
    ws1['A2'].font = font_subtitle
    ws1['A2'].alignment = align_left

    r_cur = 4
    ws1.merge_cells(f'A{r_cur}:T{r_cur}')
    ws1[f'A{r_cur}'] = 'I. BẢNG TỔNG HỢP ĐIỂM CHI TIẾT, XẾP HẠNG & XÉT GIẢI THEO HỌC SINH'
    ws1[f'A{r_cur}'].font = font_section
    ws1[f'A{r_cur}'].fill = fill_section

    def _fmt_hsg_branch(br_obj: Optional[Dict[str, Any]]) -> str:
        if not br_obj:
            return '—'
        st_code = br_obj.get('status')
        if st_code == 'NO_QUESTIONS':
            return '—'
        if st_code == 'NOT_SELECTED':
            return 'Không chọn'
        if st_code == 'SKIPPED':
            return 'Không làm (0đ)'
        return f"{br_obj['score']:.2f}đ ({br_obj['full_correct_questions']}/{br_obj['total_questions']} câu, {br_obj['correct_subitems']}/{br_obj['total_subitems']} ý)"

    r_cur += 1
    headers_i = [
        'STT', 'SBD', 'Học sinh', 'Trường', 'Lớp',
        f"Số câu đúng P.I\n(trên {max_scales['p1_questions']})",
        'Số câu sai P.I', 'Tỷ lệ đúng P.I (%)',
        f"Điểm Phần I\n(Tối đa {max_scales['part1']}đ)",
        f"Tổng ý đúng P.II\n(trên {max_scales['p2_subitems']} ý)",
        f"Điểm Phần II\n(Tối đa {max_scales['part2']}đ)",
        f"TỔNG ĐIỂM\n(Thang {max_scales['total']}đ)",
        'Hạng cụm',
        'Hạng trường',
        'Giải thưởng',
        'P.II Chung',
        'P.II CS',
        'P.II ICT',
        'Kết luận tính điểm',
        'Ghi chú đánh giá'
    ]
    for col_idx, h in enumerate(headers_i, start=1):
        c = ws1.cell(row=r_cur, column=col_idx, value=h)
        c.font = font_header
        c.fill = fill_header
        c.alignment = align_center
        c.border = border_cell
    ws1.row_dimensions[r_cur].height = 30

    stu_start_row = r_cur + 1
    for st in students:
        r_cur += 1
        cm = st.get('p2_common') or {}
        cm_txt = f"{cm.get('score', 0):.2f}đ ({cm.get('full_correct_questions', 0)}/{cm.get('total_questions', 0)} câu, {cm.get('correct_subitems', 0)}/{cm.get('total_subitems', 0)} ý)" if cm.get('total_questions', 0) > 0 else '—'
        eff_br = st.get('effective_branch') or st.get('selected_branch')
        eff_lbl = 'P.I + Chung + CS' if eff_br == 'CS' else ('P.I + Chung + ICT' if eff_br == 'ICT' else 'P.I + Chung (Bỏ CS/ICT)')
        row_vals = [
            st['stt'],
            st.get('student_code') or st.get('username') or '',
            st['student_name'],
            st.get('school_name') or '',
            st.get('class_name') or '',
            st['p1_correct'],
            st['p1_wrong'],
            st['p1_rate'],
            st['p1_score'],
            st['p2_correct_subitems'],
            st['p2_score'],
            f"=I{r_cur}+K{r_cur}" if n_stu > 0 else st['total_score'],
            st.get('rank_overall', st['rank']),
            st.get('rank_in_school', st['rank']),
            st.get('award_label', '—'),
            cm_txt,
            _fmt_hsg_branch(st.get('p2_cs')),
            _fmt_hsg_branch(st.get('p2_ict')),
            eff_lbl,
            st['note'],
        ]
        for col_idx, val in enumerate(row_vals, start=1):
            c = ws1.cell(row=r_cur, column=col_idx, value=val)
            c.font = font_bold if col_idx in (3, 12, 13, 15) else font_body
            c.border = border_cell
            c.alignment = align_left if col_idx in (3, 4, 20) else align_center
            if st['stt'] % 2 == 0:
                c.fill = fill_zebra
            if col_idx in (9, 11, 12):
                c.number_format = '0.00'
            if col_idx == 15 and st.get('award_code') == 'FIRST':
                c.fill = PatternFill('solid', fgColor='FEF3C7')

    stu_end_row = r_cur
    if n_stu > 0:
        r_cur += 1
        ws1.cell(row=r_cur, column=1, value='TB').alignment = align_center
        ws1.cell(row=r_cur, column=3, value='Trung bình nhóm').alignment = align_left
        ws1.cell(row=r_cur, column=6, value=f"=AVERAGE(F{stu_start_row}:F{stu_end_row})")
        ws1.cell(row=r_cur, column=7, value=f"=AVERAGE(G{stu_start_row}:G{stu_end_row})")
        ws1.cell(row=r_cur, column=8, value=f"=AVERAGE(H{stu_start_row}:H{stu_end_row})")
        ws1.cell(row=r_cur, column=9, value=f"=AVERAGE(I{stu_start_row}:I{stu_end_row})")
        ws1.cell(row=r_cur, column=10, value=f"=AVERAGE(J{stu_start_row}:J{stu_end_row})")
        ws1.cell(row=r_cur, column=11, value=f"=AVERAGE(K{stu_start_row}:K{stu_end_row})")
        ws1.cell(row=r_cur, column=12, value=f"=AVERAGE(L{stu_start_row}:L{stu_end_row})")
        for ci_dash in (2, 4, 5, 13, 14, 15, 16, 17, 18, 19):
            ws1.cell(row=r_cur, column=ci_dash, value='—')
        ws1.cell(row=r_cur, column=20, value=report_data['descriptive_stats'][4]['comment'])
        _style_range(ws1, r_cur, r_cur, 1, 20, font=font_bold, fill=fill_summary)
        ws1.cell(row=r_cur, column=3).alignment = align_left
        ws1.cell(row=r_cur, column=20).alignment = align_left
        for col_f in (6, 7, 8, 9, 10, 11, 12):
            ws1.cell(row=r_cur, column=col_f).number_format = '0.00'

    # Section II: Descriptive Stats
    r_cur += 2
    ws1.merge_cells(f'A{r_cur}:F{r_cur}')
    ws1[f'A{r_cur}'] = 'II. CÁC THAM SỐ THỐNG KÊ MÔ TẢ CỦA NHÓM'
    ws1[f'A{r_cur}'].font = font_section
    ws1[f'A{r_cur}'].fill = fill_section

    r_cur += 1
    headers_ii = [
        'Chỉ tiêu thống kê',
        f"Điểm Phần I\n(Thang {max_scales['part1']})",
        f"Điểm Phần II\n(Thang {max_scales['part2']})",
        f"Tổng điểm\n(Thang {max_scales['total']})",
        'Tỷ lệ đạt (%)',
        'Nhận định chuyên môn'
    ]
    for col_idx, h in enumerate(headers_ii, start=1):
        c = ws1.cell(row=r_cur, column=col_idx, value=h)
        c.font = font_header
        c.fill = fill_subheader
        c.alignment = align_center
        c.border = border_cell
    ws1.row_dimensions[r_cur].height = 28

    excel_funcs = ['AVERAGE', 'MEDIAN', 'MIN', 'MAX', 'STDEV.S']
    for idx_stat, stat in enumerate(report_data['descriptive_stats']):
        r_cur += 1
        fn = excel_funcs[idx_stat]
        use_formula = n_stu > 1 or (n_stu == 1 and fn != 'STDEV.S')
        vals_ii = [
            stat['metric'],
            f"={fn}(I{stu_start_row}:I{stu_end_row})" if use_formula else stat['part1'],
            f"={fn}(K{stu_start_row}:K{stu_end_row})" if use_formula else stat['part2'],
            f"={fn}(L{stu_start_row}:L{stu_end_row})" if use_formula else stat['total'],
            f"=ROUND((D{r_cur}/{max_scales['total']})*100,1)" if (max_scales['total'] > 0 and fn != 'STDEV.S') else stat['rate_pct'],
            stat['comment'],
        ]
        for col_idx, val in enumerate(vals_ii, start=1):
            c = ws1.cell(row=r_cur, column=col_idx, value=val)
            c.font = font_bold if col_idx == 1 else font_body
            c.border = border_cell
            c.alignment = align_left if col_idx in (1, 6) else align_center
            if col_idx in (2, 3, 4):
                c.number_format = '0.00'

    # Section III: Part II matrix per student
    if report_data['part2_question_headers']:
        r_cur += 2
        p2_cols = len(report_data['part2_question_headers'])
        last_col_letter = get_column_letter(p2_cols + 2)
        ws1.merge_cells(f'A{r_cur}:{last_col_letter}{r_cur}')
        ws1[f'A{r_cur}'] = 'III. BẢNG ĐIỂM CHI TIẾT TỪNG CÂU PHẦN II THEO HỌC SINH'
        ws1[f'A{r_cur}'].font = font_section
        ws1[f'A{r_cur}'].fill = fill_section

        r_cur += 1
        c0 = ws1.cell(row=r_cur, column=1, value='Học sinh')
        c0.font = font_header; c0.fill = fill_header; c0.alignment = align_center; c0.border = border_cell
        for idx_q, qh in enumerate(report_data['part2_question_headers'], start=2):
            c = ws1.cell(row=r_cur, column=idx_q, value=f"{qh['label']}\n({qh['branch_label']})")
            c.font = font_header; c.fill = fill_header; c.alignment = align_center; c.border = border_cell
        ctot = ws1.cell(row=r_cur, column=p2_cols + 2, value='Tổng điểm P.II')
        ctot.font = font_header; ctot.fill = fill_header; ctot.alignment = align_center; ctot.border = border_cell
        ws1.row_dimensions[r_cur].height = 28

        for row_stu in report_data['part2_matrix_by_student']:
            r_cur += 1
            cn = ws1.cell(row=r_cur, column=1, value=row_stu['student_name'])
            cn.font = font_bold; cn.border = border_cell; cn.alignment = align_left
            for idx_cell, cell_info in enumerate(row_stu['cells'], start=2):
                c = ws1.cell(row=r_cur, column=idx_cell)
                c.border = border_cell
                c.alignment = align_center
                if cell_info['skipped']:
                    c.value = 'Không thi'
                    c.font = font_muted
                    c.fill = fill_skipped
                else:
                    c.value = cell_info['score']
                    c.font = font_bold if cell_info['score'] >= 1.6 else font_body
                    c.number_format = '0.00'
                    if cell_info['score'] >= 1.6:
                        c.fill = fill_right
            ct = ws1.cell(row=r_cur, column=p2_cols + 2, value=row_stu['total_part2_score'])
            ct.font = font_bold; ct.border = border_cell; ct.alignment = align_center; ct.number_format = '0.00'

    # Auto-fit Sheet 1 widths
    col_widths_1 = {
        1: 7, 2: 14, 3: 24, 4: 26, 5: 13,
        6: 14, 7: 12, 8: 14, 9: 14, 10: 15,
        11: 14, 12: 14, 13: 11, 14: 12, 15: 16,
        16: 22, 17: 22, 18: 22, 19: 22, 20: 46,
    }
    for col_i, w in col_widths_1.items():
        ws1.column_dimensions[get_column_letter(col_i)].width = w

    # =========================================================================
    # SHEET 2: CHI TIẾT PHẦN I
    # =========================================================================
    ws2 = wb.create_sheet('2. Chi tiet Phan I')
    total_cols_s2 = 2 + n_stu + 5
    ws2.merge_cells(f'A1:{get_column_letter(total_cols_s2)}1')
    ws2['A1'] = f"CHI TIẾT BÀI LÀM VÀ THỐNG KÊ SAI SÓT PHẦN I ({max_scales['p1_questions']} CÂU TRẮC NGHIỆM)"
    ws2['A1'].font = font_title

    ws2.merge_cells(f'A2:{get_column_letter(total_cols_s2)}2')
    ws2['A2'] = 'Ô tô màu đỏ nhạt là phương án học sinh chọn sai.'
    ws2['A2'].font = font_subtitle

    headers_s2 = ['Câu', 'Đáp án chuẩn'] + [st['student_name'] for st in students] + [
        'Số HS đúng', 'Số HS sai', 'Tỷ lệ sai (%)', 'Mức độ / Chuyên đề', 'Danh sách HS làm sai'
    ]
    r_s2 = 4
    for col_idx, h in enumerate(headers_s2, start=1):
        c = ws2.cell(row=r_s2, column=col_idx, value=h)
        c.font = font_header; c.fill = fill_header; c.alignment = align_center; c.border = border_cell
    ws2.row_dimensions[r_s2].height = 28

    for q_row in report_data['part1_details']:
        r_s2 += 1
        c_num = ws2.cell(row=r_s2, column=1, value=q_row['number'])
        c_key = ws2.cell(row=r_s2, column=2, value=q_row['correct_answer'])
        c_num.font = font_bold; c_num.alignment = align_center; c_num.border = border_cell
        c_key.font = font_bold; c_key.alignment = align_center; c_key.border = border_cell; c_key.fill = fill_summary

        for s_idx, ch in enumerate(q_row['choices'], start=3):
            c = ws2.cell(row=r_s2, column=s_idx, value=ch['chosen'])
            c.alignment = align_center
            c.border = border_cell
            if ch['is_correct']:
                c.font = font_body
            else:
                c.font = font_wrong
                c.fill = fill_wrong

        base_stat_col = 3 + n_stu
        c_ok = ws2.cell(row=r_s2, column=base_stat_col, value=q_row['correct_count'])
        c_err = ws2.cell(row=r_s2, column=base_stat_col + 1, value=q_row['wrong_count'])
        c_rate = ws2.cell(row=r_s2, column=base_stat_col + 2, value=q_row['wrong_rate'])
        c_lvl = ws2.cell(row=r_s2, column=base_stat_col + 3, value=f"{q_row['observed_level']} ({q_row['competency_display']})")
        c_who = ws2.cell(row=r_s2, column=base_stat_col + 4, value=', '.join(q_row['wrong_students']) or 'Không có')

        for sc_cell in (c_ok, c_err, c_rate):
            sc_cell.font = font_body; sc_cell.alignment = align_center; sc_cell.border = border_cell
        c_lvl.font = font_body; c_lvl.alignment = align_left; c_lvl.border = border_cell
        c_who.font = font_wrong if q_row['wrong_students'] else font_muted
        c_who.alignment = align_left; c_who.border = border_cell

    ws2.column_dimensions['A'].width = 8
    ws2.column_dimensions['B'].width = 14
    for i in range(n_stu):
        ws2.column_dimensions[get_column_letter(3 + i)].width = 14
    ws2.column_dimensions[get_column_letter(3 + n_stu)].width = 12
    ws2.column_dimensions[get_column_letter(4 + n_stu)].width = 12
    ws2.column_dimensions[get_column_letter(5 + n_stu)].width = 13
    ws2.column_dimensions[get_column_letter(6 + n_stu)].width = 30
    ws2.column_dimensions[get_column_letter(7 + n_stu)].width = 32

    # =========================================================================
    # SHEET 3: CHI TIẾT PHẦN II
    # =========================================================================
    ws3 = wb.create_sheet('3. Chi tiet Phan II')
    cols_va = 6 + n_stu * 2
    ws3.merge_cells(f'A1:{get_column_letter(max(cols_va, 10))}1')
    ws3['A1'] = 'CHI TIẾT BÀI LÀM VÀ THỐNG KÊ TỪNG Ý PHẦN II (TRẮC NGHIỆM ĐÚNG / SAI)'
    ws3['A1'].font = font_title

    ws3['A3'] = 'A. BẢNG CHẤM SỐ Ý ĐÚNG VÀ ĐIỂM SỐ TỪNG CÂU PHẦN II THEO HỌC SINH'
    ws3['A3'].font = font_section

    headers_va = ['Câu', 'Phân ban', 'ĐA a)', 'ĐA b)', 'ĐA c)', 'ĐA d)']
    for st in students:
        headers_va.append(f"{st['student_name']}\n(Ý đúng)")
        headers_va.append(f"{st['student_name']}\n(Điểm)")

    r_s3 = 4
    for col_idx, h in enumerate(headers_va, start=1):
        c = ws3.cell(row=r_s3, column=col_idx, value=h)
        c.font = font_header; c.fill = fill_header; c.alignment = align_center; c.border = border_cell
    ws3.row_dimensions[r_s3].height = 28

    for q_va in report_data['part2_question_scores']:
        r_s3 += 1
        base_vals = [q_va['label'], q_va['branch_label'], q_va['key_a'], q_va['key_b'], q_va['key_c'], q_va['key_d']]
        for col_idx, val in enumerate(base_vals, start=1):
            c = ws3.cell(row=r_s3, column=col_idx, value=val)
            c.font = font_bold if col_idx == 1 else font_body
            c.alignment = align_left if col_idx == 2 else align_center
            c.border = border_cell

        for s_idx, sr in enumerate(q_va['student_results']):
            c_sub = ws3.cell(row=r_s3, column=7 + s_idx * 2)
            c_pts = ws3.cell(row=r_s3, column=8 + s_idx * 2)
            c_sub.border = border_cell; c_pts.border = border_cell
            c_sub.alignment = align_center; c_pts.alignment = align_center
            if sr['skipped']:
                c_sub.value = '—'; c_pts.value = 'Không thi'
                c_sub.font = font_muted; c_pts.font = font_muted
                c_sub.fill = fill_skipped; c_pts.fill = fill_skipped
            else:
                c_sub.value = sr['subitems_correct']
                c_pts.value = sr['score']
                c_pts.number_format = '0.00'
                c_sub.font = font_body
                c_pts.font = font_bold if sr['score'] >= 1.6 else font_body
                if sr['score'] >= 1.6:
                    c_pts.fill = fill_right

    # V.B: Chi tiết từng ý a, b, c, d
    r_s3 += 2
    ws3.cell(row=r_s3, column=1, value='B. THỐNG KÊ CHI TIẾT TỪNG Ý (a, b, c, d) PHẦN II VÀ DANH SÁCH HỌC SINH LÀM SAI').font = font_section
    r_s3 += 1
    headers_vb = ['Câu', 'Ý', 'Đáp án chuẩn'] + [st['student_name'] for st in students] + [
        'Số HS đúng', 'Số HS sai', 'Tỷ lệ sai (%)', 'Danh sách HS làm sai'
    ]
    for col_idx, h in enumerate(headers_vb, start=1):
        c = ws3.cell(row=r_s3, column=col_idx, value=h)
        c.font = font_header; c.fill = fill_subheader; c.alignment = align_center; c.border = border_cell
    ws3.row_dimensions[r_s3].height = 26

    for sub_row in report_data['part2_subitem_details']:
        r_s3 += 1
        ws3.cell(row=r_s3, column=1, value=sub_row['question_label']).alignment = align_center
        ws3.cell(row=r_s3, column=2, value=sub_row['sub_label']).alignment = align_center
        ws3.cell(row=r_s3, column=3, value=sub_row['correct_answer']).alignment = align_center
        for ci in (1, 2, 3):
            ws3.cell(row=r_s3, column=ci).font = font_bold if ci in (1, 3) else font_body
            ws3.cell(row=r_s3, column=ci).border = border_cell
        ws3.cell(row=r_s3, column=3).fill = fill_summary

        for s_idx, ch in enumerate(sub_row['choices'], start=4):
            c = ws3.cell(row=r_s3, column=s_idx, value=ch['chosen'])
            c.alignment = align_center; c.border = border_cell
            if ch['skipped']:
                c.font = font_muted; c.fill = fill_skipped
            elif ch['is_correct']:
                c.font = font_body
            else:
                c.font = font_wrong; c.fill = fill_wrong

        b_col = 4 + n_stu
        if sub_row['active_students'] == 0:
            ws3.cell(row=r_s3, column=b_col, value='—').alignment = align_center
            ws3.cell(row=r_s3, column=b_col + 1, value='—').alignment = align_center
            ws3.cell(row=r_s3, column=b_col + 2, value='—').alignment = align_center
            ws3.cell(row=r_s3, column=b_col + 3, value=f"Bỏ trống ({sub_row['branch_label']})").alignment = align_left
            for ci in range(b_col, b_col + 4):
                ws3.cell(row=r_s3, column=ci).font = font_muted
                ws3.cell(row=r_s3, column=ci).fill = fill_skipped
                ws3.cell(row=r_s3, column=ci).border = border_cell
        else:
            ws3.cell(row=r_s3, column=b_col, value=sub_row['correct_count']).alignment = align_center
            ws3.cell(row=r_s3, column=b_col + 1, value=sub_row['wrong_count']).alignment = align_center
            ws3.cell(row=r_s3, column=b_col + 2, value=sub_row['wrong_rate']).alignment = align_center
            ws3.cell(row=r_s3, column=b_col + 3, value=', '.join(sub_row['wrong_students']) or 'Không có').alignment = align_left
            for ci in range(b_col, b_col + 3):
                ws3.cell(row=r_s3, column=ci).font = font_body
                ws3.cell(row=r_s3, column=ci).border = border_cell
            c_last = ws3.cell(row=r_s3, column=b_col + 3)
            c_last.font = font_wrong if sub_row['wrong_students'] else font_muted
            c_last.border = border_cell

    for i in range(1, max(cols_va, 4 + n_stu + 4) + 1):
        ws3.column_dimensions[get_column_letter(i)].width = 16 if i != 2 else 18
    ws3.column_dimensions[get_column_letter(4 + n_stu + 3)].width = 34

    # =========================================================================
    # SHEET 4: CHỦ ĐỀ KIẾN THỨC CẦN BỔ SUNG
    # =========================================================================
    ws4 = wb.create_sheet('4. Bo tro kien thuc')
    ws4.merge_cells('A1:F1')
    ws4['A1'] = 'PHÂN TÍCH LỖ HỔNG KIẾN THỨC THEO CHUYÊN ĐỀ & ĐỀ XUẤT BỔ TRỢ HSG'
    ws4['A1'].font = font_title

    headers_s4 = ['Chuyên đề / Năng lực', 'Tổng lượt kiểm tra', 'Số lượt sai', 'Tỷ lệ sai (%)', 'Mức ưu tiên', 'Câu hỏi sai nhiều & Khuyến nghị']
    for col_idx, h in enumerate(headers_s4, start=1):
        c = ws4.cell(row=3, column=col_idx, value=h)
        c.font = font_header; c.fill = fill_header; c.alignment = align_center; c.border = border_cell
    ws4.row_dimensions[3].height = 26

    for idx_g, g in enumerate(report_data['knowledge_gaps'], start=4):
        weak_txt = '; '.join(g['weak_questions'])
        rec_full = f"{g['recommendation']}" + (f"\n(Các câu cần chữa kỹ: {weak_txt})" if weak_txt else "")
        vals_4 = [g['category_display'], g['total_checks'], g['wrong_checks'], g['error_rate'], g['priority'], rec_full]
        for col_idx, val in enumerate(vals_4, start=1):
            c = ws4.cell(row=idx_g, column=col_idx, value=val)
            c.border = border_cell
            c.alignment = align_left if col_idx in (1, 6) else align_center
            c.font = font_wrong if (col_idx == 5 and g['priority'] == 'CAO') else (font_bold if col_idx in (1, 5) else font_body)
            if col_idx == 5 and g['priority'] == 'CAO':
                c.fill = fill_wrong

    for col_i, w in {1: 32, 2: 18, 3: 14, 4: 15, 5: 15, 6: 54}.items():
        ws4.column_dimensions[get_column_letter(col_i)].width = w

    # =========================================================================
    # SHEET 5: XÉT GIẢI TÙY CHỈNH % & TỔNG SẮP LIÊN TRƯỜNG
    # =========================================================================
    ws5 = wb.create_sheet('5. Xet giai & Truong')
    ws5.merge_cells('A1:J1')
    ws5['A1'] = f"CƠ CẤU XÉT GIẢI HSG & BẢNG TỔNG SẮP GIẢI THƯỞNG THEO TRƯỜNG - {report_data['exam_title'].upper()}"
    ws5['A1'].font = font_title
    ws5['A1'].alignment = align_left

    acfg = report_data.get('award_config') or DEFAULT_AWARD_CONFIG
    asum = report_data.get('award_summary') or {}
    ws5.merge_cells('A2:J2')
    ws5['A2'] = (
        f"Tỷ lệ cấu hình: Nhất {acfg.get('pct_first', 0)}% | Nhì {acfg.get('pct_second', 0)}% | "
        f"Ba {acfg.get('pct_third', 0)}% | Khuyến khích {acfg.get('pct_honorable', 0)}% "
        f"(Tổng cấu hình: {asum.get('total_award_pct_config', 0)}% | Thực tế đạt giải: {asum.get('total_awards', 0)}/{asum.get('total_candidates', 0)} = {asum.get('total_award_pct_actual', 0)}% | "
        f"Điểm sàn: {acfg.get('min_score', 0)}đ)"
    )
    ws5['A2'].font = font_subtitle
    ws5['A2'].alignment = align_left

    headers_s5 = ['Hạng đoàn', 'Trường THPT', 'Số TS dự thi', 'Điểm TB', 'Điểm cao nhất', 'Giải Nhất', 'Giải Nhì', 'Giải Ba', 'Khuyến khích', 'Tổng giải (Tỷ lệ %)']
    for col_idx, h in enumerate(headers_s5, start=1):
        c = ws5.cell(row=4, column=col_idx, value=h)
        c.font = font_header; c.fill = fill_header; c.alignment = align_center; c.border = border_cell
    ws5.row_dimensions[4].height = 28

    for idx_sc, sc_row in enumerate(report_data.get('school_medal_tally') or [], start=1):
        r5 = 4 + idx_sc
        vals_5 = [
            idx_sc,
            sc_row['school_name'],
            sc_row['student_count'],
            sc_row['avg_score'],
            sc_row['highest_score'],
            sc_row['first_count'],
            sc_row['second_count'],
            sc_row['third_count'],
            sc_row['honorable_count'],
            f"{sc_row['total_awards']} ({sc_row['award_rate']}%)",
        ]
        for col_idx, val in enumerate(vals_5, start=1):
            c = ws5.cell(row=r5, column=col_idx, value=val)
            c.border = border_cell
            c.font = font_bold if col_idx in (1, 2, 10) else font_body
            c.alignment = align_left if col_idx == 2 else align_center
            if idx_sc % 2 == 0:
                c.fill = fill_zebra
            if col_idx in (4, 5):
                c.number_format = '0.00'

    for col_i, w in {1: 11, 2: 34, 3: 14, 4: 12, 5: 14, 6: 12, 7: 12, 8: 12, 9: 14, 10: 20}.items():
        ws5.column_dimensions[get_column_letter(col_i)].width = w

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return buffer
