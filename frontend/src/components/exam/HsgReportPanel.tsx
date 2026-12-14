import React, { useState, useEffect } from 'react';
import { examsApi } from '../../services/api';
import { HsgReportData, QuestionStudentSubitem } from '../../types';
import { toast } from 'sonner';
import {
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  AlertTriangle,
  TrendingUp,
} from 'lucide-react';

interface Props {
  examId: number;
  selectedClass: string;
  onSelectStudent: (studentId: number, studentName: string) => void;
}

export const HsgReportPanel: React.FC<Props> = ({
  examId,
  selectedClass,
  onSelectStudent,
}) => {
  const [report, setReport] = useState<HsgReportData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [subSection, setSubSection] = useState<'SUMMARY' | 'PART1' | 'PART2' | 'GAPS'>('SUMMARY');
  const [hoveredP2Cell, setHoveredP2Cell] = useState<{
    top: number;
    left: number;
    placeBelow: boolean;
    studentName: string;
    questionTitle: string;
    score: number | null;
    subitems: QuestionStudentSubitem[];
    correctItems: string[];
    wrongItems: string[];
    unansweredItems: string[];
  } | null>(null);

  const openP2Hover = (
    e: React.MouseEvent<HTMLElement>,
    info: {
      studentName: string;
      questionTitle: string;
      score: number | null;
      subitems?: QuestionStudentSubitem[];
      correctItems?: string[];
      wrongItems?: string[];
      unansweredItems?: string[];
    }
  ) => {
    if (!info.subitems || info.subitems.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const placeBelow = rect.top < 170;
    const clampedLeft = Math.min(Math.max(rect.left + rect.width / 2, 150), window.innerWidth - 150);
    setHoveredP2Cell({
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      left: clampedLeft,
      placeBelow,
      studentName: info.studentName,
      questionTitle: info.questionTitle,
      score: info.score,
      subitems: info.subitems,
      correctItems: info.correctItems || [],
      wrongItems: info.wrongItems || [],
      unansweredItems: info.unansweredItems || [],
    });
  };

  useEffect(() => {
    const loadHsgReport = async () => {
      setIsLoading(true);
      setError('');
      try {
        const res = await examsApi.getHsgReport(examId, selectedClass);
        setReport(res);
      } catch (err: any) {
        setError(err.response?.data?.detail || 'Không thể tải báo cáo đội tuyển HSG.');
      } finally {
        setIsLoading(false);
      }
    };
    loadHsgReport();
  }, [examId, selectedClass]);

  const handleExportHsgExcel = async () => {
    setIsExporting(true);
    try {
      const blob = await examsApi.exportHsgExcel(examId, selectedClass);
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Bao_cao_HSG_${examId}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Đã xuất file Excel Báo cáo HSG (4 sheet chi tiết)!');
    } catch {
      toast.error('Xuất báo cáo Excel HSG thất bại.');
    } finally {
      setIsExporting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-12 text-center text-slate-400 text-sm">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-indigo-500 border-r-transparent mb-3"></div>
        <p>Đang phân tích dữ liệu chuyên sâu cho Đội tuyển HSG...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-red-300 text-sm flex items-center gap-2">
        <AlertTriangle className="h-5 w-5 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  if (!report || report.student_count === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-12 text-center text-slate-400 text-sm">
        Chưa có học sinh nào nộp bài ở phạm vi lọc hiện tại để lập báo cáo chuyên sâu HSG.
      </div>
    );
  }

  const students = report.student_summaries;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/60 via-slate-900 to-slate-900 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold uppercase tracking-wider mb-1">
            <Award className="h-4 w-4 text-amber-400" />
            Báo cáo Thống kê Chuyên sâu Đội tuyển HSG ({report.student_count} thí sinh)
          </div>
          <p className="text-xs text-slate-300">{report.scoring_rule_text}</p>
        </div>
        <button
          onClick={handleExportHsgExcel}
          disabled={isExporting}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-white shadow-lg transition-all shrink-0"
        >
          <FileSpreadsheet className="h-4 w-4" />
          {isExporting ? 'Đang tạo Excel...' : 'Xuất Báo cáo HSG (.xlsx)'}
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-900/80 p-1.5 rounded-xl border border-slate-800">
        <button
          onClick={() => setSubSection('SUMMARY')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
            subSection === 'SUMMARY' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          I–III. Tổng hợp, Mô tả & Điểm P.II
        </button>
        <button
          onClick={() => setSubSection('PART1')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
            subSection === 'PART1' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          IV. Chi tiết Phần I ({report.part1_details.length} câu)
        </button>
        <button
          onClick={() => setSubSection('PART2')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
            subSection === 'PART2' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          V. Chi tiết Phần II ({report.part2_question_scores.length} câu / {report.part2_subitem_details.length} ý)
        </button>
        <button
          onClick={() => setSubSection('GAPS')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
            subSection === 'GAPS' ? 'bg-rose-600 text-white' : 'text-rose-300 hover:bg-rose-500/10'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          VI. Kiến thức cần bổ sung
        </button>
      </div>

      {/* SECTION I - II - III */}
      {subSection === 'SUMMARY' && (
        <div className="space-y-5">
          {/* Bảng I */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3 flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-400" />
              I. Bảng Tổng hợp Điểm Chi tiết và Xếp hạng theo Học sinh
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                    <th className="pb-2.5 pr-2">STT</th>
                    <th className="pb-2.5 pr-3">Học sinh</th>
                    <th className="pb-2.5 text-center">Đúng P.I</th>
                    <th className="pb-2.5 text-center">Sai P.I</th>
                    <th className="pb-2.5 text-center">Tỷ lệ P.I</th>
                    <th className="pb-2.5 text-center">Điểm P.I</th>
                    <th className="pb-2.5 text-center">P.II Chung</th>
                    <th className="pb-2.5 text-center">P.II CS</th>
                    <th className="pb-2.5 text-center">P.II ICT</th>
                    <th className="pb-2.5 text-center">Ý đúng P.II</th>
                    <th className="pb-2.5 text-center">Điểm P.II</th>
                    <th className="pb-2.5 text-center">Tổng điểm</th>
                    <th className="pb-2.5 text-center">Kết luận nhánh</th>
                    <th className="pb-2.5 text-center">Hạng</th>
                    <th className="pb-2.5 pl-3">Ghi chú đánh giá</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {students.map((st) => {
                    const renderHsgBranchCell = (br?: typeof st.p2_cs) => {
                      if (!br || br.status === 'NO_QUESTIONS' || br.total_questions === 0) {
                        return <span className="text-slate-600">—</span>;
                      }
                      if (br.status === 'NOT_SELECTED') {
                        return <span className="text-[10px] italic text-slate-500">Không thi</span>;
                      }
                      if (br.status === 'SKIPPED') {
                        return <span className="text-[10px] font-semibold text-rose-400">Không làm (0đ)</span>;
                      }
                      return (
                        <div>
                          <div className="font-bold text-slate-100">{br.score.toFixed(2)}đ</div>
                          <div className="text-[10px] text-slate-400">
                            {br.full_correct_questions}/{br.total_questions} câu • {br.correct_subitems}/{br.total_subitems} ý
                          </div>
                        </div>
                      );
                    };

                    const effLabel =
                      st.effective_branch === 'CS'
                        ? 'P.I + Chung + CS'
                        : st.effective_branch === 'ICT'
                        ? 'P.I + Chung + ICT'
                        : st.effective_branch === 'NONE'
                        ? 'P.I + Chung'
                        : st.selected_branch;

                    return (
                    <tr key={st.student_id} className="hover:bg-slate-800/40">
                      <td className="py-2.5 pr-2 font-mono text-slate-400">{st.stt}</td>
                      <td className="py-2.5 pr-3 font-semibold">
                        <button
                          type="button"
                          onClick={() => onSelectStudent(st.student_id, st.student_name)}
                          className="text-white hover:text-blue-400 hover:underline text-left"
                        >
                          {st.student_name}
                        </button>
                        <div className="text-[10px] text-slate-500">{st.class_name}</div>
                      </td>
                      <td className="py-2.5 text-center font-semibold text-emerald-300">{st.p1_correct}/{st.p1_total}</td>
                      <td className="py-2.5 text-center text-rose-300">{st.p1_wrong}</td>
                      <td className="py-2.5 text-center">{st.p1_rate}%</td>
                      <td className="py-2.5 text-center font-bold text-blue-300">{st.p1_score.toFixed(2)}</td>
                      <td className="py-2.5 text-center">
                        {st.p2_common && st.p2_common.total_questions > 0 ? (
                          <div>
                            <div className="font-bold text-indigo-300">{st.p2_common.score.toFixed(2)}đ</div>
                            <div className="text-[10px] text-slate-400">
                              {st.p2_common.full_correct_questions}/{st.p2_common.total_questions} câu • {st.p2_common.correct_subitems}/{st.p2_common.total_subitems} ý
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="py-2.5 text-center">{renderHsgBranchCell(st.p2_cs)}</td>
                      <td className="py-2.5 text-center">{renderHsgBranchCell(st.p2_ict)}</td>
                      <td className="py-2.5 text-center">{st.p2_correct_subitems}/{st.p2_total_subitems}</td>
                      <td className="py-2.5 text-center font-bold text-purple-300">{st.p2_score.toFixed(2)}</td>
                      <td className="py-2.5 text-center font-black text-amber-300">{st.total_score.toFixed(2)}</td>
                      <td className="py-2.5 text-center">
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-semibold text-emerald-300 whitespace-nowrap">
                          {effLabel}
                        </span>
                      </td>
                      <td className="py-2.5 text-center">
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold">#{st.rank}</span>
                      </td>
                      <td className="py-2.5 pl-3 text-slate-300 max-w-xs">{st.note}</td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bảng II */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-400" />
              II. Các Tham số Thống kê Mô tả của Nhóm
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                    <th className="pb-2.5">Chỉ tiêu thống kê</th>
                    <th className="pb-2.5 text-center">Phần I (/{report.max_scales.part1}đ)</th>
                    <th className="pb-2.5 text-center">Phần II (/{report.max_scales.part2}đ)</th>
                    <th className="pb-2.5 text-center">Tổng điểm (/{report.max_scales.total}đ)</th>
                    <th className="pb-2.5 text-center">Tỷ lệ đạt (%)</th>
                    <th className="pb-2.5 pl-3">Nhận định chuyên môn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {report.descriptive_stats.map((row) => (
                    <tr key={row.metric} className="hover:bg-slate-800/30">
                      <td className="py-2.5 font-semibold text-white">{row.metric}</td>
                      <td className="py-2.5 text-center font-mono text-blue-300">{row.part1.toFixed(2)}</td>
                      <td className="py-2.5 text-center font-mono text-purple-300">{row.part2.toFixed(2)}</td>
                      <td className="py-2.5 text-center font-mono font-bold text-amber-300">{row.total.toFixed(2)}</td>
                      <td className="py-2.5 text-center font-mono">{row.rate_pct}%</td>
                      <td className="py-2.5 pl-3 text-slate-300">{row.comment}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bảng III */}
          {report.part2_question_headers.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                  <Layers className="h-4 w-4 text-purple-400" />
                  III. Bảng Điểm Chi tiết Từng Câu Phần II theo Học sinh
                </h3>
                <span className="text-[11px] text-slate-400">
                  Di chuột vào ô điểm để xem học sinh đúng / sai ý nào (a, b, c, d)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                      <th className="pb-2.5">Học sinh</th>
                      {report.part2_question_headers.map((qh) => (
                        <th key={qh.question_id} className="pb-2.5 text-center">
                          <div>{qh.label}</div>
                          <div className="text-[9px] text-slate-500 font-normal">{qh.branch_label}</div>
                        </th>
                      ))}
                      <th className="pb-2.5 text-center">Tổng điểm P.II</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-slate-200">
                    {report.part2_matrix_by_student.map((row) => (
                      <tr key={row.student_id} className="hover:bg-slate-800/30">
                        <td className="py-2.5 font-semibold text-white">{row.student_name}</td>
                        {row.cells.map((cell, cIdx) => {
                          const qHeader = report.part2_question_headers[cIdx];
                          const hasSubDetails = !cell.skipped && cell.subitem_details && cell.subitem_details.length > 0;
                          return (
                            <td
                              key={cell.question_id}
                              className={`py-2.5 text-center ${hasSubDetails ? 'cursor-help' : ''}`}
                              onMouseEnter={
                                hasSubDetails
                                  ? (e) =>
                                      openP2Hover(e, {
                                        studentName: row.student_name,
                                        questionTitle: qHeader
                                          ? `${qHeader.label} (${qHeader.branch_label})`
                                          : `Câu Phần II`,
                                        score: cell.score,
                                        subitems: cell.subitem_details,
                                        correctItems: cell.correct_items,
                                        wrongItems: cell.wrong_items,
                                        unansweredItems: cell.unanswered_items,
                                      })
                                  : undefined
                              }
                              onMouseLeave={() => setHoveredP2Cell(null)}
                            >
                              {cell.skipped ? (
                                <span className="text-[11px] italic text-slate-500">Không thi</span>
                              ) : (
                                <span
                                  className={`inline-block px-2 py-0.5 rounded font-mono font-bold transition-colors ${
                                    hasSubDetails ? 'hover:bg-indigo-500/20 underline decoration-dotted underline-offset-4' : ''
                                  } ${
                                    (cell.score || 0) >= 1.6
                                      ? 'text-emerald-400'
                                      : (cell.score || 0) <= 0.3
                                      ? 'text-rose-400'
                                      : 'text-slate-200'
                                  }`}
                                >
                                  {(cell.score ?? 0).toFixed(2)}
                                </span>
                              )}
                            </td>
                          );
                        })}
                        <td className="py-2.5 text-center font-black text-purple-300">
                          {row.total_part2_score.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION IV: CHI TIẾT PHẦN I */}
      {subSection === 'PART1' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-400" />
            IV. Chi tiết Bài làm & Thống kê Sai sót Phần I (Ô đỏ nhạt là đáp án chọn sai)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                  <th className="pb-2.5 pr-2">Câu</th>
                  <th className="pb-2.5 text-center">ĐA</th>
                  {students.map((st) => (
                    <th key={st.student_id} className="pb-2.5 text-center">{st.student_name}</th>
                  ))}
                  <th className="pb-2.5 text-center">Đúng</th>
                  <th className="pb-2.5 text-center">Sai</th>
                  <th className="pb-2.5 text-center">Tỷ lệ sai</th>
                  <th className="pb-2.5 pl-3">Chuyên đề & Mức độ</th>
                  <th className="pb-2.5 pl-3">HS làm sai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                {report.part1_details.map((q) => (
                  <tr key={q.question_id} className="hover:bg-slate-800/30">
                    <td className="py-2 pr-2 font-mono font-bold" title={q.content_snippet}>
                      Câu {q.number}
                    </td>
                    <td className="py-2 text-center font-bold text-blue-300 bg-blue-500/10">{q.correct_answer}</td>
                    {q.choices.map((ch) => (
                      <td
                        key={ch.student_id}
                        className={`py-2 text-center font-mono font-bold ${
                          ch.is_correct
                            ? 'text-slate-200'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {ch.chosen}
                      </td>
                    ))}
                    <td className="py-2 text-center text-emerald-400 font-semibold">{q.correct_count}</td>
                    <td className="py-2 text-center text-rose-400 font-semibold">{q.wrong_count}</td>
                    <td className="py-2 text-center font-mono">{q.wrong_rate}%</td>
                    <td className="py-2 pl-3 text-[11px] text-slate-300">
                      <div className="font-semibold">{q.observed_level}</div>
                      <div className="text-slate-500">{q.competency_display}</div>
                    </td>
                    <td className="py-2 pl-3 text-[11px] text-rose-300">
                      {q.wrong_students.length > 0 ? q.wrong_students.join(', ') : (
                        <span className="text-slate-500">Không có</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION V: CHI TIẾT PHẦN II */}
      {subSection === 'PART2' && (
        <div className="space-y-5">
          {/* V.A */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                V.A. Bảng Chấm Số ý Đúng và Điểm từng Câu Phần II theo Học sinh
              </h3>
              <span className="text-[11px] text-slate-400">
                Di chuột vào từng ô kết quả để xem chi tiết ý đúng / sai
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                    <th className="pb-2.5">Câu</th>
                    <th className="pb-2.5">Phân ban</th>
                    <th className="pb-2.5 text-center">a)</th>
                    <th className="pb-2.5 text-center">b)</th>
                    <th className="pb-2.5 text-center">c)</th>
                    <th className="pb-2.5 text-center">d)</th>
                    {students.map((st) => (
                      <th key={st.student_id} className="pb-2.5 text-center">
                        {st.student_name} (Ý / Điểm)
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {report.part2_question_scores.map((q) => (
                    <tr key={q.question_id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 font-bold">{q.label}</td>
                      <td className="py-2.5 text-slate-400">{q.branch_label}</td>
                      <td className="py-2.5 text-center font-mono">{q.key_a}</td>
                      <td className="py-2.5 text-center font-mono">{q.key_b}</td>
                      <td className="py-2.5 text-center font-mono">{q.key_c}</td>
                      <td className="py-2.5 text-center font-mono">{q.key_d}</td>
                      {q.student_results.map((sr, sIdx) => {
                        const stObj = students[sIdx];
                        const hasSubDetails = !sr.skipped && sr.subitem_details && sr.subitem_details.length > 0;
                        return (
                          <td
                            key={sr.student_id}
                            className={`py-2.5 text-center ${hasSubDetails ? 'cursor-help' : ''}`}
                            onMouseEnter={
                              hasSubDetails
                                ? (e) =>
                                    openP2Hover(e, {
                                      studentName: stObj?.student_name || `HS #${sr.student_id}`,
                                      questionTitle: `${q.label} (${q.branch_label})`,
                                      score: sr.score,
                                      subitems: sr.subitem_details,
                                      correctItems: sr.correct_items,
                                      wrongItems: sr.wrong_items,
                                      unansweredItems: sr.unanswered_items,
                                    })
                                : undefined
                            }
                            onMouseLeave={() => setHoveredP2Cell(null)}
                          >
                            {sr.skipped ? (
                              <span className="text-[11px] italic text-slate-500">Không thi</span>
                            ) : (
                              <span className={hasSubDetails ? 'inline-block px-1.5 py-0.5 rounded hover:bg-indigo-500/20 underline decoration-dotted underline-offset-4' : ''}>
                                <strong>{sr.subitems_correct}</strong> ý ({(sr.score ?? 0).toFixed(2)}đ)
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* V.B */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3">
              V.B. Thống kê Chi tiết Từng ý (a, b, c, d) và Danh sách Học sinh làm sai
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                    <th className="pb-2.5">Câu</th>
                    <th className="pb-2.5 text-center">Ý</th>
                    <th className="pb-2.5 text-center">ĐA</th>
                    {students.map((st) => (
                      <th key={st.student_id} className="pb-2.5 text-center">{st.student_name}</th>
                    ))}
                    <th className="pb-2.5 text-center">Đúng</th>
                    <th className="pb-2.5 text-center">Sai</th>
                    <th className="pb-2.5 text-center">Tỷ lệ sai</th>
                    <th className="pb-2.5 pl-3">HS làm sai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {report.part2_subitem_details.map((row, i) => (
                    <tr key={`${row.question_id}-${row.sub_label}-${i}`} className="hover:bg-slate-800/30">
                      <td className="py-2 font-semibold">{row.question_label}</td>
                      <td className="py-2 text-center font-mono">{row.sub_label}</td>
                      <td className="py-2 text-center font-bold text-blue-300 bg-blue-500/10">{row.correct_answer}</td>
                      {row.choices.map((ch) => (
                        <td
                          key={ch.student_id}
                          className={`py-2 text-center font-mono font-bold ${
                            ch.skipped
                              ? 'text-slate-600'
                              : ch.is_correct
                              ? 'text-slate-200'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {ch.chosen}
                        </td>
                      ))}
                      <td className="py-2 text-center text-emerald-400">
                        {row.active_students === 0 ? '—' : row.correct_count}
                      </td>
                      <td className="py-2 text-center text-rose-400">
                        {row.active_students === 0 ? '—' : row.wrong_count}
                      </td>
                      <td className="py-2 text-center font-mono">
                        {row.active_students === 0 ? '—' : `${row.wrong_rate}%`}
                      </td>
                      <td className="py-2 pl-3 text-[11px] text-rose-300">
                        {row.active_students === 0 ? (
                          <span className="italic text-slate-500">Bỏ trống ({row.branch_label})</span>
                        ) : row.wrong_students.length > 0 ? (
                          row.wrong_students.join(', ')
                        ) : (
                          <span className="text-slate-500">Không có</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION VI: KIẾN THỨC TRỌNG TÂM CẦN BỔ SUNG */}
      {subSection === 'GAPS' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-rose-400" />
            VI. Tổng hợp Lỗ hổng Kiến thức theo Chuyên đề & Đề xuất Bổ trợ Đội tuyển HSG
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {report.knowledge_gaps.map((gap) => (
              <div
                key={gap.category}
                className={`rounded-xl border p-4 space-y-2.5 ${
                  gap.priority === 'CAO'
                    ? 'border-rose-500/40 bg-rose-500/5'
                    : gap.priority === 'TRUNG BÌNH'
                    ? 'border-amber-500/30 bg-amber-500/5'
                    : 'border-emerald-500/30 bg-emerald-500/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">{gap.category_display}</h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Tỷ lệ sai: <strong className="text-rose-300">{gap.error_rate}%</strong> ({gap.wrong_checks}/{gap.total_checks} lượt)
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      gap.priority === 'CAO'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : gap.priority === 'TRUNG BÌNH'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    }`}
                  >
                    Ưu tiên: {gap.priority}
                  </span>
                </div>
                <p className="text-xs text-slate-300">{gap.recommendation}</p>
                {gap.weak_questions.length > 0 && (
                  <div className="pt-1 flex flex-wrap gap-1.5">
                    {gap.weak_questions.map((wq) => (
                      <span
                        key={wq}
                        className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[11px] text-amber-300"
                      >
                        {wq}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Floating Hover Tooltip for Part II Score Cells (Bảng III & V.A) */}
      {hoveredP2Cell && (
        <div
          className="fixed z-[90] pointer-events-none w-72 rounded-xl border border-indigo-500/40 bg-slate-900/95 backdrop-blur-md p-3 shadow-2xl text-xs"
          style={{
            top: hoveredP2Cell.top,
            left: hoveredP2Cell.left,
            transform: hoveredP2Cell.placeBelow
              ? 'translate(-50%, 0)'
              : 'translate(-50%, -100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-slate-800">
            <div className="min-w-0">
              <div className="font-bold text-white truncate">{hoveredP2Cell.studentName}</div>
              <div className="text-[10px] text-indigo-300">{hoveredP2Cell.questionTitle}</div>
            </div>
            {hoveredP2Cell.score !== null && (
              <span className="shrink-0 px-2 py-0.5 rounded bg-purple-500/20 border border-purple-500/30 font-mono font-bold text-purple-200 text-[11px]">
                {hoveredP2Cell.score.toFixed(2)}đ
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5 mb-2">
            {hoveredP2Cell.subitems.map((si) => (
              <div
                key={si.label}
                className={`flex items-center justify-between px-2 py-1 rounded-lg border font-mono text-[11px] ${
                  si.is_correct === true
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : si.is_correct === false
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : 'bg-slate-800/80 border-slate-700 text-slate-400'
                }`}
              >
                <span className="font-bold">
                  Ý {si.label}){' '}
                  {si.is_correct === true ? '✓' : si.is_correct === false ? '✗' : '—'}
                </span>
                <span className="text-[10px]">
                  {si.is_correct === false
                    ? `${si.chosen} (ĐA:${si.expected})`
                    : si.is_correct === true
                    ? si.chosen
                    : `ĐA:${si.expected}`}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-0.5 text-[11px]">
            {hoveredP2Cell.correctItems.length > 0 && (
              <div className="text-emerald-400">
                ✓ Đúng ý: <strong className="font-mono">{hoveredP2Cell.correctItems.join(', ')}</strong>
              </div>
            )}
            {hoveredP2Cell.wrongItems.length > 0 && (
              <div className="text-rose-400">
                ✗ Sai ý: <strong className="font-mono">{hoveredP2Cell.wrongItems.join(', ')}</strong>
              </div>
            )}
            {hoveredP2Cell.unansweredItems.length > 0 && (
              <div className="text-slate-400">
                ○ Bỏ trống: <strong className="font-mono">{hoveredP2Cell.unansweredItems.join(', ')}</strong>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
