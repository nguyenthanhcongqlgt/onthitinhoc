import io
import docx
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT

def generate_exam_docx_template() -> io.BytesIO:
    """
    Generates a standardized Microsoft Word (.docx) exam template for Teachers of THPT Quất Lâm.
    Demonstrates:
    - Part I (30 or 24 questions) with Red Font / Asterisk * on correct options (A. B. C. D.)
    - Part II Section A (Phần chung cho tất cả thí sinh: a) b) c) d))
    - Part II Section B (Phần riêng CS / ICT)
    - Answer Key Table at the bottom
    """
    doc = docx.Document()

    # Style configuration
    style = doc.styles['Normal']
    font = style.font
    font.name = 'Times New Roman'
    font.size = Pt(12)

    # Document Header
    p_school = doc.add_paragraph()
    p_school.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_school = p_school.add_run("TRƯỜNG THPT QUẤT LÂM\n")
    r_school.bold = True
    r_school.font.size = Pt(13)

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_title = p_title.add_run("ĐỀ KIỂM TRA HỌC SINH GIỎI MÔN TIN HỌC\n")
    r_title.bold = True
    r_title.font.size = Pt(14)
    r_title.font.color.rgb = RGBColor(20, 73, 225)

    # Metadata Header Tags
    p_meta = doc.add_paragraph()
    p_meta.add_run("[DE_THI] ĐỀ KIỂM TRA HỌC SINH GIỎI MÔN TIN HỌC\n").bold = True
    p_meta.add_run("[THOI_GIAN] 60\n").bold = True
    p_meta.add_run("[MA_TRAN] HSG_QUAT_LAM\n\n").bold = True

    # =========================================================================
    # SECTION 1: PHẦN I
    # =========================================================================
    p_p1 = doc.add_paragraph()
    r_p1 = p_p1.add_run("PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN (0.4 điểm/câu)\n")
    r_p1.bold = True
    r_p1.font.color.rgb = RGBColor(20, 73, 225)

    # Câu 1: Sử dụng Bôi đỏ (Red Font) cho phương án đúng
    p_c1 = doc.add_paragraph()
    p_c1.add_run("Câu 1. [PROG_BASIC] [NB] Cho đoạn chương trình Python sau:\n").bold = True
    p_c1.add_run("```python\n"
                 "a = [3, 8, 5, 12, 7, 2]\n"
                 "res = [x for x in a if x % 2 == 0]\n"
                 "print(sum(res))\n"
                 "```\n"
                 "Giá trị in ra màn hình của biến `res` sau khi thực thi là:\n"
                 "A. 20\n")
    # Phương án B bôi đỏ chữ
    r_b_red = p_c1.add_run("B. 22\n")
    r_b_red.font.color.rgb = RGBColor(255, 0, 0)
    r_b_red.bold = True
    p_c1.add_run("C. 18\n"
                 "D. 15\n"
                 "[HUONG_DAN] Các số chẵn là 8, 12, 2 -> Tổng là 22.\n")

    # Câu 2: Sử dụng Dấu sao * (B*.)
    p_c2 = doc.add_paragraph()
    p_c2.add_run("Câu 2. [OPTIMIZATION] [TH] Độ phức tạp thời gian trung bình của thuật toán sắp xếp hòa nhập (Merge Sort) trên mảng $N$ phần tử là:\n").bold = True
    p_c2.add_run("A*. $O(N \\log N)$\n"
                 "B. $O(N^2)$\n"
                 "C. $O(N)$\n"
                 "D. $O(\\log N)$\n"
                 "[HUONG_DAN] Thuật toán Merge Sort luôn có độ phức tạp O(N log N).\n")

    # =========================================================================
    # SECTION 2: PHẦN II - MỤC A. PHẦN CHUNG CHO TẤT CẢ THÍ SINH
    # =========================================================================
    p_p2 = doc.add_paragraph()
    r_p2 = p_p2.add_run("PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG / SAI\n")
    r_p2.bold = True
    r_p2.font.color.rgb = RGBColor(79, 70, 229)

    p_p2_common = doc.add_paragraph()
    r_p2_common = p_p2_common.add_run("A. Phần chung cho tất cả các thí sinh\n")
    r_p2_common.bold = True

    # Câu 1 (Phần chung)
    p_p2_c1 = doc.add_paragraph()
    p_p2_c1.add_run("Câu 1. [PROG_BASIC] [VD] Cho đoạn mã nguồn giải phương trình bậc nhất $ax + b = 0$ bằng Python. Xét tính Đúng/Sai của các phát biểu sau:\n").bold = True
    
    # Ý a Đúng (Bôi đỏ)
    r_ya = p_p2_c1.add_run("a) Khi a == 0 và b == 0 thì phương trình có vô số nghiệm\n")
    r_ya.font.color.rgb = RGBColor(255, 0, 0)
    
    # Ý b Sai
    p_p2_c1.add_run("b) Khi a == 0 và b != 0 thì nghiệm là x = 0\n")
    
    # Ý c Sai
    p_p2_c1.add_run("c) Biểu thức float(b / a) luôn thực hiện an toàn mà không cần kiểm tra điều kiện a != 0\n")
    
    # Ý d Đúng (Bôi đỏ)
    r_yd = p_p2_c1.add_run("d) Khi a != 0 thì nghiệm duy nhất của phương trình là x = -b / a\n")
    r_yd.font.color.rgb = RGBColor(255, 0, 0)

    p_p2_c1.add_run("[HUONG_DAN] a) Đúng; b) Sai vì vô nghiệm; c) Sai vì lỗi chia cho 0; d) Đúng.\n")

    # =========================================================================
    # SECTION 3: PHẦN II - MỤC B. PHẦN RIÊNG (CS VÀ ICT)
    # =========================================================================
    p_p2_spec = doc.add_paragraph()
    r_p2_spec = p_p2_spec.add_run("B. Phần riêng (CS và ICT)\n")
    r_p2_spec.bold = True

    # Nhánh CS
    p_cs_head = doc.add_paragraph()
    p_cs_head.add_run("[PHAN_II_CS] Chuyên đề Khoa học máy tính (CS)\n").bold = True
    p_cs_head.add_run("Câu 2. [ALGO_DS] [VD] Cho đồ thị vô hướng có trọng số dương $G = (V, E)$. Xét các mệnh đề:\n"
                    "a*) Thuật toán Dijkstra tìm đường đi ngắn nhất với Min-Heap có độ phức tạp $O((V + E) \\log V)$\n"
                    "b) Thuật toán Dijkstra hoạt động chính xác cả khi đồ thị có trọng số âm\n"
                    "c*) Thuật toán Bellman-Ford phát hiện được chu trình âm trong đồ thị có hướng\n"
                    "d) Thuật toán Floyd-Warshall có độ phức tạp thời gian là $O(V^2)$\n"
                    "[HUONG_DAN] a Đúng; b Sai; c Đúng; d Sai vì O(V^3).\n")

    # Nhánh ICT
    p_ict_head = doc.add_paragraph()
    p_ict_head.add_run("[PHAN_II_ICT] Chuyên đề Tin học ứng dụng (ICT)\n").bold = True
    p_ict_head.add_run("Câu 2. [DB_NETWORK] [TH] Trong hệ quản trị CSDL Quan hệ SQL và Mạng máy tính:\n"
                     "a*) Mệnh đề ORDER BY ... DESC sắp xếp kết quả theo thứ tự giảm dần\n"
                     "b) Khóa chính Primary Key trong một bảng có thể mang giá trị NULL\n"
                     "c*) Giao thức HTTPS sử dụng cổng mặc định là 443 và mã hóa dữ liệu qua SSL/TLS\n"
                     "d) Mã phản hồi HTTP 404 cho biết máy chủ gặp lỗi nội bộ Server Error\n"
                     "[HUONG_DAN] a Đúng; b Sai; c Đúng; d Sai vì 404 là Not Found.\n")

    # =========================================================================
    # SECTION 4: BẢNG ĐÁP ÁN THAM KHẢO Ở CUỐI TRANG (Answer Key Table)
    # =========================================================================
    p_ans_head = doc.add_paragraph()
    r_ans_head = p_ans_head.add_run("\nBẢNG ĐÁP ÁN THAM KHẢO\n")
    r_ans_head.bold = True
    r_ans_head.font.size = Pt(13)

    # Table 1: Phần I
    doc.add_paragraph("1. Đáp án Phần I (Trắc nghiệm):").bold = True
    table_p1 = doc.add_table(rows=2, cols=10)
    table_p1.alignment = WD_TABLE_ALIGNMENT.CENTER
    for c_idx in range(10):
        table_p1.rows[0].cells[c_idx].text = f"Câu {c_idx + 1}"
        table_p1.rows[1].cells[c_idx].text = "B" if c_idx == 0 else "A" if c_idx == 1 else "-"

    # Table 2: Phần II
    doc.add_paragraph("\n2. Đáp án Phần II (Đúng / Sai):").bold = True
    table_p2 = doc.add_table(rows=2, cols=4)
    table_p2.alignment = WD_TABLE_ALIGNMENT.CENTER
    table_p2.rows[0].cells[0].text = "Câu"
    table_p2.rows[0].cells[1].text = "Câu 1 (Chung)"
    table_p2.rows[0].cells[2].text = "Câu 2 (CS)"
    table_p2.rows[0].cells[3].text = "Câu 2 (ICT)"

    table_p2.rows[1].cells[0].text = "Đáp án"
    table_p2.rows[1].cells[1].text = "a) Đúng\nb) Sai\nc) Sai\nd) Đúng"
    table_p2.rows[1].cells[2].text = "a) Đúng\nb) Sai\nc) Đúng\nd) Sai"
    table_p2.rows[1].cells[3].text = "a) Đúng\nb) Sai\nc) Đúng\nd) Sai"

    buffer = io.BytesIO()
    doc.save(buffer)
    buffer.seek(0)
    return buffer

