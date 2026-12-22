import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { QuestionBreakdown, QuestionStudentDetail } from '../../../types';
import { formatQuestionAxisLabel, formatQuestionFullTitle } from './QuestionStudentDetailPanel';
import { useTheme } from '../../../context/ThemeContext';

interface Props {
  questions: QuestionBreakdown[];
  selectedQuestionId?: number | null;
  onSelectQuestion?: (question: QuestionBreakdown) => void;
}

const MAX_TOOLTIP_STUDENTS = 10;

const CustomTooltip = ({ active, payload }: any) => {
  if (!active || !payload || !payload.length) return null;

  const data: QuestionBreakdown | undefined = payload[0]?.payload;
  if (!data) return null;

  const details: QuestionStudentDetail[] = data.student_details || [];
  const hasDetails = details.length > 0;
  const isPart1 = data.part_type === 'PART_I';
  const subKeys = data.subitem_keys || [];

  // Part I groupings
  const p1Correct = isPart1 ? details.filter((d) => d.status === 'CORRECT') : [];
  const p1Wrong = isPart1 ? details.filter((d) => d.status === 'WRONG') : [];
  const p1Skipped = isPart1 ? details.filter((d) => d.status === 'SKIPPED') : [];

  // Part II groupings (prioritize mistakes when list is larger than MAX_TOOLTIP_STUDENTS)
  const p2ActiveRaw = !isPart1 ? details.filter((d) => !d.is_branch_skipped) : [];
  const p2BranchSkipped = !isPart1 ? details.filter((d) => d.is_branch_skipped) : [];
  const p2ActiveOrdered =
    p2ActiveRaw.length > MAX_TOOLTIP_STUDENTS
      ? [...p2ActiveRaw].sort((a, b) => (a.correct_subitems_count ?? 0) - (b.correct_subitems_count ?? 0))
      : p2ActiveRaw;
  const p2Shown = p2ActiveOrdered.slice(0, MAX_TOOLTIP_STUDENTS);
  const p2Overflow = Math.max(0, p2ActiveOrdered.length - p2Shown.length);

  return (
    <div
      className={`pointer-events-none bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-2xl text-xs text-slate-800 dark:text-slate-100 ${
        hasDetails ? 'w-[350px] max-w-[85vw]' : 'max-w-xs'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-1">
        <p className="font-bold text-slate-900 dark:text-white leading-snug">{formatQuestionFullTitle(data)}</p>
        {isPart1 && data.correct_answer && (
          <span className="shrink-0 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-500/20 border border-blue-200 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 font-mono text-[10px] font-bold">
            ĐA: {data.correct_answer}
          </span>
        )}
      </div>

      {!isPart1 && subKeys.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 mb-1.5">
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">ĐA:</span>
          {subKeys.map((sk) => (
            <span
              key={sk.label}
              className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold ${
                sk.key === 'Đ'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300'
              }`}
            >
              {sk.label}:{sk.key}
            </span>
          ))}
        </div>
      )}

      <p className="text-slate-600 dark:text-slate-300 text-[11px] mb-2 line-clamp-2">{data.content_snippet}</p>

      {/* Summary Counts Row */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-2 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold">
        <span className="text-emerald-700 dark:text-emerald-400">
          ✓ Đúng: {data.correct_count} ({data.correct_percentage}%)
        </span>
        <span className="text-rose-700 dark:text-rose-400">
          ✗ Sai: {data.wrong_count} ({data.wrong_percentage}%)
        </span>
        {data.partial_count > 0 && (
          <span className="text-amber-700 dark:text-amber-400">
            ◐ 1 phần: {data.partial_count} ({data.partial_percentage}%)
          </span>
        )}
        {data.skipped_count > 0 && (
          <span className="text-slate-600 dark:text-slate-400">
            ○ Bỏ qua: {data.skipped_count} ({data.skipped_percentage}%)
          </span>
        )}
      </div>

      {/* Per-student breakdown (HSG or <= 20 submissions) */}
      {hasDetails && (
        <div className="pt-2 space-y-1.5">
          {isPart1 ? (
            <>
              {p1Wrong.length > 0 && (
                <div className="text-[11px] leading-relaxed">
                  <span className="font-bold text-rose-700 dark:text-rose-400">✗ Làm sai ({p1Wrong.length}): </span>
                  <span className="text-rose-800 dark:text-rose-200">
                    {p1Wrong
                      .slice(0, MAX_TOOLTIP_STUDENTS)
                      .map((s) => `${s.student_name} (${s.chosen_label})`)
                      .join(', ')}
                    {p1Wrong.length > MAX_TOOLTIP_STUDENTS &&
                      ` +${p1Wrong.length - MAX_TOOLTIP_STUDENTS} HS khác`}
                  </span>
                </div>
              )}
              {p1Correct.length > 0 && (
                <div className="text-[11px] leading-relaxed">
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">✓ Làm đúng ({p1Correct.length}): </span>
                  <span className="text-emerald-800 dark:text-emerald-200">
                    {p1Correct
                      .slice(0, MAX_TOOLTIP_STUDENTS)
                      .map((s) => s.student_name)
                      .join(', ')}
                    {p1Correct.length > MAX_TOOLTIP_STUDENTS &&
                      ` +${p1Correct.length - MAX_TOOLTIP_STUDENTS} HS khác`}
                  </span>
                </div>
              )}
              {p1Skipped.length > 0 && (
                <div className="text-[11px] leading-relaxed">
                  <span className="font-bold text-slate-600 dark:text-slate-400">○ Bỏ qua ({p1Skipped.length}): </span>
                  <span className="text-slate-700 dark:text-slate-300">
                    {p1Skipped
                      .slice(0, MAX_TOOLTIP_STUDENTS)
                      .map((s) => s.student_name)
                      .join(', ')}
                    {p1Skipped.length > MAX_TOOLTIP_STUDENTS &&
                      ` +${p1Skipped.length - MAX_TOOLTIP_STUDENTS} HS khác`}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-1">
              {p2Shown.map((st) => {
                const subs = st.subitems || [];
                const totalSubs = st.total_subitems || subKeys.length || 4;
                const cCount = st.correct_subitems_count ?? 0;
                return (
                  <div
                    key={st.session_id}
                    className="flex items-center justify-between gap-2 text-[11px] py-0.5"
                  >
                    <span className="text-slate-800 dark:text-slate-100 font-medium truncate flex-1" title={st.student_name}>
                      {st.student_name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0 font-mono text-[10px]">
                      {subs.map((si) => (
                        <span
                          key={si.label}
                          className={`px-1 py-0.5 rounded font-bold border ${
                            si.is_correct === true
                              ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35'
                              : si.is_correct === false
                              ? 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/40'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {si.label}
                          {si.is_correct === true ? '✓' : si.is_correct === false ? `✗${si.chosen}` : '—'}
                        </span>
                      ))}
                    </div>
                    <span
                      className={`shrink-0 w-7 text-right font-mono font-bold text-[10px] ${
                        cCount >= totalSubs
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : cCount > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {cCount}/{totalSubs}
                    </span>
                  </div>
                );
              })}
              {p2Overflow > 0 && (
                <p className="text-[10px] text-indigo-700 dark:text-indigo-300 italic pt-0.5">
                  +{p2Overflow} học sinh khác — bấm vào cột để xem đầy đủ
                </p>
              )}
              {p2BranchSkipped.length > 0 && (
                <p className="text-[10px] text-slate-600 dark:text-slate-400 italic pt-0.5">
                  Không thi nhánh này ({p2BranchSkipped.length}):{' '}
                  {p2BranchSkipped
                    .slice(0, 6)
                    .map((s) => s.student_name)
                    .join(', ')}
                  {p2BranchSkipped.length > 6 ? ` +${p2BranchSkipped.length - 6}` : ''}
                </p>
              )}
            </div>
          )}

          <div className="pt-1.5 mt-1 border-t border-slate-200 dark:border-slate-700 text-[10px] text-indigo-700 dark:text-indigo-300 font-medium">
            Bấm vào cột để ghim danh sách chi tiết &amp; xem bài làm
          </div>
        </div>
      )}
    </div>
  );
};

export const QuestionBreakdownChart: React.FC<Props> = ({
  questions,
  selectedQuestionId,
  onSelectQuestion,
}) => {
  const { isDarkMode } = useTheme();
  const axisTickColor = isDarkMode ? '#94a3b8' : '#334155';
  const legendTextColor = isDarkMode ? '#cbd5e1' : '#334155';

  const chartData = questions.map((q) => ({
    ...q,
    name: formatQuestionAxisLabel(q),
    isSelected: selectedQuestionId === q.question_id,
  }));

  const handleChartClick = (state: any) => {
    if (!onSelectQuestion) return;
    const payload = state?.activePayload?.[0]?.payload as QuestionBreakdown | undefined;
    if (payload && payload.question_id) {
      onSelectQuestion(payload);
    }
  };

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={chartData}
        margin={{ top: 10, right: 10, left: 0, bottom: 5 }}
        onClick={handleChartClick}
        style={{ cursor: onSelectQuestion ? 'pointer' : 'default' }}
      >
        <XAxis
          dataKey="name"
          tick={{ fill: axisTickColor, fontSize: 10 }}
          interval={0}
          angle={chartData.length > 28 ? -35 : 0}
          textAnchor={chartData.length > 28 ? 'end' : 'middle'}
          height={chartData.length > 28 ? 36 : 24}
        />
        <YAxis
          domain={[0, 100]}
          tick={{ fill: axisTickColor, fontSize: 10 }}
          tickFormatter={(v) => `${v}%`}
          width={45}
        />
        <Tooltip
          content={<CustomTooltip />}
          cursor={{ fill: isDarkMode ? 'rgba(99, 102, 241, 0.14)' : 'rgba(99, 102, 241, 0.08)' }}
          allowEscapeViewBox={{ x: false, y: true }}
          wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }}
        />
        <Legend
          wrapperStyle={{ fontSize: '11px', color: axisTickColor }}
          formatter={(value: string) => <span style={{ color: legendTextColor }}>{value}</span>}
        />
        <Bar dataKey="correct_percentage" stackId="a" fill="#22c55e" name="Làm đúng" radius={[0, 0, 0, 0]} />
        <Bar dataKey="wrong_percentage" stackId="a" fill="#ef4444" name="Làm sai" />
        <Bar dataKey="partial_percentage" stackId="a" fill="#f59e0b" name="Đúng một phần" />
        <Bar dataKey="skipped_percentage" stackId="a" fill="#475569" name="Bỏ qua" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
};
