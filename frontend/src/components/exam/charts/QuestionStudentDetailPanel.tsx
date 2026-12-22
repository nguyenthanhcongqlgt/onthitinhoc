import React, { useState } from 'react';
import { QuestionBreakdown, QuestionStudentDetail } from '../../../types';
import { MathFormula } from '../MathFormula';
import { CodeViewer } from '../CodeViewer';
import {
  CheckCircle2,
  XCircle,
  MinusCircle,
  ExternalLink,
  X,
  Layers,
  Check,
  ChevronDown,
  ChevronUp,
  Lightbulb,
} from 'lucide-react';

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
  showStudentSection?: boolean;
}

export const QuestionStudentDetailPanel: React.FC<PanelProps> = ({
  question,
  onClose,
  compact = false,
  showStudentSection = true,
}) => {
  const [showExplanation, setShowExplanation] = useState(false);

  const details: QuestionStudentDetail[] = question.student_details || [];
  const isPart1 = question.part_type === 'PART_I';
  const options = question.options || [];
  const questionContent = question.content || question.full_content || question.content_snippet || '';
  const hasAnyExplanation = Boolean(
    question.explanation?.trim() || options.some((o) => o.explanation?.trim())
  );

  const correctStudents = details.filter((d) => d.status === 'CORRECT');
  const wrongStudents = details.filter((d) => d.status === 'WRONG');
  const skippedStudents = details.filter((d) => d.status === 'SKIPPED');

  const activePart2 = details.filter((d) => !d.is_branch_skipped);
  const branchSkippedPart2 = details.filter((d) => d.is_branch_skipped);
  const subKeys = question.subitem_keys || [];
  const totalStudents = question.active_students_count ?? (
    question.correct_count + question.wrong_count + question.partial_count + question.skipped_count
  );

  return (
    <div
      className={`rounded-2xl border border-indigo-200 dark:border-indigo-500/40 bg-white dark:bg-slate-950/90 shadow-lg dark:shadow-xl min-w-0 ${
        compact ? 'p-3.5 sm:p-4' : 'p-4 mt-4'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
              <Layers className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              {formatQuestionFullTitle(question)}
            </span>
            {isPart1 && question.correct_answer && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-mono font-bold">
                Đáp án đúng: {question.correct_answer}
              </span>
            )}
            {!isPart1 && subKeys.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">Đáp án chuẩn:</span>
                {subKeys.map((sk) => (
                  <span
                    key={sk.label}
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${
                      sk.key === 'Đ'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {sk.label}: {sk.key}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            title="Đóng chi tiết câu hỏi"
            aria-label="Đóng chi tiết câu hỏi"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Full Question Content (supports Images + Lightbox, LaTeX, Markdown, Code) */}
      <div className="pt-3 space-y-3 min-w-0">
        {questionContent && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3.5 text-sm text-slate-900 dark:text-slate-100 leading-relaxed min-w-0 break-words [overflow-wrap:anywhere]">
            <MathFormula text={questionContent} allowRunCode={false} />
          </div>
        )}

        {question.code_snippet && question.code_snippet.trim() !== '' && (
          <div className="min-w-0">
            <CodeViewer
              code={question.code_snippet}
              language={question.code_language || 'python'}
              fontSize="sm"
              allowRunCode={false}
            />
          </div>
        )}

        {/* Full Answer Options */}
        {options.length > 0 && (
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              <span>{isPart1 ? 'Các phương án trả lời' : 'Các mệnh đề Đúng / Sai'}</span>
              {totalStudents > 0 && (
                <span className="font-normal normal-case text-slate-500">
                  Thống kê trên {totalStudents} học sinh
                </span>
              )}
            </div>

            {isPart1 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 min-w-0">
                {options.map((opt) => {
                  const selCount = opt.selected_count ?? 0;
                  const selPct = opt.selected_percentage ?? 0;
                  const isCorrect = opt.is_correct;

                  return (
                    <div
                      key={opt.id}
                      className={`rounded-xl border p-3 transition-colors min-w-0 flex flex-col gap-2 ${
                        isCorrect
                          ? 'border-emerald-300 dark:border-emerald-500/50 bg-emerald-50/70 dark:bg-emerald-500/10'
                          : selCount > 0
                          ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/80'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                            isCorrect
                              ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </span>
                        <div className="min-w-0 flex-1 text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed break-words [overflow-wrap:anywhere]">
                          <MathFormula text={opt.content || ''} allowRunCode={false} />
                          {opt.code_snippet && opt.code_snippet.trim() !== '' && (
                            <CodeViewer
                              code={opt.code_snippet}
                              language={question.code_language || 'python'}
                              fontSize="sm"
                              className="!my-1.5"
                              allowRunCode={false}
                            />
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 dark:border-slate-800/70">
                        {isCorrect ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Đáp án đúng
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500">Phương án nhiễu</span>
                        )}
                        <span
                          className={`text-[11px] font-mono font-semibold ${
                            isCorrect
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : selCount > 0
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {selCount} HS chọn ({selPct}%)
                        </span>
                      </div>

                      <div className="h-1.5 w-full rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isCorrect ? 'bg-emerald-500' : 'bg-rose-500/85'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, selPct))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2 min-w-0">
                {options.map((opt) => {
                  const okCount = opt.correct_count ?? 0;
                  const errCount = opt.wrong_count ?? 0;
                  const okPct = opt.correct_percentage ?? 0;
                  const trueCount = opt.true_count ?? 0;
                  const falseCount = opt.false_count ?? 0;
                  const unansCount = opt.unanswered_count ?? 0;

                  return (
                    <div
                      key={opt.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-3 min-w-0 space-y-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 min-w-0">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300">
                            {opt.label})
                          </span>
                          <div className="min-w-0 flex-1 text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed break-words [overflow-wrap:anywhere]">
                            <MathFormula text={opt.content || ''} allowRunCode={false} />
                            {opt.code_snippet && opt.code_snippet.trim() !== '' && (
                              <CodeViewer
                                code={opt.code_snippet}
                                language={question.code_language || 'python'}
                                fontSize="sm"
                                className="!my-1.5"
                                allowRunCode={false}
                              />
                            )}
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 self-start ${
                            opt.is_correct
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {opt.is_correct ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              Đáp án: ĐÚNG
                            </>
                          ) : (
                            <>
                              <X className="h-3.5 w-3.5" />
                              Đáp án: SAI
                            </>
                          )}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-1.5 border-t border-slate-200/80 dark:border-slate-800/70 text-[11px]">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold font-mono">
                            Đúng: {okCount} ({okPct}%)
                          </span>
                          <span className="text-rose-700 dark:text-rose-400 font-semibold font-mono">
                            Sai: {errCount}
                          </span>
                          {unansCount > 0 && (
                            <span className="text-slate-500 font-mono">Bỏ trống: {unansCount}</span>
                          )}
                        </div>
                        <span className="text-slate-600 dark:text-slate-400 font-mono">
                          HS chọn: <strong className="text-slate-900 dark:text-slate-200">Đ ({trueCount})</strong> •{' '}
                          <strong className="text-slate-900 dark:text-slate-200">S ({falseCount})</strong>
                        </span>
                      </div>

                      <div className="h-1.5 w-full rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            okPct >= 70
                              ? 'bg-emerald-500'
                              : okPct >= 40
                              ? 'bg-blue-500'
                              : 'bg-rose-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, okPct))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Collapsible Explanation */}
        {hasAnyExplanation && (
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/25 bg-indigo-50/70 dark:bg-indigo-950/25 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowExplanation((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/70 dark:hover:bg-indigo-500/10 transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                <Lightbulb className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                Hướng dẫn giải chi tiết
              </span>
              {showExplanation ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            {showExplanation && (
              <div className="px-3.5 pb-3 pt-1 space-y-2 border-t border-indigo-200/80 dark:border-indigo-500/20 text-xs text-slate-800 dark:text-slate-200 leading-relaxed min-w-0 break-words [overflow-wrap:anywhere]">
                {question.explanation && question.explanation.trim() !== '' && (
                  <MathFormula text={question.explanation} allowRunCode={false} />
                )}
                {options.some((o) => o.explanation && o.explanation.trim() !== '') && (
                  <div className="space-y-1.5 pt-1.5 border-t border-indigo-200/70 dark:border-indigo-500/15">
                    {options.map((opt) =>
                      opt.explanation && opt.explanation.trim() !== '' ? (
                        <div
                          key={opt.id}
                          className="pl-2.5 border-l-2 border-indigo-500/70 py-0.5 text-slate-700 dark:text-slate-300"
                        >
                          <span className="font-bold text-indigo-800 dark:text-indigo-200">
                            {isPart1
                              ? `Phương án ${opt.label}: `
                              : `Ý ${opt.label}) (${opt.is_correct ? 'ĐÚNG' : 'SAI'}): `}
                          </span>
                          <MathFormula text={opt.explanation} allowRunCode={false} />
                        </div>
                      ) : null
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Per-student details */}
      {showStudentSection && (
        <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          {details.length === 0 ? (
            <div className="py-2 text-center text-[11px] text-slate-500">
              Danh sách chi tiết từng học sinh chỉ hiển thị với đề HSG hoặc nhóm ≤ 20 bài nộp.
            </div>
          ) : isPart1 ? (
            /* PART I DETAIL GRID */
            <div className={`grid grid-cols-1 ${skippedStudents.length > 0 ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-3`}>
              {/* Correct */}
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-500/5 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-2">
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
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-100/80 dark:bg-emerald-500/15 hover:bg-emerald-200/80 dark:hover:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/30 text-[11px] text-emerald-900 dark:text-emerald-200 transition-colors"
                        title={`Mở bài làm của ${st.student_name} (${st.student_class})`}
                      >
                        <span className="font-semibold">{st.student_name}</span>
                        <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300/80">({st.chosen_label})</span>
                        <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Wrong */}
              <div className="rounded-xl border border-rose-200 dark:border-rose-500/25 bg-rose-50/60 dark:bg-rose-500/5 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-400 mb-2">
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
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-100/80 dark:bg-rose-500/15 hover:bg-rose-200/80 dark:hover:bg-rose-500/25 border border-rose-300 dark:border-rose-500/30 text-[11px] text-rose-900 dark:text-rose-200 transition-colors"
                        title={`Mở bài làm của ${st.student_name} (${st.student_class})`}
                      >
                        <span className="font-semibold">{st.student_name}</span>
                        <span className="px-1 rounded bg-rose-200/80 dark:bg-rose-500/30 text-[10px] font-mono font-bold text-rose-900 dark:text-rose-100">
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
                <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 bg-slate-100/80 dark:bg-slate-800/40 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">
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
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300 transition-colors"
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
            <div className="space-y-2.5">
              {activePart2.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase text-slate-500 dark:text-slate-400">
                        <th className="pb-2 pr-3">Học sinh</th>
                        {subKeys.map((sk) => (
                          <th key={sk.label} className="pb-2 px-2 text-center font-mono">
                            Ý {sk.label}) <span className="text-blue-600 dark:text-blue-400">[{sk.key}]</span>
                          </th>
                        ))}
                        <th className="pb-2 px-3">Tóm tắt đúng / sai</th>
                        <th className="pb-2 text-right">Kết quả</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/60">
                      {activePart2.map((st) => {
                        const correctArr = st.correct_items || [];
                        const wrongArr = st.wrong_items || [];
                        const unansArr = st.unanswered_items || [];
                        const subs = st.subitems || [];
                        const totalSubs = st.total_subitems || subKeys.length || 4;
                        const cCount = st.correct_subitems_count ?? correctArr.length;

                        return (
                          <tr key={st.session_id} className="hover:bg-slate-100/70 dark:hover:bg-slate-900/60">
                            <td className="py-2 pr-3 whitespace-nowrap">
                              <a
                                href={`/result/${st.session_id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 hover:underline"
                              >
                                {st.student_name}
                                <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                              </a>
                              <div className="text-[10px] text-slate-500">{st.student_class}</div>
                            </td>
                            {subs.map((si) => (
                              <td key={si.label} className="py-2 px-2 text-center">
                                {si.is_correct === true ? (
                                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-bold">
                                    {si.chosen} ✓
                                  </span>
                                ) : si.is_correct === false ? (
                                  <span
                                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 font-mono text-[11px] font-bold"
                                    title={`HS chọn ${si.chosen}, đáp án chuẩn là ${si.expected}`}
                                  >
                                    {si.chosen} ✗
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 font-mono text-[11px]">
                                    —
                                  </span>
                                )}
                              </td>
                            ))}
                            <td className="py-2 px-3 text-[11px]">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                {correctArr.length > 0 && (
                                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                    Đúng: <strong className="font-mono">{correctArr.join(', ')}</strong>
                                  </span>
                                )}
                                {wrongArr.length > 0 && (
                                  <span className="text-rose-700 dark:text-rose-400 font-medium">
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
                                    ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    : cCount > 0
                                    ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                    : 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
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
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/60 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-300">
                    Không chọn nhánh này ({branchSkippedPart2.length}):{' '}
                  </span>
                  {branchSkippedPart2.map((st) => st.student_name).join(', ')}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
