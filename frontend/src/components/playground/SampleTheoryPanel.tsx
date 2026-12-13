import React from 'react';
import { BookOpen, ChevronDown, ChevronUp, Code2, Lightbulb, Play, AlertTriangle } from 'lucide-react';
import { CodeSampleItem } from '../../services/codeRunner';

interface SampleTheoryPanelProps {
  sample: CodeSampleItem | null;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onApplyExample: (exampleCode: string, secondaryCode?: string) => void;
}

export const SampleTheoryPanel: React.FC<SampleTheoryPanelProps> = ({
  sample,
  isExpanded,
  onToggleExpand,
  onApplyExample,
}) => {
  if (!sample) return null;
  const theory = sample.theory;

  return (
    <div className="border-b border-slate-800/90 bg-slate-900/55 shrink-0">
      {/* Compact Header Strip */}
      <button
        type="button"
        onClick={onToggleExpand}
        className="w-full flex items-center justify-between gap-3 px-4 py-2 text-left hover:bg-slate-800/40 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/35 text-[11px] font-bold text-indigo-300 shrink-0">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Lý thuyết &amp; Ví dụ</span>
          </span>
          <span className="text-xs font-bold text-slate-200 truncate">{sample.title}</span>
          <span className="hidden md:inline text-[11px] text-slate-400 truncate">
            — {sample.description}
          </span>
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-300 shrink-0">
          <span>{isExpanded ? 'Thu gọn' : 'Xem giải thích'}</span>
          {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {/* Expandable Theory + Syntax + Key Points + Examples Body */}
      {isExpanded && theory && (
        <div className="border-t border-slate-800/80 bg-slate-950/75 px-4 py-3 max-h-64 overflow-y-auto space-y-3 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* Left: Concept + Key points */}
            <div className="space-y-2.5">
              <div className="rounded-xl border border-indigo-900/60 bg-indigo-950/30 p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-indigo-300 text-[11px] uppercase tracking-wide">
                  <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
                  <span>Giải thích lý thuyết</span>
                </div>
                <p className="text-slate-200 leading-relaxed">{theory.concept}</p>
              </div>

              {theory.keyPoints && theory.keyPoints.length > 0 && (
                <div className="rounded-xl border border-amber-900/50 bg-amber-950/20 p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-amber-300 text-[11px] uppercase tracking-wide">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    <span>Lưu ý trọng tâm</span>
                  </div>
                  <ul className="space-y-1 text-slate-300 list-disc pl-4 leading-relaxed">
                    {theory.keyPoints.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Right: Syntax + Runnable Examples */}
            <div className="space-y-2.5">
              {theory.syntax && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-300 text-[11px] uppercase tracking-wide">
                    <Code2 className="h-3.5 w-3.5" />
                    <span>Cú pháp tổng quát</span>
                  </div>
                  <pre className="font-mono text-[11px] text-emerald-200 whitespace-pre-wrap overflow-x-auto leading-relaxed">
                    {theory.syntax}
                  </pre>
                </div>
              )}

              {theory.examples && theory.examples.length > 0 && (
                <div className="space-y-2">
                  {theory.examples.map((ex, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-sky-300 text-[11px]">{ex.label}</span>
                        <button
                          type="button"
                          onClick={() => onApplyExample(ex.code, ex.secondaryCode)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-[11px] font-bold text-emerald-300 hover:bg-emerald-600/35 transition-colors"
                          title="Nạp ví dụ này vào trình soạn thảo để chạy thử"
                        >
                          <Play className="h-3 w-3 fill-emerald-300" />
                          <span>Nạp vào Editor</span>
                        </button>
                      </div>
                      <pre className="font-mono text-[11px] text-slate-200 bg-slate-950/80 rounded-lg p-2 border border-slate-800/80 whitespace-pre-wrap overflow-x-auto leading-relaxed">
                        {ex.code}
                      </pre>
                      {ex.note && <p className="text-[11px] text-slate-400 italic">💡 {ex.note}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
