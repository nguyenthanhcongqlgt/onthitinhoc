import React, { useState, useEffect, useMemo } from 'react';
import {
  ExamSitting,
  SittingResultItem,
  SittingResultsSummary,
  AwardConfig,
  SchoolMedalTallyItem,
} from '../../types';
import { sittingsApi, assessmentApi } from '../../services/api';
import { ConfirmModal } from '../common/ConfirmModal';
import {
  X,
  ArrowLeft,
  BarChart3,
  RotateCcw,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Download,
  Lock,
  Unlock,
  PlusCircle,
  Send,
  Search,
  Building2,
  Trophy,
  SlidersHorizontal,
  Eye,
  Layers,
  AlertTriangle,
  UserX,
} from 'lucide-react';
import {
  formatCountdownMMSS,
  formatDurationCompact,
  formatTimeShort,
  getSubmissionBadgeMeta,
} from '../../utils/examTimeUtils';
import { toast } from 'sonner';

interface SittingResultsModalProps {
  sitting: ExamSitting;
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_CFG: AwardConfig = {
  pct_first: 5,
  pct_second: 15,
  pct_third: 20,
  pct_honorable: 20,
  min_score: 0,
};

const AWARD_META: Record<string, { label: string; cls: string }> = {
  FIRST: { label: 'Giải Nhất', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  SECOND: { label: 'Giải Nhì', cls: 'bg-slate-300/20 text-slate-200 border-slate-400/40' },
  THIRD: { label: 'Giải Ba', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40' },
  HONORABLE: { label: 'Khuyến khích', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  NONE: { label: '—', cls: 'bg-slate-800/60 text-slate-500 border-slate-700/50' },
};

const normSchoolKey = (raw: string) => {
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

export const SittingResultsModal: React.FC<SittingResultsModalProps> = ({
  sitting,
  isOpen,
  onClose,
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [summary, setSummary] = useState<SittingResultsSummary | null>(null);
  const [results, setResults] = useState<SittingResultItem[]>([]);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [examFilter, setExamFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Dynamic HSG award % config
  const [showAwardPanel, setShowAwardPanel] = useState(false);
  const [awardConfig, setAwardConfig] = useState<AwardConfig>(DEFAULT_CFG);

  // Actions
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingAbsent, setIsExportingAbsent] = useState(false);
  const [isTogglingRelease, setIsTogglingRelease] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [extraTimeTarget, setExtraTimeTarget] = useState<SittingResultItem | null>(null);
  const [extraMinutesInput, setExtraMinutesInput] = useState('5');
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    isDestructive?: boolean;
    onConfirm: () => void;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {} });

  const fetchResults = async (silent = false) => {
    if (!silent) setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await sittingsApi.results(sitting.id);
      if (res.success) {
        setSummary(res.summary);
        setResults(res.results || []);
        if (!silent && res.summary?.award_config) {
          setAwardConfig(res.summary.award_config);
        }
      } else {
        setErrorMsg('Lỗi tải dữ liệu ca thi.');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Lỗi tải dữ liệu ca thi.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    fetchResults(false);
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchResults(true);
      }
    }, 15000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, sitting.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmState.isOpen && !extraTimeTarget) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, confirmState.isOpen, extraTimeTarget, onClose]);

  // Live recalculation of HSG awards across the entire sitting cohort
  const liveComputed = useMemo(() => {
    const completed = results.filter((r) => r.total_score !== null);
    const n = completed.length;
    const p1 = Math.max(0, Math.min(100, Number(awardConfig.pct_first) || 0));
    const p2 = Math.max(0, Math.min(100, Number(awardConfig.pct_second) || 0));
    const p3 = Math.max(0, Math.min(100, Number(awardConfig.pct_third) || 0));
    const p4 = Math.max(0, Math.min(100, Number(awardConfig.pct_honorable) || 0));
    const minScore = Math.max(0, Number(awardConfig.min_score) || 0);
    const totalPct = Number((p1 + p2 + p3 + p4).toFixed(2));

    const q = (cum: number) => Math.floor((n * cum) / 100 + 0.5);
    const q1 = p1 > 0 ? q(p1) : 0;
    const q2 = p2 > 0 ? q(p1 + p2) : q1;
    const q3 = p3 > 0 ? q(p1 + p2 + p3) : q2;
    const q4 = p4 > 0 ? q(p1 + p2 + p3 + p4) : q3;

    const ranked = [...completed].sort(
      (a, b) => (b.total_score ?? 0) - (a.total_score ?? 0) || a.student_name.localeCompare(b.student_name)
    );
    let lastSc: number | null = null;
    let lastRk = 0;
    const counts = { first: 0, second: 0, third: 0, honorable: 0 };
    const awMap = new Map<string, { code: string; label: string; rank: number }>();

    ranked.forEach((r, idx) => {
      const sc = Number(r.total_score ?? 0);
      let rk = idx + 1;
      if (lastSc === null || Math.abs(sc - lastSc) > 1e-6) {
        lastSc = sc;
        lastRk = rk;
      } else {
        rk = lastRk;
      }
      let code = 'NONE';
      if (sc <= 0 || sc + 1e-6 < minScore) code = 'NONE';
      else if (p1 > 0 && rk <= q1) { code = 'FIRST'; counts.first++; }
      else if (p2 > 0 && rk <= q2) { code = 'SECOND'; counts.second++; }
      else if (p3 > 0 && rk <= q3) { code = 'THIRD'; counts.third++; }
      else if (p4 > 0 && rk <= q4) { code = 'HONORABLE'; counts.honorable++; }
      awMap.set(`${r.student_id}_${r.exam_id}`, {
        code,
        label: AWARD_META[code]?.label || '—',
        rank: rk,
      });
    });

    const enriched = results.map((r) => {
      const hit = awMap.get(`${r.student_id}_${r.exam_id}`);
      if (!hit) return r;
      return {
        ...r,
        rank_overall: hit.rank,
        award_code: hit.code,
        award_label: hit.label,
      };
    });

    const scMap = new Map<string, {
      school_name: string;
      student_count: number;
      scores: number[];
      first_count: number;
      second_count: number;
      third_count: number;
      honorable_count: number;
    }>();
    enriched.filter((r) => r.total_score !== null).forEach((r) => {
      const sk = normSchoolKey(r.student_school) || 'chua ro truong';
      const entry = scMap.get(sk) || {
        school_name: r.student_school.replace(/^trường\s+/i, '').trim() || r.student_school,
        student_count: 0,
        scores: [],
        first_count: 0,
        second_count: 0,
        third_count: 0,
        honorable_count: 0,
      };
      entry.student_count++;
      entry.scores.push(Number(r.total_score ?? 0));
      if (r.award_code === 'FIRST') entry.first_count++;
      else if (r.award_code === 'SECOND') entry.second_count++;
      else if (r.award_code === 'THIRD') entry.third_count++;
      else if (r.award_code === 'HONORABLE') entry.honorable_count++;
      scMap.set(sk, entry);
    });

    const schoolTally: SchoolMedalTallyItem[] = Array.from(scMap.values())
      .map((e) => {
        const tot = e.first_count + e.second_count + e.third_count + e.honorable_count;
        return {
          school_name: e.school_name,
          student_count: e.student_count,
          avg_score: e.student_count ? Number((e.scores.reduce((a, b) => a + b, 0) / e.student_count).toFixed(2)) : 0,
          highest_score: e.scores.length ? Number(Math.max(...e.scores).toFixed(2)) : 0,
          first_count: e.first_count,
          second_count: e.second_count,
          third_count: e.third_count,
          honorable_count: e.honorable_count,
          total_awards: tot,
          award_rate: e.student_count ? Number(((tot / e.student_count) * 100).toFixed(1)) : 0,
        };
      })
      .sort(
        (a, b) =>
          b.first_count - a.first_count ||
          b.second_count - a.second_count ||
          b.third_count - a.third_count ||
          b.avg_score - a.avg_score
      );

    return {
      rows: enriched,
      counts,
      totalAwards: counts.first + counts.second + counts.third + counts.honorable,
      totalPct,
      schoolTally,
    };
  }, [results, awardConfig]);

  if (!isOpen) return null;

  const canControl = summary?.can_control !== false;

  const filteredRows = liveComputed.rows.filter((r) => {
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const match =
        r.student_name.toLowerCase().includes(q) ||
        r.student_id_code.toLowerCase().includes(q) ||
        r.student_school.toLowerCase().includes(q) ||
        r.student_class.toLowerCase().includes(q) ||
        r.exam_title.toLowerCase().includes(q);
      if (!match) return false;
    }
    if (schoolFilter !== 'ALL' && normSchoolKey(r.student_school) !== normSchoolKey(schoolFilter)) return false;
    if (classFilter !== 'ALL' && r.student_class !== classFilter) return false;
    if (examFilter !== 'ALL' && String(r.exam_id) !== examFilter) return false;
    if (statusFilter === 'LOCKED' && !(r.is_locked || r.status === 'LOCKED_VIOLATION')) return false;
    if (statusFilter !== 'ALL' && statusFilter !== 'LOCKED' && r.status !== statusFilter) return false;
    return true;
  });

