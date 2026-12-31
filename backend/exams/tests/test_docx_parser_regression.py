import io
from unittest import TestCase
from unittest.mock import patch

import docx
from docx.oxml import parse_xml

from exams.docx_parser import DocxExamParser


class DocxParserRegressionTests(TestCase):
    def test_safe_int_and_float_ignore_unicode_sup_sub_and_circled_digits(self):
        self.assertEqual(DocxExamParser._safe_int("25"), 25)
        self.assertEqual(DocxExamParser._safe_int("２５"), 25)
        self.assertIsNone(DocxExamParser._safe_int("2²"))
        self.assertIsNone(DocxExamParser._safe_int("101₂"))
        self.assertIsNone(DocxExamParser._safe_int("①"))
        self.assertIsNone(DocxExamParser._safe_int("3³"))
        self.assertEqual(DocxExamParser._safe_float("0.4"), 0.4)
        self.assertIsNone(DocxExamParser._safe_float("2²"))
        self.assertIsNone(DocxExamParser._safe_float(".."))

    def test_loi_giai_dap_an_dung_with_superscript_and_subscript_does_not_crash_or_truncate(self):
        raw = """[DE_THI] Đề kiểm tra Tin học 12
[THOI_GIAN] 50
PHẦN I.
Câu 1: Độ phức tạp của thuật toán sắp xếp nổi bọt là?
*A. O(n²)
B. O(n)
C. O(log n)
D. O(1)
[LOI_GIAI]
Đáp án đúng:
A. Hai vòng lặp lồng nhau nên số phép so sánh là 2² + 101₂ + ① = n².
Câu 2: Giá trị nhị phân 1011₂ bằng bao nhiêu trong hệ thập phân?
A. 9
*B. 11
C. 13
D. 15
[LOI_GIAI]
Đáp án đúng:
B. 1×2³ + 0×2² + 1×2¹ + 1×2⁰ = 11₁₀.
2 2² 101₂ 3 4
A B C D
Câu 3: Công thức nước là H₂O, câu này có Hướng dẫn giải:
A. Sai
B. Sai
*C. Đúng
D. Sai
Hướng dẫn giải:
Đáp án đúng: C. Giữ nguyên H₂O và x³.
"""
        parsed = DocxExamParser.parse_raw_text(raw)
        self.assertTrue(parsed["success"])
        self.assertEqual(parsed["summary"]["part1_count"], 3)
        q1, q2, q3 = parsed["questions"]
        self.assertIn("O(n²)", q1["options"][0]["content"])
        self.assertIn("1011₂", q2["content"])
        self.assertIn("2²", q1["explanation"])
        self.assertIn("101₂", q1["explanation"])
        self.assertIn("H₂O", q3["content"])

    def test_docx_word_vert_align_superscript_and_subscript_preserved(self):
        doc = docx.Document()
        doc.add_paragraph("[DE_THI] Test Sup Sub")
        doc.add_paragraph("PHẦN I.")

        p = doc.add_paragraph("Câu 1: Chuyển số nhị phân 1011")
        r_sub = p.add_run("2")
        r_sub.font.subscript = True
        p.add_run(" và tính 2")
        r_sup = p.add_run("10")
        r_sup.font.superscript = True
        p.add_run(" với biến a")
        r_sub_unicode = p.add_run("max")
        r_sub_unicode.font.subscript = True
        p.add_run(", biến x")
        r_sub_katex = p.add_run("b")
        r_sub_katex.font.subscript = True
        p.add_run(" và 2")
        r_sup_complex = p.add_run("k+1")
        r_sup_complex.font.superscript = True
        p.add_run(" (nước H")
        r_h2o = p.add_run("2")
        r_h2o.font.subscript = True
        p.add_run("O).")

        doc.add_paragraph("*A. 11")
        doc.add_paragraph("B. 12")
        doc.add_paragraph("C. 13")
        doc.add_paragraph("D. 14")

        buf = io.BytesIO()
        doc.save(buf)
        buf.seek(0)

        parsed = DocxExamParser.parse_docx_file(buf)
        self.assertEqual(parsed["summary"]["part1_count"], 1)
        content = parsed["questions"][0]["content"]
        self.assertIn("1011₂", content)
        self.assertIn("2¹⁰", content)
        self.assertIn("H₂O", content)
        self.assertIn("aₘₐₓ", content)
        self.assertIn("x$_{b}$", content)
        self.assertIn("2$^{k+1}$", content)
        self.assertNotIn("<sub>", content)
        self.assertNotIn("<sup>", content)

    def test_docx_omml_equation_sup_sub_preserved(self):
        doc = docx.Document()
        doc.add_paragraph("PHẦN I.")
        p = doc.add_paragraph("Câu 1: Tính ")
        omath_xml = (
            '<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">'
            '  <m:sSup>'
            '    <m:e><m:r><m:t>2</m:t></m:r></m:e>'
            '    <m:sup><m:r><m:t>2</m:t></m:r></m:sup>'
            '  </m:sSup>'
            '  <m:r><m:t> + </m:t></m:r>'
            '  <m:sSub>'
            '    <m:e><m:r><m:t>101</m:t></m:r></m:e>'
            '    <m:sub><m:r><m:t>2</m:t></m:r></m:sub>'
            '  </m:sSub>'
            '</m:oMath>'
        )
        p._p.append(parse_xml(omath_xml))
        doc.add_paragraph("*A. 9")
        doc.add_paragraph("B. 10")
        doc.add_paragraph("C. 11")
        doc.add_paragraph("D. 12")

        buf = io.BytesIO()
        doc.save(buf)
        buf.seek(0)

        parsed = DocxExamParser.parse_docx_file(buf)
        content = parsed["questions"][0]["content"]
        self.assertIn("2²", content)
        self.assertIn("101₂", content)

    def test_real_footer_answer_tables_still_backfill_correctly(self):
        raw = """[DE_THI] Đề có bảng đáp án cuối
PHẦN I.
Câu 1: Câu một?
A. Mot
B. Hai
C. Ba
D. Bon
Câu 2: Câu hai?
A. Mot
B. Hai
C. Ba
D. Bon
Câu 3: Câu ba?
A. Mot
B. Hai
C. Ba
D. Bon

PHẦN II.
Câu 1: Đúng sai một?
a) Ý a
b) Ý b
c) Ý c
d) Ý d

---HẾT---
BẢNG ĐÁP ÁN
Câu 1 2 3
ĐA C A D
Câu 1 | Đ | S | Đ | S
"""
        parsed = DocxExamParser.parse_raw_text(raw)
        self.assertEqual(parsed["summary"]["part1_count"], 3)
        self.assertEqual(parsed["summary"]["part2_common_count"], 1)

        p1 = [q for q in parsed["questions"] if q["part_type"] == "PART_I"]
        p2 = [q for q in parsed["questions"] if q["part_type"] == "PART_II"]
        correct_p1 = [[o["label"] for o in q["options"] if o["is_correct"]] for q in p1]
        self.assertEqual(correct_p1, [["C"], ["A"], ["D"]])
        p2_flags = {o["label"]: o["is_correct"] for o in p2[0]["options"]}
        self.assertEqual(p2_flags, {"a": True, "b": False, "c": True, "d": False})

    def test_solution_key_fallback_only_fills_unmarked_questions(self):
        raw = """PHẦN I.
Câu 1: Câu chưa đánh dấu sao?
A. Sai
B. Đúng
C. Sai
D. Sai
[LOI_GIAI]
Đáp án đúng:
B. Vì lý do giải thích.
Câu 2: Câu đã đánh dấu sao A nhưng lời giải nhắc B?
*A. Đúng thật
B. Sai
C. Sai
D. Sai
[LOI_GIAI]
Đáp án đúng: B (không được ghi đè A).

PHẦN II.
Câu 1: Phần II chưa đánh dấu sao?
a) Ý a
b) Ý b
c) Ý c
d) Ý d
[LOI_GIAI]
a) Đúng; b) Sai; c) Đ; d) S
"""
        parsed = DocxExamParser.parse_raw_text(raw)
        p1 = [q for q in parsed["questions"] if q["part_type"] == "PART_I"]
        p2 = [q for q in parsed["questions"] if q["part_type"] == "PART_II"]

        self.assertEqual([o["label"] for o in p1[0]["options"] if o["is_correct"]], ["B"])
        self.assertEqual([o["label"] for o in p1[1]["options"] if o["is_correct"]], ["A"])
        p2_flags = {o["label"]: o["is_correct"] for o in p2[0]["options"]}
        self.assertEqual(p2_flags, {"a": True, "b": False, "c": True, "d": False})

    def test_footer_key_parser_failure_is_isolated_with_warning(self):
        raw = """PHẦN I.
Câu 1: Câu một?
*A. Đúng
B. Sai
C. Sai
D. Sai
---HẾT---
BẢNG ĐÁP ÁN
1A
"""
        with patch.object(DocxExamParser, "_parse_azota_footer_keys", side_effect=RuntimeError("boom")):
            parsed = DocxExamParser.parse_raw_text(raw)
        self.assertEqual(parsed["summary"]["part1_count"], 1)
        self.assertTrue(any("Không đọc được bảng đáp án" in w for w in parsed["warnings"]))
