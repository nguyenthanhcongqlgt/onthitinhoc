import React, { useState } from 'react';
import { ThptAnalyticsData } from '../../types';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  Cpu,
  Globe,
  Layers,
  Target,
  TrendingUp,
} from 'lucide-react';

interface Props {
  thptAnalytics: ThptAnalyticsData;
  averageScore: number;
  totalSubmissions: number;
}

export const ThptReportPanel: React.FC<Props> = ({
  thptAnalytics,
  averageScore,
  totalSubmissions,
}) => {
  const [stepMode, setStepMode] = useState<'05' | '025'>('05');

  const bins = stepMode === '05' ? thptAnalytics.fine_distribution_05 : thptAnalytics.fine_distribution_025;
  const maxScale = thptAnalytics.max_scale || 10;

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="text-[11px] font-bold uppercase text-slate-400">Điểm Trung bình</div>
          <div className="mt-1 text-2xl font-black text-blue-400 font-mono">{averageScore.toFixed(2)}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Thang {maxScale}đ • {totalSubmissions} bài</div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="text-[11px] font-bold uppercase text-slate-400">Trung vị (Median)</div>
          <div className="mt-1 text-2xl font-black text-indigo-300 font-mono">{thptAnalytics.median_score.toFixed(2)}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Độ lệch chuẩn: {thptAnalytics.std_dev.toFixed(2)}</div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="text-[11px] font-bold uppercase text-slate-400">Mốc nhiều nhất (Mode)</div>
          <div className="mt-1 text-lg font-extrabold text-cyan-300 truncate">{thptAnalytics.mode_range}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Đỉnh phổ điểm</div>
        </div>
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4">
          <div className="text-[11px] font-bold uppercase text-emerald-300">Đạt (&ge; 50%) / Giỏi (&ge; 80%)</div>
          <div className="mt-1 text-xl font-black text-emerald-300 font-mono">
            {thptAnalytics.pass_rate}% <span className="text-slate-500 text-sm">/</span> {thptAnalytics.gioi_rate}%
          </div>
          <div className="text-[10px] text-emerald-200/80 mt-0.5">
            {thptAnalytics.pass_count} đạt • {thptAnalytics.kha_count} khá • {thptAnalytics.gioi_count} giỏi
          </div>
        </div>
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-4">
          <div className="text-[11px] font-bold uppercase text-rose-300">
            Điểm liệt (&le; {thptAnalytics.failing_threshold}đ)
          </div>
          <div className="mt-1 text-2xl font-black text-rose-400 font-mono">{thptAnalytics.failing_count}</div>
          <div className="text-[10px] text-rose-200/80 mt-0.5">
            Tỷ lệ: {thptAnalytics.failing_rate}% • &ge;90%: {thptAnalytics.high_9_count} • Tuyệt đối: {thptAnalytics.perfect_count}
          </div>
        </div>
      </div>

      {/* Failing Alert List */}
      {thptAnalytics.failing_students && thptAnalytics.failing_students.length > 0 && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/20 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
            <AlertTriangle className="h-4 w-4" />
            Danh sách thí sinh trong diện Điểm liệt (&le; {thptAnalytics.failing_threshold}đ) cần kèm cặp gấp:
          </div>
          <div className="flex flex-wrap gap-2">
            {thptAnalytics.failing_students.map((st) => (
              <span
                key={st.student_id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200"
              >
                <strong>{st.student_name}</strong>
                <span className="text-rose-300/80">({st.student_school} • {st.student_class})</span>
                <span className="font-mono font-bold text-rose-400">{st.total_score}đ</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Fine Histogram Chart */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-400" />
              Phổ điểm Chuẩn Bộ GD&ĐT
            </h3>
            <p className="text-[11px] text-slate-400">
              Phân bố số lượng thí sinh theo từng khoảng điểm chi tiết
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => setStepMode('05')}
              className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                stepMode === '05' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Bước {thptAnalytics.step_05}đ
            </button>
            <button
              type="button"
              onClick={() => setStepMode('025')}
              className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                stepMode === '025' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Bước {thptAnalytics.step_025}đ
            </button>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bins} margin={{ top: 10, right: 12, left: 0, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis
                dataKey="label"
                stroke="#94a3b8"
                fontSize={10}
                angle={stepMode === '025' ? -45 : 0}
                textAnchor={stepMode === '025' ? 'end' : 'middle'}
                interval={0}
              />
              <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#f8fafc',
                }}
                formatter={(value: any) => [`${value} thí sinh`, 'Số lượng']}
                labelFormatter={(lbl, payload) => {
                  const row = payload?.[0]?.payload;
                  return row ? `Khoảng điểm: ${row.range}đ` : `Mốc ${lbl}`;
                }}
              />
              <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                {bins.map((b, i) => {
                  const isFail = b.max <= thptAnalytics.failing_threshold + 1e-6;
                  const isHigh = b.min >= 0.8 * maxScale - 1e-6;
                  const fill = isFail ? '#f43f5e' : isHigh ? '#10b981' : '#3b82f6';
                  return <Cell key={i} fill={fill} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* CS vs ICT Branch Comparison */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Layers className="h-4 w-4 text-indigo-400" />
          Đối sánh Định hướng Phần II (CS vs ICT)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {[
            {
              key: 'CS' as const,
              title: 'Khoa học máy tính (CS)',
              icon: <Cpu className="h-4 w-4 text-cyan-400" />,
              border: 'border-cyan-500/30 bg-cyan-950/15',
            },
            {
              key: 'ICT' as const,
              title: 'Tin học ứng dụng (ICT)',
              icon: <Globe className="h-4 w-4 text-amber-400" />,
              border: 'border-amber-500/30 bg-amber-950/15',
            },
            {
              key: 'BOTH' as const,
              title: 'Làm cả hai nhánh (BOTH)',
              icon: <TrendingUp className="h-4 w-4 text-emerald-400" />,
              border: 'border-emerald-500/30 bg-emerald-950/15',
            },
          ].map((item) => {
            const stat = thptAnalytics.branch_comparison[item.key];
            return (
              <div key={item.key} className={`rounded-2xl border p-4 space-y-2 ${item.border}`}>
                <div className="flex items-center justify-between font-bold text-slate-100">
                  <span className="inline-flex items-center gap-1.5">{item.icon} {item.title}</span>
                  <span className="font-mono text-slate-300">{stat.count} TS</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300">
                  <div>TB tổng: <strong className="text-white font-mono">{stat.avg_total.toFixed(2)}</strong></div>
                  <div>TB P.II: <strong className="text-white font-mono">{stat.avg_part2.toFixed(2)}</strong></div>
                  <div>Cao nhất: <strong className="text-emerald-300 font-mono">{stat.highest_score.toFixed(2)}</strong></div>
                  <div>Đạt &ge;50%: <strong className="text-blue-300 font-mono">{stat.pass_rate}%</strong></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Difficulty & Competency Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Target className="h-4 w-4 text-amber-400" />
            Tỷ lệ Đúng theo 4 Mức độ Nhận thức
          </h3>
          <div className="space-y-3">
            {thptAnalytics.difficulty_breakdown.map((d) => (
              <div key={d.level} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">
                    {d.label} ({d.level}) <span className="text-slate-500">• {d.question_count} câu</span>
                  </span>
                  <span className="font-mono font-bold text-blue-300">{d.avg_correct_rate}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      d.avg_correct_rate >= 70
                        ? 'bg-emerald-500'
                        : d.avg_correct_rate >= 45
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.min(100, d.avg_correct_rate)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-emerald-400" />
            Tỷ lệ Đúng theo Miền năng lực Tin học
          </h3>
          <div className="space-y-3 max-h-64 overflow-y-auto custom-scrollbar pr-1">
            {thptAnalytics.competency_breakdown.map((c) => (
              <div key={c.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-slate-200 truncate">
                    {c.label} <span className="text-slate-500">({c.question_count} câu)</span>
                  </span>
                  <span className="font-mono font-bold text-indigo-300 shrink-0">{c.avg_correct_rate}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      c.avg_correct_rate >= 70
                        ? 'bg-emerald-500'
                        : c.avg_correct_rate >= 45
                        ? 'bg-indigo-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.min(100, c.avg_correct_rate)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
