import React, { useState, useEffect, useMemo } from 'react';
import { examsApi } from '../../services/api';
import {
  HsgReportData,
  QuestionStudentSubitem,
  AwardConfig,
  SchoolMedalTallyItem,
} from '../../types';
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
  SlidersHorizontal,
  Save,
  Trophy,
  Building2,
} from 'lucide-react';

interface Props {
  examId: number;
  selectedClass: string;
  selectedSchool?: string;
  canControl?: boolean;
  onSelectStudent: (studentId: number, studentName: string) => void;
}

const DEFAULT_AWARD_CFG: AwardConfig = {
  pct_first: 5,
  pct_second: 15,
  pct_third: 20,
  pct_honorable: 20,
  min_score: 0,
};

const AWARD_BADGE_META: Record<string, { label: string; className: string }> = {
  FIRST: {
    label: 'Giải Nhất',
    className: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  SECOND: {
    label: 'Giải Nhì',
    className: 'bg-slate-300/20 text-slate-200 border-slate-400/40',
  },
  THIRD: {
    label: 'Giải Ba',
    className: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  },
  HONORABLE: {
    label: 'Khuyến khích',
    className: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
  NONE: {
    label: '—',
    className: 'bg-slate-800/60 text-slate-500 border-slate-700/50',
  },
};

export const HsgReportPanel: React.FC<Props> = ({
  examId,
  selectedClass,
  selectedSchool = 'ALL',
  canControl = true,
  onSelectStudent,
}) => {
  const [report, setReport] = useState<HsgReportData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isSavingAwardCfg, setIsSavingAwardCfg] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [subSection, setSubSection] = useState<'SUMMARY' | 'PART1' | 'PART2' | 'GAPS'>('SUMMARY');
  const [awardConfig, setAwardConfig] = useState<AwardConfig>(DEFAULT_AWARD_CFG);
  const [awardScope, setAwardScope] = useState<'ALL' | 'FILTERED'>('ALL');
  const [showAwardConfig, setShowAwardConfig] = useState<boolean>(true);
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
        const res = await examsApi.getHsgReport(examId, selectedClass, {
          school: selectedSchool,
          award_scope: awardScope,
        });
        setReport(res);
        if (res.award_config) {
          setAwardConfig({
            pct_first: Number(res.award_config.pct_first ?? 5),
            pct_second: Number(res.award_config.pct_second ?? 15),
            pct_third: Number(res.award_config.pct_third ?? 20),
            pct_honorable: Number(res.award_config.pct_honorable ?? 20),
            min_score: Number(res.award_config.min_score ?? 0),
          });
        }
      } catch (err: any) {
        setError(err.response?.data?.detail || 'Không thể tải báo cáo đội tuyển HSG.');
      } finally {
        setIsLoading(false);
      }
    };
    loadHsgReport();
  }, [examId, selectedClass, selectedSchool, awardScope]);

  const handleSaveAwardConfig = async () => {
    setIsSavingAwardCfg(true);
    try {
      const res = await examsApi.updateAwardConfig(examId, awardConfig);
      if (res?.award_config) {
        setAwardConfig(res.award_config);
      }
      toast.success('Đã lưu tỷ lệ % xét giải HSG làm mặc định cho đề thi này!');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Không thể lưu cấu hình tỷ lệ % xét giải.');
    } finally {
      setIsSavingAwardCfg(false);
    }
  };

  const handleExportHsgExcel = async () => {
    setIsExporting(true);
    try {
      const blob = await examsApi.exportHsgExcel(examId, selectedClass, {
        school: selectedSchool,
        award_scope: awardScope,
        pct_first: awardConfig.pct_first,
        pct_second: awardConfig.pct_second,
        pct_third: awardConfig.pct_third,
        pct_honorable: awardConfig.pct_honorable,
        min_score: awardConfig.min_score,
      });
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Bao_cao_HSG_${examId}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Đã xuất file Excel Báo cáo HSG (5 sheet gồm Xét giải & Trường)!');
    } catch {
      toast.error('Xuất báo cáo Excel HSG thất bại.');
    } finally {
      setIsExporting(false);
    }
  };

  // Live recalculation matching backend compute_hsg_awards 1:1
  const liveAwardComputation = useMemo(() => {
    const rawStudents = report?.student_summaries || [];
    const n = rawStudents.length;
    const p1 = Math.max(0, Math.min(100, Number(awardConfig.pct_first) || 0));
    const p2 = Math.max(0, Math.min(100, Number(awardConfig.pct_second) || 0));
    const p3 = Math.max(0, Math.min(100, Number(awardConfig.pct_third) || 0));
    const p4 = Math.max(0, Math.min(100, Number(awardConfig.pct_honorable) || 0));
    const minScore = Math.max(0, Number(awardConfig.min_score) || 0);
    const totalPctConfig = Number((p1 + p2 + p3 + p4).toFixed(2));

    const q = (cumPct: number) => Math.floor((n * cumPct) / 100 + 0.5);
    const q1 = p1 > 0 ? q(p1) : 0;
    const q2 = p2 > 0 ? q(p1 + p2) : q1;
    const q3 = p3 > 0 ? q(p1 + p2 + p3) : q2;
    const q4 = p4 > 0 ? q(p1 + p2 + p3 + p4) : q3;

    const ranked = [...rawStudents].sort((a, b) => {
      const diff = (Number(b.total_score) || 0) - (Number(a.total_score) || 0);
      if (Math.abs(diff) > 1e-6) return diff;
      return (a.student_name || '').toLowerCase().localeCompare((b.student_name || '').toLowerCase());
    });

    let lastScore: number | null = null;
    let lastRank = 0;
    const counts = { first: 0, second: 0, third: 0, honorable: 0 };
    const codeByStudentId = new Map<number, { code: string; label: string }>();

    ranked.forEach((st, idx) => {
      const sc = Number(st.total_score) || 0;
      let rank = idx + 1;
      if (lastScore === null || Math.abs(sc - lastScore) > 1e-6) {
        lastScore = sc;
        lastRank = rank;
      } else {
        rank = lastRank;
      }

      let code = 'NONE';
      if (sc <= 0 || sc + 1e-6 < minScore) {
        code = 'NONE';
      } else if (p1 > 0 && rank <= q1) {
        code = 'FIRST';
        counts.first += 1;
      } else if (p2 > 0 && rank <= q2) {
        code = 'SECOND';
        counts.second += 1;
      } else if (p3 > 0 && rank <= q3) {
        code = 'THIRD';
        counts.third += 1;
      } else if (p4 > 0 && rank <= q4) {
        code = 'HONORABLE';
        counts.honorable += 1;
      }
      codeByStudentId.set(st.student_id, {
        code,
        label: AWARD_BADGE_META[code]?.label || '—',
      });
    });

    const updatedStudents = rawStudents.map((st) => {
      const aw = codeByStudentId.get(st.student_id);
      return {
        ...st,
        award_code: aw?.code || st.award_code || 'NONE',
        award_label: aw?.label || st.award_label || '—',
      };
    });

    const schoolMap = new Map<string, {
      school_name: string;
      student_count: number;
      scores: number[];
      first_count: number;
      second_count: number;
      third_count: number;
      honorable_count: number;
    }>();

    const normalizeSchoolKey = (raw: string) => {
      const s = (raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
      return s.startsWith('truong ') ? s.slice(7).trim() : s;
    };

    const pickBetterSchoolName = (curr: string, cand: string) => {
      const cClean = cand.trim().replace(/^trường\s+/i, '').trim() || cand.trim();
      if (!curr) return cClean;
      const currHasUni = /[^\x00-\x7F]/.test(curr);
      const candHasUni = /[^\x00-\x7F]/.test(cClean);
      if (candHasUni && !currHasUni) return cClean;
      if (cClean.length < curr.length && candHasUni === currHasUni) return cClean;
      return curr;
    };

    updatedStudents.forEach((st) => {
      const sn = (st.school_name || 'THPT Quất Lâm').trim();
      const skey = normalizeSchoolKey(sn) || 'chua ro truong';
      const entry = schoolMap.get(skey) || {
        school_name: pickBetterSchoolName('', sn),
        student_count: 0,
        scores: [],
        first_count: 0,
        second_count: 0,
        third_count: 0,
        honorable_count: 0,
      };
      entry.school_name = pickBetterSchoolName(entry.school_name, sn);
      entry.student_count += 1;
      entry.scores.push(Number(st.total_score) || 0);
      if (st.award_code === 'FIRST') entry.first_count += 1;
      else if (st.award_code === 'SECOND') entry.second_count += 1;
      else if (st.award_code === 'THIRD') entry.third_count += 1;
      else if (st.award_code === 'HONORABLE') entry.honorable_count += 1;
      schoolMap.set(skey, entry);
    });

    const schoolMedalTally: SchoolMedalTallyItem[] = Array.from(schoolMap.values())
      .map((e) => {
        const totAw = e.first_count + e.second_count + e.third_count + e.honorable_count;
        return {
          school_name: e.school_name,
          student_count: e.student_count,
          avg_score: e.student_count ? Number((e.scores.reduce((a, b) => a + b, 0) / e.student_count).toFixed(2)) : 0,
          highest_score: e.scores.length ? Number(Math.max(...e.scores).toFixed(2)) : 0,
          first_count: e.first_count,
          second_count: e.second_count,
          third_count: e.third_count,
          honorable_count: e.honorable_count,
          total_awards: totAw,
          award_rate: e.student_count ? Number(((totAw / e.student_count) * 100).toFixed(1)) : 0,
        };
      })
      .sort(
        (a, b) =>
          b.first_count - a.first_count ||
          b.second_count - a.second_count ||
          b.third_count - a.third_count ||
          b.honorable_count - a.honorable_count ||
          b.avg_score - a.avg_score
      );

    const totalAwards = counts.first + counts.second + counts.third + counts.honorable;
    return {
      students: updatedStudents,
      totalPctConfig,
      totalAwards,
      counts,
      quotas: {
        first: q1,
        second: p2 > 0 ? Math.max(0, q2 - q1) : 0,
        third: p3 > 0 ? Math.max(0, q3 - q2) : 0,
        honorable: p4 > 0 ? Math.max(0, q4 - q3) : 0,
      },
      schoolMedalTally,
    };
  }, [report, awardConfig]);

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

  const students = liveAwardComputation.students;
  const updatePctField = (key: keyof AwardConfig, rawVal: string) => {
    const num = parseFloat(rawVal);
    setAwardConfig((prev) => ({
      ...prev,
      [key]: Number.isFinite(num) ? Math.max(0, Math.min(100, num)) : 0,
    }));
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/60 via-slate-900 to-slate-900 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold uppercase tracking-wider mb-1">
            <Award className="h-4 w-4 text-amber-400" />
            Báo cáo Thống kê Chuyên sâu & Xét giải HSG ({report.student_count} thí sinh)
          </div>
          <p className="text-xs text-slate-300">{report.scoring_rule_text}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAwardConfig((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3.5 py-2.5 text-xs font-bold text-amber-200 transition-all cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Cấu hình % Xét giải
          </button>
          <button
            onClick={handleExportHsgExcel}
            disabled={isExporting}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-white shadow-lg transition-all cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {isExporting ? 'Đang tạo Excel...' : 'Xuất Báo cáo HSG (.xlsx)'}
          </button>
        </div>
      </div>

      {/* Adjustable HSG Award % Configuration Panel */}
      {showAwardConfig && (
        <div className="rounded-2xl border border-amber-500/30 bg-slate-900/90 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
                <Trophy className="h-4 w-4" />
                Cấu hình Xét giải HSG (Tùy chỉnh tỷ lệ % từng loại giải)
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Điều chỉnh tỷ lệ % để xem kết quả giải thưởng & bảng tổng sắp trường cập nhật tức thì. Đồng điểm sẽ cùng hạng và cùng nhận giải.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setAwardConfig((prev) => ({
                    ...prev,
                    pct_first: 5,
                    pct_second: 15,
                    pct_third: 20,
                    pct_honorable: 20,
                  }))
                }
                className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[10px] font-semibold text-slate-200 cursor-pointer"
              >
                Chuẩn 60% (5-15-20-20)
              </button>
              <button
                type="button"
                onClick={() =>
                  setAwardConfig((prev) => ({
                    ...prev,
                    pct_first: 5,
                    pct_second: 10,
                    pct_third: 15,
                    pct_honorable: 20,
                  }))
                }
                className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[10px] font-semibold text-slate-200 cursor-pointer"
              >
                Chuẩn 50% (5-10-15-20)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-2.5">
              <label className="block text-[10px] font-bold text-amber-300 mb-1">% Giải Nhất</label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={awardConfig.pct_first}
                onChange={(e) => updatePctField('pct_first', e.target.value)}
                className="w-full rounded-lg border border-amber-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-amber-200 focus:border-amber-400 focus:outline-none"
              />
              <div className="text-[10px] text-amber-300/80 mt-1">
                Đạt: <strong>{liveAwardComputation.counts.first}</strong> (chỉ tiêu {liveAwardComputation.quotas.first})
              </div>
            </div>

            <div className="rounded-xl border border-slate-500/30 bg-slate-800/30 p-2.5">
              <label className="block text-[10px] font-bold text-slate-200 mb-1">% Giải Nhì</label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={awardConfig.pct_second}
                onChange={(e) => updatePctField('pct_second', e.target.value)}
                className="w-full rounded-lg border border-slate-600 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-slate-100 focus:border-slate-400 focus:outline-none"
              />
              <div className="text-[10px] text-slate-300 mt-1">
                Đạt: <strong>{liveAwardComputation.counts.second}</strong> (chỉ tiêu {liveAwardComputation.quotas.second})
              </div>
            </div>

            <div className="rounded-xl border border-orange-500/30 bg-orange-950/20 p-2.5">
              <label className="block text-[10px] font-bold text-orange-300 mb-1">% Giải Ba</label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={awardConfig.pct_third}
                onChange={(e) => updatePctField('pct_third', e.target.value)}
                className="w-full rounded-lg border border-orange-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-orange-200 focus:border-orange-400 focus:outline-none"
              />
              <div className="text-[10px] text-orange-300/80 mt-1">
                Đạt: <strong>{liveAwardComputation.counts.third}</strong> (chỉ tiêu {liveAwardComputation.quotas.third})
              </div>
            </div>

            <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-2.5">
              <label className="block text-[10px] font-bold text-sky-300 mb-1">% Khuyến khích</label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={awardConfig.pct_honorable}
                onChange={(e) => updatePctField('pct_honorable', e.target.value)}
                className="w-full rounded-lg border border-sky-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-sky-200 focus:border-sky-400 focus:outline-none"
              />
              <div className="text-[10px] text-sky-300/80 mt-1">
                Đạt: <strong>{liveAwardComputation.counts.honorable}</strong> (chỉ tiêu {liveAwardComputation.quotas.honorable})
              </div>
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-2.5">
              <label className="block text-[10px] font-bold text-slate-300 mb-1">Điểm sàn xét giải</label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={report.max_scales?.total || 100}
                value={awardConfig.min_score}
                onChange={(e) => updatePctField('min_score', e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-sm font-bold text-white focus:border-blue-400 focus:outline-none"
              />
              <div className="text-[10px] text-slate-400 mt-1">
                Thang: {report.max_scales?.total || 20}đ
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-2.5 flex flex-col justify-between">
              <div>
                <div className="text-[10px] font-bold text-emerald-300">Tổng tỷ lệ % giải</div>
                <div
                  className={`text-lg font-black font-mono ${
                    liveAwardComputation.totalPctConfig > 100 ? 'text-rose-400' : 'text-emerald-300'
                  }`}
                >
                  {liveAwardComputation.totalPctConfig}%
                </div>
              </div>
              <div className="text-[10px] text-emerald-200/80">
                Tổng đạt: <strong>{liveAwardComputation.totalAwards}/{report.student_count}</strong> TS
              </div>
            </div>
          </div>

          {liveAwardComputation.totalPctConfig > 100 && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Cảnh báo: Tổng tỷ lệ % các loại giải đang vượt quá 100% ({liveAwardComputation.totalPctConfig}%).</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1 text-[11px]">
              <button
                type="button"
                onClick={() => setAwardScope('ALL')}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  awardScope === 'ALL' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Xét chung toàn kỳ thi
              </button>
              <button
                type="button"
                onClick={() => setAwardScope('FILTERED')}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  awardScope === 'FILTERED' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Xét riêng trường/lớp đang lọc
              </button>
            </div>

            {canControl && (
              <button
                type="button"
                onClick={handleSaveAwardConfig}
                disabled={isSavingAwardCfg}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white shadow cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                {isSavingAwardCfg ? 'Đang lưu...' : 'Lưu cấu hình % cho đề này'}
              </button>
            )}
          </div>

          {/* School Medal Tally Table */}
          {liveAwardComputation.schoolMedalTally.length > 0 && (
            <div className="pt-2 border-t border-slate-800">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-2 flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-indigo-400" />
                Bảng Tổng sắp Giải thưởng theo Trường
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                      <th className="py-2 pr-2">Hạng</th>
                      <th className="py-2 pr-3">Đơn vị / Trường</th>
                      <th className="py-2 text-center">Số TS</th>
                      <th className="py-2 text-center">Điểm TB</th>
                      <th className="py-2 text-center">Cao nhất</th>
                      <th className="py-2 text-center text-amber-300">Nhất</th>
                      <th className="py-2 text-center text-slate-200">Nhì</th>
                      <th className="py-2 text-center text-orange-300">Ba</th>
                      <th className="py-2 text-center text-sky-300">KK</th>
                      <th className="py-2 text-center text-emerald-300">Tổng giải</th>
                      <th className="py-2 text-center">Tỷ lệ đạt giải</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-slate-200">
                    {liveAwardComputation.schoolMedalTally.map((sc, idx) => (
                      <tr key={sc.school_name} className="hover:bg-slate-800/40">
                        <td className="py-2 pr-2 font-mono text-slate-400">#{idx + 1}</td>
                        <td className="py-2 pr-3 font-semibold text-white">{sc.school_name}</td>
                        <td className="py-2 text-center">{sc.student_count}</td>
                        <td className="py-2 text-center font-mono text-blue-300">{sc.avg_score.toFixed(2)}</td>
                        <td className="py-2 text-center font-mono text-emerald-300">{sc.highest_score.toFixed(2)}</td>
                        <td className="py-2 text-center font-bold text-amber-300">{sc.first_count}</td>
                        <td className="py-2 text-center font-bold text-slate-200">{sc.second_count}</td>
                        <td className="py-2 text-center font-bold text-orange-300">{sc.third_count}</td>
                        <td className="py-2 text-center font-bold text-sky-300">{sc.honorable_count}</td>
                        <td className="py-2 text-center font-black text-emerald-300">{sc.total_awards}</td>
                        <td className="py-2 text-center font-mono">{sc.award_rate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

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
                    <th className="pb-2.5 pr-2">SBD</th>
                    <th className="pb-2.5 pr-3">Học sinh</th>
                    <th className="pb-2.5 pr-3">Trường</th>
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
                    <th className="pb-2.5 text-center">Hạng cụm</th>
                    <th className="pb-2.5 text-center">Hạng trường</th>
                    <th className="pb-2.5 text-center">Giải thưởng</th>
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
                      <td className="py-2.5 pr-2 font-mono text-[11px] text-indigo-300 whitespace-nowrap">
                        {st.student_code || '—'}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">
                        <button
                          type="button"
                          onClick={() => onSelectStudent(st.student_id, st.student_name)}
                          className="text-white hover:text-blue-400 hover:underline text-left cursor-pointer"
                        >
                          {st.student_name}
                        </button>
                        <div className="text-[10px] text-slate-500">{st.class_name}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[11px] text-slate-300 whitespace-nowrap">
                        {st.school_name || 'THPT Quất Lâm'}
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
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold">
                          #{st.rank_overall ?? st.rank}
                        </span>
                      </td>
                      <td className="py-2.5 text-center">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-semibold">
                          #{st.rank_in_school ?? st.rank}
                        </span>
                      </td>
                      <td className="py-2.5 text-center whitespace-nowrap">
                        {(() => {
                          const meta = AWARD_BADGE_META[st.award_code || 'NONE'] || AWARD_BADGE_META.NONE;
                          return (
                            <span className={`inline-block px-2 py-0.5 rounded-lg border text-[10px] font-bold ${meta.className}`}>
                              {meta.label}
                            </span>
                          );
                        })()}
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
