import React from 'react';
import { QuestionMasked } from '../../types';
import { CodeViewer } from './CodeViewer';
import { MathFormula } from './MathFormula';
import { Check, X, Star, Flag, CheckCircle2 } from 'lucide-react';

interface QuestionCardPart2Props {
  question: QuestionMasked;
  subAnswers: Record<string, boolean>; // { [optionId]: true/false }
  onSelectSubAnswer: (questionId: number, optionId: number, value: boolean) => void;
  isFlagged?: boolean;
  onToggleFlag?: (questionId: number) => void;
  onReportQuestion?: (question: QuestionMasked) => void;
  fontSize?: 'sm' | 'md' | 'lg';
  allowRunCode?: boolean;
  showAnswerKey?: boolean;
  matrixRules?: Record<string, number>;
}

export const QuestionCardPart2: React.FC<QuestionCardPart2Props> = React.memo(({
  question,
  subAnswers,
  onSelectSubAnswer,
  isFlagged = false,
  onToggleFlag,
  onReportQuestion,
  fontSize = 'md',
  allowRunCode = true,
  showAnswerKey = false,
  matrixRules,
}) => {
  const branchName =
    question.branch === 'CS'
      ? 'Khoa học Máy tính (CS)'
      : question.branch === 'ICT'
      ? 'Tin học Ứng dụng (ICT)'
      : 'Phần Chung (Bắt buộc)';

  const contentFontClass =
    fontSize === 'sm' ? 'text-base' : fontSize === 'lg' ? 'text-xl leading-relaxed' : 'text-lg leading-relaxed';
  const optionFontClass =
    fontSize === 'sm' ? 'text-sm' : fontSize === 'lg' ? 'text-lg' : 'text-base';

  const maxPt = question.point !== undefined && question.point !== null ? question.point : 2.0;
  const r1 = matrixRules?.['1'] ?? Number((maxPt * 0.1).toFixed(2));
  const r2 = matrixRules?.['2'] ?? Number((maxPt * 0.25).toFixed(2));
  const r3 = matrixRules?.['3'] ?? Number((maxPt * 0.5).toFixed(2));
  const r4 = matrixRules?.['4'] ?? maxPt;

  return (
    <div
      className={`rounded-3xl border transition-all duration-200 p-5 sm:p-7 shadow-sm ${
        isFlagged
          ? 'border-amber-400 bg-amber-50/30 dark:bg-amber-950/20 shadow-amber-500/10 ring-2 ring-amber-400/30'
          : 'border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-500/60 hover:shadow-md'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between border-b border-indigo-100 dark:border-slate-800 pb-3.5 mb-4 gap-2">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 font-bold text-white shadow-sm text-sm">
            {question.display_number}
          </span>
          <div>
            <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
              Câu {question.display_number}
            </span>
            <span className="ml-2 inline-flex items-center rounded-lg bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-0.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-500/30">
              {branchName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Flag for Review Button */}
          {onToggleFlag && (
            <button
              type="button"
              onClick={() => onToggleFlag(question.id)}
              aria-pressed={isFlagged}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                isFlagged
                  ? 'bg-amber-400 text-slate-950 shadow-sm font-bold ring-1 ring-amber-500'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-amber-500/15 hover:text-amber-700 dark:hover:text-amber-300'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${isFlagged ? 'fill-slate-950' : ''}`} aria-hidden="true" />
              <span>{isFlagged ? 'Đã gắn cờ' : 'Gắn cờ'}</span>
            </button>
          )}

          {/* Report Question Dispute Button */}
          {onReportQuestion && (
            <button
              type="button"
              onClick={() => onReportQuestion(question)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-all border border-transparent hover:border-red-100 dark:hover:border-red-500/30 cursor-pointer"
              title="Báo lỗi câu hỏi hoặc sai đáp án"
            >
              <Flag className="h-3.5 w-3.5 text-red-500 dark:text-red-400" aria-hidden="true" />
              <span className="hidden sm:inline">Báo lỗi</span>
            </button>
          )}

          <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 px-3 py-1 rounded-xl border border-indigo-100 dark:border-indigo-500/30">
            <span>+{maxPt} điểm</span>
            <span className="hidden md:inline text-indigo-600 dark:text-indigo-300/80 font-normal">
              (1ý={r1}đ • 2ý={r2}đ • 3ý={r3}đ • 4ý={r4}đ)
            </span>
          </div>
        </div>
      </div>

      {/* Question Content */}
      <div className={`min-w-0 break-words [overflow-wrap:anywhere] text-slate-900 dark:text-slate-100 font-medium leading-relaxed mb-3 ${contentFontClass}`}>
        <MathFormula text={question.content} allowRunCode={allowRunCode} />
      </div>

      {/* Code Snippet if any */}
      {question.code_snippet && (
        <CodeViewer
          code={question.code_snippet}
          language={question.code_language || 'python'}
          fontSize={fontSize}
          allowRunCode={allowRunCode}
        />
      )}

      {/* Sub-items Table (a, b, c, d with True/False buttons) */}
      <div className="mt-5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
          <span>Xác định tính Đúng / Sai của từng mệnh đề dưới đây:</span>
          <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
            {Object.keys(subAnswers).length}/4 ý đã chọn
          </span>
        </div>

        {question.options.map((option) => {
          const optKey = String(option.id);
          const currentAnswer = subAnswers[optKey]; // true, false, or undefined

          return (
            <div
              key={option.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-4 transition-all ${
                currentAnswer !== undefined
                  ? 'border-indigo-300 dark:border-indigo-500/50 bg-indigo-50/50 dark:bg-indigo-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-start gap-3.5 flex-1 min-w-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 font-bold text-xs text-slate-800 dark:text-slate-200 border border-transparent dark:border-slate-700">
                  {option.display_label})
                </span>
                <div className={`min-w-0 flex-1 break-words [overflow-wrap:anywhere] font-medium text-slate-900 dark:text-slate-100 pt-0.5 leading-relaxed ${optionFontClass}`}>
                  <MathFormula text={option.content} allowRunCode={allowRunCode} />
                  {option.code_snippet && (
                    <CodeViewer
                      code={option.code_snippet}
                      language="python"
                      className="!my-1 !p-2 text-xs"
                      allowRunCode={allowRunCode}
                    />
                  )}
                </div>
              </div>

              {/* Correct Answer Badge (Preview mode) & True / False Buttons */}
              <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center flex-wrap sm:flex-nowrap">
                {showAnswerKey && option.is_correct !== undefined && option.is_correct !== null && (
                  <span
                    className={`px-2.5 py-1 rounded-xl text-xs font-bold border shadow-xs flex items-center gap-1 shrink-0 ${
                      option.is_correct
                        ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                        : 'bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-500/40'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Đáp án: {option.is_correct ? 'ĐÚNG' : 'SAI'}</span>
                  </span>
                )}

                <button
                  type="button"
                  aria-pressed={currentAnswer === true}
                  onClick={() => onSelectSubAnswer(question.id, option.id, true)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    currentAnswer === true
                      ? 'bg-emerald-600 text-white shadow-md ring-2 ring-emerald-600/30'
                      : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/40'
                  }`}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  ĐÚNG
                </button>

                <button
                  type="button"
                  aria-pressed={currentAnswer === false}
                  onClick={() => onSelectSubAnswer(question.id, option.id, false)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    currentAnswer === false
                      ? 'bg-red-600 text-white shadow-md ring-2 ring-red-600/30'
                      : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-red-500 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50/50 dark:hover:bg-red-950/40'
                  }`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  SAI
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Teacher Answer Key / Explanation */}
      {showAnswerKey && (question.explanation || question.options.some((o) => o.explanation)) && (
        <div className="mt-5 p-4 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/50 text-slate-800 dark:text-slate-200 text-xs shadow-xs">
          <div className="flex items-center gap-1.5 font-bold text-indigo-900 dark:text-indigo-300 mb-1.5 text-sm">
            <CheckCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span>Hướng dẫn giải chi tiết:</span>
          </div>
          {question.explanation && (
            <div className="text-slate-700 dark:text-slate-300 leading-relaxed">
              <MathFormula text={question.explanation} allowRunCode={allowRunCode} />
            </div>
          )}
          {question.options.some((o) => o.explanation) && (
            <div className="mt-2.5 space-y-1.5 pt-2 border-t border-indigo-200/70 dark:border-indigo-800/50">
              {question.options.map((opt) =>
                opt.explanation ? (
                  <div key={opt.id} className="text-slate-700 dark:text-slate-300 leading-relaxed pl-2.5 border-l-2 border-indigo-500 py-0.5">
                    <span className="font-bold text-indigo-950 dark:text-indigo-200">
                      Ý {opt.display_label}) ({opt.is_correct ? 'ĐÚNG' : 'SAI'}):{' '}
                    </span>
                    <MathFormula text={opt.explanation} allowRunCode={allowRunCode} />
                  </div>
                ) : null
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
