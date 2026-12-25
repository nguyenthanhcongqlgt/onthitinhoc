import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Cell,
} from 'recharts';
import { PerStudentScore } from '../../../types';
import { useTheme } from '../../../context/ThemeContext';

interface Props {
  students: PerStudentScore[];
  averagePercentage: number;
}

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-2xl text-xs text-slate-800 dark:text-slate-100">
        <p className="font-bold text-slate-900 dark:text-white mb-1">{data.student_name}</p>
        <p className="text-slate-600 dark:text-slate-400">Lớp: {data.student_class}</p>
        {data.total_score !== null ? (
          <>
            <p className="text-teal-700 dark:text-blue-400 font-bold font-mono mt-0.5">Điểm: {data.total_score}</p>
            <p className="text-emerald-700 dark:text-emerald-400 font-semibold font-mono">Tỉ lệ: {data.percentage}%</p>
          </>
        ) : (
          <p className="text-amber-700 dark:text-amber-400 font-semibold mt-0.5">Chưa làm bài</p>
        )}
      </div>
    );
  }
  return null;
};

export const StudentScoreBarChart: React.FC<Props> = ({ students, averagePercentage }) => {
  const { isDarkMode } = useTheme();
  const tickColor = isDarkMode ? '#cbd5e1' : '#334155';
  const aboveAvgColor = isDarkMode ? '#3b82f6' : '#008a73';
  const belowAvgColor = isDarkMode ? '#475569' : '#94a3b8';
  const refLineColor = isDarkMode ? '#fbbf24' : '#d97706';

  // Only show students who have submitted (have a percentage)
  const submittedStudents = students
    .filter((s) => s.percentage !== null && s.percentage !== undefined)
    .map((s) => ({
      ...s,
      displayName: (s.student_name || '').length > 12
        ? (s.student_name || '').substring(0, 10) + '...'
        : s.student_name || '',
    }));

  if (submittedStudents.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 dark:text-slate-400 text-sm">
        Chưa có học sinh nộp bài
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={submittedStudents} margin={{ top: 10, right: 10, left: 0, bottom: 60 }}>
        <XAxis
          dataKey="displayName"
          tick={{ fill: tickColor, fontSize: 11, fontWeight: 500 }}
          angle={-45}
          textAnchor="end"
          interval={0}
          height={70}
        />
        <YAxis
          domain={[0, 100]}
          tick={{ fill: tickColor, fontSize: 11, fontWeight: 500 }}
          tickFormatter={(v) => `${v}%`}
          width={46}
        />
        <Tooltip
          content={<CustomTooltip />}
          cursor={{ fill: isDarkMode ? 'rgba(99, 102, 241, 0.14)' : 'rgba(0, 138, 115, 0.08)' }}
        />
        <ReferenceLine
          y={averagePercentage}
          stroke={refLineColor}
          strokeDasharray="5 3"
          strokeWidth={2}
          label={{
            value: `TB: ${averagePercentage.toFixed(1)}%`,
            position: 'right',
            fill: refLineColor,
            fontSize: 11.5,
            fontWeight: 700,
          }}
        />
        <Bar dataKey="percentage" radius={[4, 4, 0, 0]} maxBarSize={40}>
          {submittedStudents.map((entry, index) => (
            <Cell
              key={`cell-${index}`}
              fill={entry.percentage! >= averagePercentage ? aboveAvgColor : belowAvgColor}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
};
