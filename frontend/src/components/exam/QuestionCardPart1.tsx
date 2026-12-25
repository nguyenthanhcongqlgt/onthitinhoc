import React from 'react';
import { QuestionMasked } from '../../types';
import { CodeViewer } from './CodeViewer';
import { MathFormula } from './MathFormula';
import { Star, CheckCircle2, Ban, Flag } from 'lucide-react';

interface QuestionCardPart1Props {
  question: QuestionMasked;
  selectedOptionId: number | null;
  onSelectOption: (questionId: number, optionId: number) => void;
  isFlagged?: boolean;
  onToggleFlag?: (questionId: number) => void;
  onReportQuestion?: (question: QuestionMasked) => void;
  eliminatedOptionIds?: number[];
  onToggleEliminate?: (questionId: number, optionId: number) => void;
  fontSize?: 'sm' | 'md' | 'lg';
  allowRunCode?: boolean;
  showAnswerKey?: boolean;
}

export const QuestionCardPart1: React.FC<QuestionCardPart1Props> = React.memo(({
  question,
  selectedOptionId,
  onSelectOption,
  isFlagged = false,
  onToggleFlag,
  onReportQuestion,
  eliminatedOptionIds = [],
  onToggleEliminate,
  fontSize = 'md',
  allowRunCode = true,
  showAnswerKey = false,
}) => {
  const contentFontClass =
    fontSize === 'sm' ? 'text-base' : fontSize === 'lg' ? 'text-xl leading-relaxed' : 'text-lg leading-relaxed';
  const optionFontClass =
    fontSize === 'sm' ? 'text-sm' : fontSize === 'lg' ? 'text-lg' : 'text-base';

  return (
    <div
      className={`rounded-3xl border transition-all duration-200 p-5 sm:p-7 shadow-sm ${
        isFlagged
          ? 'border-amber-400 bg-amber-50/30 dark:bg-amber-950/20 shadow-amber-500/10 ring-2 ring-amber-400/30'
          : selectedOptionId !== null
          ? 'border-blue-300 dark:border-blue-500/50 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-400/70 hover:shadow-md'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3.5 mb-4">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-xl font-bold text-sm shadow-sm transition-colors ${
              selectedOptionId !== null
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {question.display_number}
          </span>
          <div>
            <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
              Câu {question.display_number}
            </span>
            <span className="ml-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hidden sm:inline">
              (Phần I • Trắc nghiệm 4 lựa chọn)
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

          <span className="inline-flex items-center rounded-xl bg-blue-50 dark:bg-blue-500/15 px-3 py-1 text-xs font-bold text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-500/30">
            +{question.point !== undefined && question.point !== null ? question.point : 0.5} điểm
          </span>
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

      {/* 4 Options Grid */}
      <div className="mt-5 grid grid-cols-1 gap-3">
        {question.options.map((option) => {
          const isSelected = selectedOptionId === option.id;
          const isEliminated = eliminatedOptionIds.includes(option.id);
          const isCorrect = showAnswerKey && option.is_correct === true;

          return (
            <div key={option.id} className="group flex items-stretch gap-2 min-w-0">
              <button
                type="button"
                data-p1-option="true"
                aria-pressed={isSelected}
                onClick={() => onSelectOption(question.id, option.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (onToggleEliminate) {
                    onToggleEliminate(question.id, option.id);
                  }
                }}
                className={`flex-1 min-w-0 flex cursor-pointer items-start gap-3 rounded-2xl border p-3 text-left transition-all sm:p-4 ${
                  isCorrect
                    ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/35 ring-2 ring-emerald-500/50 shadow-sm'
                    : isEliminated
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-slate-400 dark:text-slate-500 opacity-70'
                    : isSelected
                    ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/40 ring-1 ring-blue-500 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 hover:border-blue-400 dark:hover:border-blue-500/60 hover:bg-blue-50/30 dark:hover:bg-slate-800/70'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl font-bold text-xs transition-all ${
                    isCorrect
                      ? 'bg-emerald-600 text-white shadow-md'
                      : isEliminated
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 line-through'
                      : isSelected
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 group-hover:border-blue-400 group-hover:text-blue-600 dark:group-hover:text-blue-300'
                  }`}
                >
                  {option.display_label}
                </span>

                <div
                  className={`flex-1 pt-0.5 font-medium leading-relaxed text-slate-800 dark:text-slate-100 ${optionFontClass} ${
                    isEliminated ? 'line-through text-slate-400 dark:text-slate-500' : ''
                  }`}
                >
                  <MathFormula text={option.content} allowRunCode={allowRunCode} />
                  {option.code_snippet && (
                    <CodeViewer
                      code={option.code_snippet}
                      language="python"
                      className="!my-1.5 !p-2 text-xs"
                      allowRunCode={allowRunCode}
                    />
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 self-center">
                  {isCorrect && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 shadow-xs">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Đáp án đúng</span>
                    </span>
                  )}

                  {isSelected && !isEliminated && !isCorrect && (
                    <CheckCircle2 className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                  )}
                </div>
              </button>

              {/* Strike-through / Elimination Toggle Button (outside option button to keep valid semantic HTML) */}
              {onToggleEliminate && (
                <button
                  type="button"
                  onClick={() => onToggleEliminate(question.id, option.id)}
                  aria-pressed={isEliminated}
                  aria-label={isEliminated ? `Hủy gạch bỏ phương án ${option.display_label}` : `Gạch bỏ phương án ${option.display_label}`}
                  className={`px-2.5 rounded-2xl border transition-all cursor-pointer shrink-0 flex items-center justify-center ${
                    isEliminated
                      ? 'border-red-300 dark:border-red-500/40 text-red-800 dark:text-red-400 bg-red-100 dark:bg-red-950/40 hover:bg-red-200 dark:hover:bg-red-900/50'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-500/40'
                  }`}
                  title={isEliminated ? 'Hủy gạch bỏ (Chuột phải)' : 'Gạch bỏ đáp án sai (Chuột phải)'}
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Teacher Answer Key / Explanation */}
      {showAnswerKey && (question.explanation || question.options.some((o) => o.explanation)) && (
        <div className="mt-5 p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-slate-800 dark:text-slate-200 text-xs shadow-xs">
          <div className="flex items-center gap-1.5 font-bold text-emerald-900 dark:text-emerald-300 mb-1.5 text-sm">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Hướng dẫn giải chi tiết:</span>
          </div>
          {question.explanation && (
            <div className="text-slate-700 dark:text-slate-300 leading-relaxed">
              <MathFormula text={question.explanation} allowRunCode={allowRunCode} />
            </div>
          )}
          {question.options.some((o) => o.explanation) && (
            <div className="mt-2.5 space-y-1.5 pt-2 border-t border-emerald-200/70 dark:border-emerald-800/50">
              {question.options.map((opt) =>
                opt.explanation ? (
                  <div key={opt.id} className="text-slate-700 dark:text-slate-300 leading-relaxed pl-2.5 border-l-2 border-emerald-500 py-0.5">
                    <span className="font-bold text-emerald-950 dark:text-emerald-200">{opt.display_label}: </span>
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