def _add_code_block(doc, code_snippet: str, language: str = 'python'):
    if not code_snippet or not str(code_snippet).strip():
        return
    p_code = doc.add_paragraph()
    p_code.paragraph_format.left_indent = Inches(0.3)
    p_code.paragraph_format.space_before = Pt(2)
    p_code.paragraph_format.space_after = Pt(4)
    r_code = p_code.add_run(str(code_snippet).rstrip())
    r_code.font.name = 'Consolas'
    r_code.font.size = Pt(10.5)


def generate_exam_docx(exam) -> io.BytesIO:
    """
    Exports a specific Exam object to a standardized Word document (.docx)
    following either HSG or Graduation (TN THPT) exam format.
    """
    doc = docx.Document()

    style = doc.styles['Normal']
    font = style.font
    font.name = 'Times New Roman'
    font.size = Pt(12)

    is_tn = getattr(exam, 'exam_type', 'HSG') == 'TN_THPT' or getattr(exam, 'matrix_preset', '') == 'BGD_2025'
    duration_minutes = getattr(exam, 'duration_minutes', None) or (50 if is_tn else 60)
    exam_label = "ĐỀ ÔN LUYỆN THI TỐT NGHIỆP THPT MÔN TIN HỌC" if is_tn else "ĐỀ THI CHỌN HỌC SINH GIỎI MÔN TIN HỌC"

    # Header
    p_school = doc.add_paragraph()
    p_school.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_school.paragraph_format.space_after = Pt(2)
    r_school = p_school.add_run("TRƯỜNG THPT QUẤT LÂM\n")
    r_school.bold = True
    r_school.font.size = Pt(13)
    r_sub = p_school.add_run(f"Môn: TIN HỌC  •  Thời gian làm bài: {duration_minutes} phút (không kể thời gian phát đề)")
    r_sub.italic = True
    r_sub.font.size = Pt(11.5)

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.space_after = Pt(6)
    title_str = exam.title.upper() if exam.title else exam_label
    r_title = p_title.add_run(title_str)
    r_title.bold = True
    r_title.font.size = Pt(14)
    r_title.font.color.rgb = RGBColor(20, 73, 225)

    # Re-importable metadata tags
    p_meta = doc.add_paragraph()
    p_meta.paragraph_format.space_after = Pt(6)
    p_meta.add_run(f"[DE_THI] {exam.title or exam_label}\n").font.size = Pt(10)
    p_meta.add_run(f"[THOI_GIAN] {duration_minutes}\n").font.size = Pt(10)
    p_meta.add_run(f"[MA_TRAN] {getattr(exam, 'matrix_preset', 'HSG_QUAT_LAM')}\n").font.size = Pt(10)

    all_questions = list(exam.questions.prefetch_related('options').all())
    branch_rank = {'COMMON': 0, 'CS': 1, 'ICT': 2}

    part1_questions = sorted(
        [q for q in all_questions if q.part_type == 'PART_I'],
        key=lambda q: (q.order_index, q.id)
    )
    part2_questions = sorted(
        [q for q in all_questions if q.part_type == 'PART_II'],
        key=lambda q: (branch_rank.get(q.branch or 'COMMON', 9), q.order_index, q.id)
    )

    # =========================================================================
    # PHẦN I
    # =========================================================================
    if part1_questions:
        p_part1 = doc.add_paragraph()
        p_part1.paragraph_format.space_before = Pt(6)
        p_part1.paragraph_format.space_after = Pt(4)
        r_p1 = p_part1.add_run(
            f"PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn. "
            f"Thí sinh trả lời từ câu 1 đến câu {len(part1_questions)}. "
            f"Mỗi câu hỏi thí sinh chỉ chọn một phương án."
        )
        r_p1.bold = True
        r_p1.font.color.rgb = RGBColor(20, 73, 225)

        for idx, q in enumerate(part1_questions, start=1):
            p_q = doc.add_paragraph()
            p_q.paragraph_format.space_before = Pt(4)
            p_q.paragraph_format.space_after = Pt(2)
            p_q.add_run(f"Câu {idx}. ").bold = True
            p_q.add_run(str(q.content or "").strip())

            _add_code_block(doc, q.code_snippet, q.code_language)

            options = list(q.options.all().order_by('order_index', 'id'))
            for opt_idx, opt in enumerate(options):
                lbl = (opt.label or chr(65 + opt_idx)).upper().rstrip('.')
                p_opt = doc.add_paragraph()
                p_opt.paragraph_format.left_indent = Inches(0.25)
                p_opt.paragraph_format.space_before = Pt(0)
                p_opt.paragraph_format.space_after = Pt(1)
                p_opt.add_run(f"{lbl}. {opt.content}")

    # =========================================================================
    # PHẦN II
    # =========================================================================
    if part2_questions:
        p_part2 = doc.add_paragraph()
        p_part2.paragraph_format.space_before = Pt(10)
        p_part2.paragraph_format.space_after = Pt(4)
        r_p2 = p_part2.add_run(
            "PHẦN II. Câu trắc nghiệm đúng sai. "
            "Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai."
        )
        r_p2.bold = True
        r_p2.font.color.rgb = RGBColor(79, 70, 229)

        current_branch = None
        printed_special_header = False

        for idx, q in enumerate(part2_questions, start=1):
            branch = q.branch or 'COMMON'
            if branch != current_branch:
                current_branch = branch
                if branch == 'COMMON':
                    p_br = doc.add_paragraph()
                    p_br.paragraph_format.space_before = Pt(4)
                    p_br.add_run("A. Phần chung cho tất cả các thí sinh").bold = True
                else:
                    if not printed_special_header:
                        p_spec = doc.add_paragraph()
                        p_spec.paragraph_format.space_before = Pt(6)
                        p_spec.add_run(
                            "B. Phần riêng (Thí sinh chỉ chọn làm một trong hai nhánh CS hoặc ICT)"
                        ).bold = True
                        printed_special_header = True
                    p_br = doc.add_paragraph()
                    p_br.paragraph_format.space_before = Pt(3)
                    branch_title = (
                        "[PHAN_II_CS] Định hướng Khoa học máy tính (CS)"
                        if branch == 'CS'
                        else "[PHAN_II_ICT] Định hướng Tin học ứng dụng (ICT)"
                    )
                    p_br.add_run(branch_title).bold = True

            p_q = doc.add_paragraph()
            p_q.paragraph_format.space_before = Pt(4)
            p_q.paragraph_format.space_after = Pt(2)
            p_q.add_run(f"Câu {idx}. ").bold = True
            p_q.add_run(str(q.content or "").strip())

            _add_code_block(doc, q.code_snippet, q.code_language)

            options = list(q.options.all().order_by('order_index', 'id'))
            for opt_idx, opt in enumerate(options):
                lbl = (opt.label or chr(97 + opt_idx)).lower().rstrip('.)')
                p_opt = doc.add_paragraph()
                p_opt.paragraph_format.left_indent = Inches(0.25)
                p_opt.paragraph_format.space_before = Pt(0)
                p_opt.paragraph_format.space_after = Pt(1)
                p_opt.add_run(f"{lbl}) {opt.content}")

    # =========================================================================
    # FOOTER & BẢNG ĐÁP ÁN
    # =========================================================================
    p_end = doc.add_paragraph()
    p_end.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_end.paragraph_format.space_before = Pt(10)
    p_end.add_run("---------- HẾT ----------").bold = True

    p_ans_head = doc.add_paragraph()
    p_ans_head.paragraph_format.space_before = Pt(12)
    r_ans_head = p_ans_head.add_run("BẢNG ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM")
    r_ans_head.bold = True
    r_ans_head.font.size = Pt(13)

    if part1_questions:
        doc.add_paragraph("1. Đáp án Phần I (Trắc nghiệm nhiều phương án):").bold = True
        cols = min(10, len(part1_questions))
        rows_needed = ((len(part1_questions) + cols - 1) // cols) * 2
        table_p1 = doc.add_table(rows=rows_needed, cols=cols)
        table_p1.alignment = WD_TABLE_ALIGNMENT.CENTER
        table_p1.style = 'Table Grid'
        for i, q in enumerate(part1_questions):
            row_block = (i // cols) * 2
            col_idx = i % cols
            correct_opt = next((o for o in q.options.all() if o.is_correct), None)
            ans_lbl = (correct_opt.label or '-').upper().rstrip('.') if correct_opt else '-'
            table_p1.rows[row_block].cells[col_idx].text = f"Câu {i + 1}"
            table_p1.rows[row_block + 1].cells[col_idx].text = ans_lbl

    if part2_questions:
        doc.add_paragraph("\n2. Đáp án Phần II (Đúng / Sai):").bold = True
        table_p2 = doc.add_table(rows=2, cols=len(part2_questions) + 1)
        table_p2.alignment = WD_TABLE_ALIGNMENT.CENTER
        table_p2.style = 'Table Grid'
        table_p2.rows[0].cells[0].text = "Câu"
        table_p2.rows[1].cells[0].text = "Đáp án"
        for i, q in enumerate(part2_questions):
            branch_tag = f" ({q.branch})" if q.branch in ('CS', 'ICT') else " (Chung)"
            table_p2.rows[0].cells[i + 1].text = f"Câu {i + 1}{branch_tag}"
            opts = list(q.options.all().order_by('order_index', 'id'))
            lines = []
            for o_idx, o in enumerate(opts):
                lbl = (o.label or chr(97 + o_idx)).lower().rstrip('.)')
                lines.append(f"{lbl}) {'Đúng' if o.is_correct else 'Sai'}")
            table_p2.rows[1].cells[i + 1].text = "\n".join(lines)

    # Explanations if any
    has_explanations = any(q.explanation and q.explanation.strip() for q in part1_questions + part2_questions)
    if has_explanations:
        doc.add_paragraph("\n3. Hướng dẫn giải chi tiết:").bold = True
        for i, q in enumerate(part1_questions, start=1):
            if q.explanation and q.explanation.strip():
                p_exp = doc.add_paragraph()
                p_exp.add_run(f"Phần I - Câu {i}: ").bold = True
                p_exp.add_run(str(q.explanation).strip())
        for i, q in enumerate(part2_questions, start=1):
            if q.explanation and q.explanation.strip():
                p_exp = doc.add_paragraph()
                p_exp.add_run(f"Phần II - Câu {i}: ").bold = True
                p_exp.add_run(str(q.explanation).strip())

    buffer = io.BytesIO()
    doc.save(buffer)
    buffer.seek(0)
    return buffer
