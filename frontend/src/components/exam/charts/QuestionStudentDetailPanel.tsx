import React from 'react';
import { QuestionBreakdown, QuestionStudentDetail } from '../../../types';
import { CheckCircle2, XCircle, MinusCircle, ExternalLink, X, Layers } from 'lucide-react';

export function formatQuestionAxisLabel(q: Pick<QuestionBreakdown, 'part_type' | 'branch' | 'order_index'>): string {
  if (q.part_type === 'PART_I') {
    return `${q.order_index}`;
  }
  if (q.branch === 'CS') return `CS.${q.order_index}`;
  if (q.branch === 'ICT') return `ICT.${q.order_index}`;
  return `II.${q.order_index}`;
}

export function formatQuestionFullTitle(q: Pick<QuestionBreakdown, 'part_type' | 'branch' | 'order_index'>): string {
  if (q.part_type === 'PART_I') {
    return `Phần I • Câu ${q.order_index}`;
  }
  if (q.branch === 'CS') return `Phần II (KHMT - CS) • Câu ${q.order_index}`;
  if (q.branch === 'ICT') return `Phần II (THƯD - ICT) • Câu ${q.order_index}`;
  return `Phần II (Phần chung) • Câu ${q.order_index}`;
}

interface PanelProps {
  question: QuestionBreakdown;
  onClose?: () => void;
  compact?: boolean;
}