  const handleSendBroadcast = async () => {
    if (!broadcastMsg.trim()) return;
    setIsBroadcasting(true);
    try {
      await sittingsApi.createBroadcast(sitting.id, broadcastMsg.trim());
      setBroadcastMsg('');
      toast.success('Đã gửi thông báo tới toàn bộ thí sinh trong ca thi!');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Lỗi gửi thông báo.');
    } finally {
      setIsBroadcasting(false);
    }
  };

  const handleToggleRelease = async () => {
    if (!summary) return;
    setIsTogglingRelease(true);
    try {
      const res = await sittingsApi.releaseResults(sitting.id, { release: !summary.results_released });
      toast.success(res.message || 'Đã cập nhật trạng thái công bố điểm.');
      await fetchResults(true);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Không thể cập nhật trạng thái công bố điểm.');
    } finally {
      setIsTogglingRelease(false);
    }
  };

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const blob = await sittingsApi.exportExcel(sitting.id, {
        school: schoolFilter !== 'ALL' ? schoolFilter : undefined,
        class_name: classFilter !== 'ALL' ? classFilter : undefined,
        exam_id: examFilter !== 'ALL' ? examFilter : undefined,
        mode: 'full',
        pct_first: awardConfig.pct_first,
        pct_second: awardConfig.pct_second,
        pct_third: awardConfig.pct_third,
        pct_honorable: awardConfig.pct_honorable,
        min_score: awardConfig.min_score,
      });
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Bang_diem_Ca_thi_${sitting.room_code}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Đã xuất file Excel 6 sheet (gồm Chi tiết Đúng/Sai từng câu P.I & P.II)!');
    } catch {
      toast.error('Không thể xuất file Excel ca thi.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportAbsentExcel = async () => {
    setIsExportingAbsent(true);
    try {
      const blob = await sittingsApi.exportExcel(sitting.id, {
        school: schoolFilter !== 'ALL' ? schoolFilter : undefined,
        class_name: classFilter !== 'ALL' ? classFilter : undefined,
        exam_id: examFilter !== 'ALL' ? examFilter : undefined,
        mode: 'absent_only',
      });
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `ds_vang_thi_ca_thi_${sitting.room_code}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Đã xuất danh sách thí sinh chưa nộp / vắng thi!');
    } catch {
      toast.error('Không thể xuất danh sách vắng thi ca thi.');
    } finally {
      setIsExportingAbsent(false);
    }
  };

  const handleControl = (
    r: SittingResultItem,
    action: 'unlock' | 'force_submit',
    title: string,
    message: string,
    isDestructive = false
  ) => {
    if (!r.session_id) return;
    setConfirmState({
      isOpen: true,
      title,
      message,
      isDestructive,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        setActionLoadingId(r.session_id);
        try {
          await assessmentApi.controlSession(r.session_id!, action);
          toast.success(action === 'unlock' ? `Đã mở khóa cho ${r.student_name}.` : `Đã thu bài ${r.student_name}.`);
          await fetchResults(true);
        } catch (err: any) {
          toast.error(err.response?.data?.detail || 'Thao tác thất bại.');
        } finally {
          setActionLoadingId(null);
        }
      },
    });
  };

  const handleConfirmExtraTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraTimeTarget?.session_id) return;
    const minutes = parseInt(extraMinutesInput, 10);
    if (isNaN(minutes) || minutes <= 0) {
      toast.error('Vui lòng nhập số phút > 0.');
      return;
    }
    const target = extraTimeTarget;
    setExtraTimeTarget(null);
    setActionLoadingId(target.session_id);
    try {
      await assessmentApi.controlSession(target.session_id!, 'add_extra_time', { minutes });
      toast.success(`Đã cộng +${minutes} phút cho ${target.student_name}.`);
      await fetchResults(true);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Cộng giờ thất bại.');
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 border border-slate-800 text-slate-200 rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-7xl max-h-[94vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-900 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 hover:text-white px-2.5 py-2 text-xs font-bold transition-colors shrink-0 cursor-pointer"
              title="Quay về danh sách ca thi (ESC)"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Quay về</span>
            </button>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600/20 border border-blue-500/30 text-blue-400 shrink-0">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white">
                  Giám sát & Bảng điểm Ca thi: {sitting.name}
                </h2>
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg border border-purple-500/40 bg-purple-500/15 text-purple-200">
                  MÃ: {sitting.room_code}
                </span>
                {!canControl && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-300">
                    <Eye className="h-3 w-3" /> Chỉ xem
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">Tự động cập nhật tiến độ mỗi 15 giây • Hỗ trợ xét giải % động toàn ca</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canControl && summary && (
              <button
                type="button"
                onClick={handleToggleRelease}
                disabled={isTogglingRelease}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer disabled:opacity-50 ${
                  summary.results_released
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                    : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                }`}
              >
                {summary.results_released ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {summary.results_released ? 'Khóa điểm ca thi' : 'Công bố điểm ca thi'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAwardPanel((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-200 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Xét giải % & Đối sánh
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              {isExporting ? 'Đang xuất...' : 'Xuất Excel (6 sheet)'}
            </button>
            <button
              type="button"
              onClick={handleExportAbsentExcel}
              disabled={isExportingAbsent}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-50 px-3 py-2 text-xs font-bold text-amber-200 cursor-pointer"
              title="Xuất danh sách thí sinh chưa nộp bài hoặc vắng thi"
            >
              <UserX className="h-3.5 w-3.5" />
              {isExportingAbsent ? 'Đang xuất...' : 'DS Vắng thi'}
            </button>
            <button
              onClick={() => fetchResults(false)}
              className="p-2 hover:bg-slate-800 hover:text-white rounded-xl transition-colors cursor-pointer"
              title="Làm mới"
            >
              <RotateCcw className={`h-4 w-4 ${isLoading ? 'animate-spin text-blue-400' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/15 hover:bg-red-500/25 text-red-200 hover:text-white px-3 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0"
              title="Đóng cửa sổ giám sát (ESC)"
            >
              <X className="h-4 w-4" />
              <span>Đóng</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto flex-1 bg-slate-950/60 space-y-4 custom-scrollbar">
          {errorMsg && (
            <div className="p-3.5 bg-red-500/10 border border-red-500/30 text-red-300 rounded-xl text-xs">
              {errorMsg}
            </div>
          )}

          {/* KPI Strip */}
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="bg-slate-900 p-3.5 rounded-2xl border border-slate-800 text-center">
                <div className="text-[10px] text-slate-400 uppercase font-bold">Đã nộp / Tổng</div>
                <div className="text-xl font-black text-white mt-0.5">
                  {summary.total_submitted}/{summary.total_assigned}
                </div>
              </div>
              <div className="bg-blue-950/25 p-3.5 rounded-2xl border border-blue-500/20 text-center">
                <div className="text-[10px] text-blue-400 uppercase font-bold">Đang làm bài</div>
                <div className="text-xl font-black text-blue-300 mt-0.5">{summary.total_in_progress}</div>
              </div>
              <div className="bg-red-950/25 p-3.5 rounded-2xl border border-red-500/20 text-center">
                <div className="text-[10px] text-red-400 uppercase font-bold">Khóa / Vi phạm</div>
                <div className="text-xl font-black text-red-400 mt-0.5">{summary.total_locked}</div>
              </div>
              <div className="bg-amber-950/20 p-3.5 rounded-2xl border border-amber-500/20 text-center">
                <div className="text-[10px] text-amber-400 uppercase font-bold">Điểm TB</div>
                <div className="text-xl font-black text-amber-300 mt-0.5">{summary.average_score ?? '—'}</div>
              </div>
              <div className="bg-emerald-950/20 p-3.5 rounded-2xl border border-emerald-500/20 text-center">
                <div className="text-[10px] text-emerald-400 uppercase font-bold">Cao nhất</div>
                <div className="text-xl font-black text-emerald-300 mt-0.5">{summary.highest_score ?? '—'}</div>
              </div>
            </div>
          )}

          {/* Collapsible Dynamic HSG Award % + Cross-Exam + Cross-School Comparison */}
          {showAwardPanel && summary && (
            <div className="rounded-2xl border border-amber-500/30 bg-slate-900/90 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Trophy className="h-4 w-4" />
                  Xét giải HSG Toàn Ca thi (Tùy chỉnh tỷ lệ % động)
                </div>
                <div className="text-[11px] text-slate-300">
                  Tổng đạt giải: <strong className="text-emerald-300">{liveComputed.totalAwards}</strong> • Tổng %:{' '}
                  <strong className={liveComputed.totalPct > 100 ? 'text-rose-400' : 'text-amber-300'}>
                    {liveComputed.totalPct}%
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                {[
                  { key: 'pct_first' as const, label: '% Giải Nhất', cnt: liveComputed.counts.first, color: 'text-amber-300' },
                  { key: 'pct_second' as const, label: '% Giải Nhì', cnt: liveComputed.counts.second, color: 'text-slate-200' },
                  { key: 'pct_third' as const, label: '% Giải Ba', cnt: liveComputed.counts.third, color: 'text-orange-300' },
                  { key: 'pct_honorable' as const, label: '% Khuyến khích', cnt: liveComputed.counts.honorable, color: 'text-sky-300' },
                  { key: 'min_score' as const, label: 'Điểm sàn xét giải', cnt: null, color: 'text-white' },
                ].map((f) => (
                  <div key={f.key} className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                    <label className={`block text-[10px] font-bold mb-1 ${f.color}`}>{f.label}</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={100}
                      value={awardConfig[f.key]}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setAwardConfig((prev) => ({ ...prev, [f.key]: Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : 0 }));
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                    />
                    {f.cnt !== null && <div className="text-[10px] text-slate-400 mt-1">Đạt: <strong>{f.cnt}</strong> TS</div>}
                  </div>
                ))}
              </div>

              {liveComputed.totalPct > 100 && (
                <div className="text-[11px] text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Cảnh báo: Tổng tỷ lệ % vượt quá 100%.
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                {/* School Medal Tally */}
                <div>
                  <div className="text-[11px] font-bold uppercase text-indigo-300 mb-2 flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5" />
                    Tổng sắp Giải thưởng theo Trường
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                          <th className="py-1.5 pr-2">Hạng</th>
                          <th className="py-1.5 pr-2">Trường</th>
                          <th className="py-1.5 text-center">TS</th>
                          <th className="py-1.5 text-center">TB</th>
                          <th className="py-1.5 text-center">N/Nh/B/KK</th>
                          <th className="py-1.5 text-center">Tổng</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {liveComputed.schoolTally.map((sc, i) => (
                          <tr key={sc.school_name}>
                            <td className="py-1.5 pr-2 font-mono text-slate-400">#{i + 1}</td>
                            <td className="py-1.5 pr-2 font-semibold text-white">{sc.school_name}</td>
                            <td className="py-1.5 text-center">{sc.student_count}</td>
                            <td className="py-1.5 text-center font-mono text-blue-300">{sc.avg_score.toFixed(2)}</td>
                            <td className="py-1.5 text-center font-mono">
                              {sc.first_count}/{sc.second_count}/{sc.third_count}/{sc.honorable_count}
                            </td>
                            <td className="py-1.5 text-center font-bold text-emerald-300">{sc.total_awards}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Exam Code Fairness Comparison */}
                <div>
                  <div className="text-[11px] font-bold uppercase text-cyan-300 mb-2 flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5" />
                    Đối sánh độ cân bằng giữa các Mã đề
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                          <th className="py-1.5 pr-2">Mã đề thi</th>
                          <th className="py-1.5 text-center">Phân / Nộp</th>
                          <th className="py-1.5 text-center">Điểm TB</th>
                          <th className="py-1.5 text-center">Cao nhất</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {summary.exams_breakdown.map((eb) => (
                          <tr key={eb.exam_id}>
                            <td className="py-1.5 pr-2 font-semibold text-white truncate max-w-[180px]">{eb.exam_title}</td>
                            <td className="py-1.5 text-center">{eb.submitted}/{eb.total_assigned}</td>
                            <td className="py-1.5 text-center font-mono text-blue-300">{eb.average_score ?? '—'}</td>
                            <td className="py-1.5 text-center font-mono text-emerald-300">{eb.highest_score ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Broadcast Bar */}
          {canControl && (
            <div className="bg-slate-900 rounded-2xl border border-slate-800 p-3.5 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
              <input
                type="text"
                placeholder="Gửi thông báo trực tiếp tới toàn bộ thí sinh đang thi trong ca (Broadcast)..."
                value={broadcastMsg}
                onChange={(e) => setBroadcastMsg(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendBroadcast();
                }}
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                onClick={handleSendBroadcast}
                disabled={isBroadcasting || !broadcastMsg.trim()}
                className="inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl font-bold text-xs disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                {isBroadcasting ? 'Đang gửi...' : 'Gửi thông báo'}
              </button>
            </div>
          )}

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm tên thí sinh, SBD, trường, lớp, mã đề..."
                className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            {summary?.available_schools && summary.available_schools.length > 0 && (
              <select
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-200 focus:outline-none"
              >
                <option value="ALL">Tất cả trường ({summary.available_schools.length})</option>
                {summary.available_schools.map((sc) => (
                  <option key={sc} value={sc}>{sc}</option>
                ))}
              </select>
            )}
            {summary?.available_classes && summary.available_classes.length > 0 && (
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-200 focus:outline-none"
              >
                <option value="ALL">Tất cả lớp</option>
                {summary.available_classes.map((cl) => (
                  <option key={cl} value={cl}>{cl}</option>
                ))}
              </select>
            )}
            {summary?.exams_breakdown && summary.exams_breakdown.length > 1 && (
              <select
                value={examFilter}
                onChange={(e) => setExamFilter(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-200 focus:outline-none max-w-[200px]"
              >
                <option value="ALL">Tất cả mã đề</option>
                {summary.exams_breakdown.map((eb) => (
                  <option key={eb.exam_id} value={String(eb.exam_id)}>{eb.exam_title}</option>
                ))}
              </select>
            )}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-200 focus:outline-none"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="IN_PROGRESS">Đang làm bài</option>
              <option value="SUBMITTED">Đã nộp bài</option>
              <option value="LOCKED">Bị khóa / Vi phạm</option>
              <option value="NOT_STARTED">Chưa vào thi</option>
            </select>
          </div>

          {/* Results & Live Proctoring Table */}
          <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-x-auto shadow-xl">
            <table className="w-full text-left text-[13px] whitespace-nowrap">
              <thead className="bg-slate-800/50 border-b border-slate-800 text-[11.5px] uppercase tracking-wider text-slate-400 font-bold">
                <tr>
                  <th className="p-3 text-center">#</th>
                  <th className="p-3">Thí sinh / SBD</th>
                  <th className="p-3">Trường / Lớp</th>
                  <th className="p-3">Mã Đề Thi</th>
                  <th className="p-3">Trạng thái & Tiến độ</th>
                  <th className="p-3">Thời gian</th>
                  <th className="p-3 text-center">Tổng điểm</th>
                  <th className="p-3 text-center">Hạng / Giải</th>
                  <th className="p-3 text-right">Coi thi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredRows.length === 0 && !isLoading ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-500">
                      Chưa có thí sinh nào khớp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((r, idx) => {
                    const isLocked = r.is_locked || r.status === 'LOCKED_VIOLATION';
                    const isDone = r.status === 'SUBMITTED';
                    const isInProg = r.status === 'IN_PROGRESS' && !r.is_locked;
                    const subBadge = (isDone || isLocked)
                      ? getSubmissionBadgeMeta(r.submission_type as any, r.submission_type_display)
                      : null;
                    const awMeta = AWARD_META[r.award_code || 'NONE'] || AWARD_META.NONE;

                    return (
                      <tr key={`${r.student_id}-${r.exam_id}-${idx}`} className="hover:bg-slate-800/30 transition-colors">
                        <td className="p-3 text-center font-mono text-slate-500">{idx + 1}</td>
                        <td className="p-3">
                          <div className="font-bold text-white">{r.student_name}</div>
                          <div className="text-[10px] font-mono text-indigo-300">
                            SBD: {r.student_id_code || '—'}
                            {r.selected_branch && r.selected_branch !== 'NONE' ? ` • ${r.selected_branch}` : ''}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="text-slate-200 font-medium">{r.student_school}</div>
                          <div className="text-[10px] text-slate-400">{r.student_class}</div>
                        </td>
                        <td className="p-3 text-blue-300 max-w-[200px] truncate" title={r.exam_title}>
                          {r.exam_title}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-col gap-1">
                            {isDone && (
                              <span className="inline-flex w-fit items-center gap-1 text-emerald-400 text-[10px] font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                                <CheckCircle2 className="w-3 h-3" /> Đã nộp
                              </span>
                            )}
                            {isInProg && (
                              <span className="inline-flex w-fit items-center gap-1 text-blue-400 text-[10px] font-bold bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                                <Clock className="w-3 h-3" /> Đang làm ({r.answered_count}/{r.total_questions})
                              </span>
                            )}
                            {isLocked && (
                              <span className="inline-flex w-fit items-center gap-1 text-red-400 text-[10px] font-bold bg-red-500/10 px-2 py-0.5 rounded border border-red-500/20" title={r.lock_reason}>
                                <ShieldAlert className="w-3 h-3" /> Khóa ({r.violation_count} VP)
                              </span>
                            )}
                            {r.status === 'NOT_STARTED' && (
                              <span className="inline-flex w-fit items-center gap-1 text-slate-500 text-[10px] font-bold bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                                Chưa thi
                              </span>
                            )}
                            {subBadge && isDone && (
                              <span className={`inline-flex w-fit px-1.5 py-0.5 rounded border text-[9px] font-semibold ${subBadge.className}`}>
                                {subBadge.label}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 font-mono text-[11px]">
                          {isInProg && r.remaining_seconds !== null ? (
                            <span className={r.remaining_seconds <= 300 ? 'text-amber-300 font-bold' : 'text-emerald-300'}>
                              Còn {formatCountdownMMSS(Math.max(0, r.remaining_seconds))}
                            </span>
                          ) : (
                            <span className="text-slate-300">
                              {r.duration_spent_display ||
                                (r.duration_spent_seconds !== null ? formatDurationCompact(r.duration_spent_seconds) : '—')}
                            </span>
                          )}
                          {r.start_time && (
                            <div className="text-[9px] text-slate-500">
                              {formatTimeShort(r.start_time)}
                              {r.submit_time ? ` → ${formatTimeShort(r.submit_time)}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          {r.total_score !== null ? (
                            <div>
                              <span className="font-black text-amber-300 text-sm font-mono">{r.total_score.toFixed(2)}</span>
                              <div className="text-[9px] text-slate-400 font-mono">
                                {r.part1_score?.toFixed(2)} + {r.part2_score?.toFixed(2)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          {r.rank_overall ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <span className="font-mono font-bold text-indigo-300">#{r.rank_overall}</span>
                              {r.award_code !== 'NONE' && (
                                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${awMeta.cls}`}>
                                  {awMeta.label}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {r.session_id && (isDone || isLocked) && (
                              <a
                                href={`/result/${r.session_id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 px-2 py-1 text-[10px] font-bold text-blue-300"
                              >
                                <Eye className="h-3 w-3" /> Bài
                              </a>
                            )}
                            {canControl && r.session_id && isLocked && (
                              <button
                                type="button"
                                disabled={actionLoadingId === r.session_id}
                                onClick={() =>
                                  handleControl(r, 'unlock', 'Mở khóa phiên thi', `Mở khóa cho thí sinh ${r.student_name}?`)
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2 py-1 text-[10px] font-bold text-white cursor-pointer disabled:opacity-50"
                              >
                                <Unlock className="h-3 w-3" /> Mở
                              </button>
                            )}
                            {canControl && r.session_id && !isDone && (
                              <>
                                <button
                                  type="button"
                                  disabled={actionLoadingId === r.session_id}
                                  onClick={() => {
                                    setExtraTimeTarget(r);
                                    setExtraMinutesInput('5');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-2 py-1 text-[10px] font-bold text-amber-300 cursor-pointer disabled:opacity-50"
                                >
                                  <PlusCircle className="h-3 w-3" /> +Giờ
                                </button>
                                <button
                                  type="button"
                                  disabled={actionLoadingId === r.session_id}
                                  onClick={() =>
                                    handleControl(
                                      r,
                                      'force_submit',
                                      'Cưỡng chế thu bài',
                                      `Cưỡng chế thu bài cho thí sinh ${r.student_name}?`,
                                      true
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 px-2 py-1 text-[10px] font-bold text-red-400 cursor-pointer disabled:opacity-50"
                                >
                                  <Send className="h-3 w-3" /> Thu
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-6 py-2.5 border-t border-slate-800 bg-slate-900 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-400">
            Nhấn <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[10px] text-slate-200">ESC</kbd> hoặc bấm ra ngoài để đóng nhanh
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white px-4 py-1.5 text-xs font-bold transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Đóng &amp; Quay về
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        isDestructive={confirmState.isDestructive}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />

      {extraTimeTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmExtraTime}
            className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl max-w-sm w-full p-5 space-y-4"
          >
            <h4 className="text-sm font-bold text-white">Cộng thêm thời gian</h4>
            <p className="text-xs text-slate-400">
              Cộng thêm số phút làm bài cho thí sinh <strong className="text-slate-200">{extraTimeTarget.student_name}</strong>:
            </p>
            <input
              type="number"
              min={1}
              max={120}
              value={extraMinutesInput}
              onChange={(e) => setExtraMinutesInput(e.target.value)}
              autoFocus
              className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExtraTimeTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white cursor-pointer"
              >
                Xác nhận cộng
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