export const QuestionStudentDetailPanel: React.FC<PanelProps> = ({
  question,
  onClose,
  compact = false,
}) => {
  const details: QuestionStudentDetail[] = question.student_details || [];
  const isPart1 = question.part_type === 'PART_I';

  const correctStudents = details.filter((d) => d.status === 'CORRECT');
  const wrongStudents = details.filter((d) => d.status === 'WRONG');
  const skippedStudents = details.filter((d) => d.status === 'SKIPPED');

  const activePart2 = details.filter((d) => !d.is_branch_skipped);
  const branchSkippedPart2 = details.filter((d) => d.is_branch_skipped);
  const subKeys = question.subitem_keys || [];

  return (
    <div
      className={`rounded-2xl border border-indigo-500/40 bg-slate-950/90 shadow-xl ${
        compact ? 'p-3.5' : 'p-4 mt-4'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
              <Layers className="h-3.5 w-3.5 text-indigo-400" />
              {formatQuestionFullTitle(question)}
            </span>
            {isPart1 && question.correct_answer && (
              <span className="px-2 py-0.5 rounded-md bg-blue-500/20 border border-blue-500/40 text-blue-300 text-[11px] font-mono font-bold">
                Đáp án đúng: {question.correct_answer}
              </span>
            )}
            {!isPart1 && subKeys.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] text-slate-400 font-semibold">Đáp án chuẩn:</span>
                {subKeys.map((sk) => (
                  <span
                    key={sk.label}
                    className="px-1.5 py-0.5 rounded bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[10px] font-mono font-bold"
                  >
                    {sk.label}: {sk.key}
                  </span>
                ))}
              </div>
            )}
          </div>
          {(question.full_content || question.content_snippet) && (
            <p className="text-xs text-slate-400 leading-relaxed">
              {question.full_content || question.content_snippet}
            </p>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
            title="Đóng bảng chi tiết"
            aria-label="Đóng bảng chi tiết"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {details.length === 0 ? (
        <div className="py-4 text-center text-xs text-slate-500">
          Chưa có dữ liệu chi tiết từng học sinh cho câu hỏi này (chỉ hiển thị với đề HSG hoặc nhóm ≤ 20 bài nộp).
        </div>
      ) : isPart1 ? (
        /* PART I DETAIL GRID */
        <div className={`grid grid-cols-1 ${skippedStudents.length > 0 ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-3 pt-3`}>
          {/* Correct */}
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 mb-2">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Làm đúng ({correctStudents.length})
            </div>
            {correctStudents.length === 0 ? (
              <p className="text-[11px] italic text-slate-500">Chưa có học sinh nào làm đúng</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {correctStudents.map((st) => (
                  <a
                    key={st.session_id}
                    href={`/result/${st.session_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] text-emerald-200 transition-colors"
                    title={`Mở bài làm của ${st.student_name} (${st.student_class})`}
                  >
                    <span className="font-semibold">{st.student_name}</span>
                    <span className="text-[10px] font-mono text-emerald-300/80">({st.chosen_label})</span>
                    <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Wrong */}
          <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-400 mb-2">
              <XCircle className="h-3.5 w-3.5" />
              Làm sai ({wrongStudents.length})
            </div>
            {wrongStudents.length === 0 ? (
              <p className="text-[11px] italic text-slate-500">Không có học sinh làm sai</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {wrongStudents.map((st) => (
                  <a
                    key={st.session_id}
                    href={`/result/${st.session_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] text-rose-200 transition-colors"
                    title={`Mở bài làm của ${st.student_name} (${st.student_class})`}
                  >
                    <span className="font-semibold">{st.student_name}</span>
                    <span className="px-1 rounded bg-rose-500/30 text-[10px] font-mono font-bold text-rose-100">
                      chọn {st.chosen_label}
                    </span>
                    <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Skipped */}
          {skippedStudents.length > 0 && (
            <div className="rounded-xl border border-slate-700/70 bg-slate-800/40 p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 mb-2">
                <MinusCircle className="h-3.5 w-3.5" />
                Bỏ qua ({skippedStudents.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {skippedStudents.map((st) => (
                  <a
                    key={st.session_id}
                    href={`/result/${st.session_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-300 transition-colors"
                  >
                    <span>{st.student_name}</span>
                    <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* PART II DETAILED PER-STUDENT SUBITEM TABLE */
        <div className="pt-3 space-y-2.5">
          {activePart2.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                    <th className="pb-2 pr-3">Học sinh</th>
                    {subKeys.map((sk) => (
                      <th key={sk.label} className="pb-2 px-2 text-center font-mono">
                        Ý {sk.label}) <span className="text-blue-400">[{sk.key}]</span>
                      </th>
                    ))}
                    <th className="pb-2 px-3">Tóm tắt đúng / sai</th>
                    <th className="pb-2 text-right">Kết quả</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {activePart2.map((st) => {
                    const correctArr = st.correct_items || [];
                    const wrongArr = st.wrong_items || [];
                    const unansArr = st.unanswered_items || [];
                    const subs = st.subitems || [];
                    const totalSubs = st.total_subitems || subKeys.length || 4;
                    const cCount = st.correct_subitems_count ?? correctArr.length;

                    return (
                      <tr key={st.session_id} className="hover:bg-slate-900/60">
                        <td className="py-2 pr-3 whitespace-nowrap">
                          <a
                            href={`/result/${st.session_id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-white hover:text-blue-400 hover:underline"
                          >
                            {st.student_name}
                            <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                          </a>
                          <div className="text-[10px] text-slate-500">{st.student_class}</div>
                        </td>
                        {subs.map((si) => (
                          <td key={si.label} className="py-2 px-2 text-center">
                            {si.is_correct === true ? (
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 font-mono text-[11px] font-bold">
                                {si.chosen} ✓
                              </span>
                            ) : si.is_correct === false ? (
                              <span
                                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-300 font-mono text-[11px] font-bold"
                                title={`HS chọn ${si.chosen}, đáp án chuẩn là ${si.expected}`}
                              >
                                {si.chosen} ✗
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-slate-500 font-mono text-[11px]">
                                —
                              </span>
                            )}
                          </td>
                        ))}
                        <td className="py-2 px-3 text-[11px]">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            {correctArr.length > 0 && (
                              <span className="text-emerald-400 font-medium">
                                Đúng: <strong className="font-mono">{correctArr.join(', ')}</strong>
                              </span>
                            )}
                            {wrongArr.length > 0 && (
                              <span className="text-rose-400 font-medium">
                                Sai: <strong className="font-mono">{wrongArr.join(', ')}</strong>
                              </span>
                            )}
                            {unansArr.length > 0 && (
                              <span className="text-slate-500">
                                Bỏ trống: <span className="font-mono">{unansArr.join(', ')}</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono font-bold text-[11px] ${
                              cCount >= totalSubs
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : cCount > 0
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {cCount}/{totalSubs} ý
                            {st.score_awarded !== undefined && ` • ${st.score_awarded.toFixed(2)}đ`}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs italic text-slate-500">
              Không có thí sinh nào chọn làm câu thuộc phân ban này.
            </p>
          )}

          {branchSkippedPart2.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-[11px] text-slate-400">
              <span className="font-semibold text-slate-300">
                Không chọn nhánh này ({branchSkippedPart2.length}):{' '}
              </span>
              {branchSkippedPart2.map((st) => st.student_name).join(', ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
