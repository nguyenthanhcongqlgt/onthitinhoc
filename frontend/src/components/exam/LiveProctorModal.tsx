import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { assessmentApi } from '../../services/api';
import { LiveProctorData, ProctorCandidate } from '../../types';
import { ConfirmModal } from '../common/ConfirmModal';
import {
  formatCountdownMMSS,
  formatDurationCompact,
  formatTimeShort,
  getSubmissionBadgeMeta,
} from '../../utils/examTimeUtils';
import {
  Shield,
  Clock,
  Timer,
  Hourglass,
  User,
  AlertTriangle,
  Lock,
  Unlock,
  PlusCircle,
  CheckCircle2,
  X,
  RotateCw,
  Send,
  AlertCircle,
  Search,
  Filter,
  ArrowUpDown,
  Building2,
  Eye,
  History,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface Props {
  examId: number;
  onClose: () => void;
}

export const LiveProctorModal: React.FC<Props> = ({ examId, onClose }) => {
  const [data, setData] = useState<LiveProctorData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'IN_PROGRESS' | 'SUBMITTED' | 'LOCKED_VIOLATION'>('ALL');
  const [schoolFilter, setSchoolFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [showLogs, setShowLogs] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'newest' | 'remaining_asc' | 'progress_desc' | 'score_desc'>('newest');
  const [fetchedAtMs, setFetchedAtMs] = useState<number>(() => Date.now());
  const [tickDeltaSec, setTickDeltaSec] = useState<number>(0);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    isDestructive?: boolean;
    onConfirm: () => void;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {} });
  const [extraTimeTarget, setExtraTimeTarget] = useState<ProctorCandidate | null>(null);
  const [extraMinutesInput, setExtraMinutesInput] = useState<string>('5');

  const fetchLiveProctor = async () => {
    try {
      const res = await assessmentApi.getLiveProctor(examId);
      setData(res);
      setFetchedAtMs(Date.now());
      setTickDeltaSec(0);
      setError('');
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.detail || 'Không thể tải dữ liệu giám sát phòng thi.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveProctor();
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchLiveProctor();
      }
    }, 15000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchLiveProctor();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [examId]);

  // Đồng hồ tick 1 giây để cập nhật trực tiếp thời gian đã làm / còn lại giữa các lần polling
  useEffect(() => {
    const ticker = setInterval(() => {
      setTickDeltaSec(Math.max(0, Math.floor((Date.now() - fetchedAtMs) / 1000)));
    }, 1000);
    return () => clearInterval(ticker);
  }, [fetchedAtMs]);

  const handleUnlock = (candidate: ProctorCandidate) => {
    setConfirmState({
      isOpen: true,
      title: 'Mở khóa phiên thi',
      message: `Mở khóa cho thí sinh ${candidate.full_name} để tiếp tục làm bài?`,
      isDestructive: false,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        setActionLoadingId(candidate.session_id);
        try {
          await assessmentApi.controlSession(candidate.session_id, 'unlock');
          toast.success(`Đã mở khóa cho thí sinh ${candidate.full_name}.`);
          await fetchLiveProctor();
        } catch (err: any) {
          toast.error(err.response?.data?.detail || 'Mở khóa thất bại.');
        } finally {
          setActionLoadingId(null);
        }
      },
    });
  };

  const handleAddExtraTime = (candidate: ProctorCandidate) => {
    setExtraTimeTarget(candidate);
    setExtraMinutesInput('5');
  };

  const handleConfirmExtraTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraTimeTarget) return;
    const minutes = parseInt(extraMinutesInput, 10);
    if (isNaN(minutes) || minutes <= 0) {
      toast.error('Vui lòng nhập số phút hợp lệ (> 0).');
      return;
    }

    const target = extraTimeTarget;
    setExtraTimeTarget(null);
    setActionLoadingId(target.session_id);
    try {
      await assessmentApi.controlSession(target.session_id, 'add_extra_time', { minutes });
      toast.success(`Đã cộng thêm ${minutes} phút cho thí sinh ${target.full_name}.`);
      await fetchLiveProctor();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Cộng thời gian thất bại.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleForceSubmit = (candidate: ProctorCandidate) => {
    setConfirmState({
      isOpen: true,
      title: 'Cưỡng chế thu bài',
      message: `Cưỡng chế thu bài cho thí sinh ${candidate.full_name}? Bài thi sẽ được chấm ngay lập tức với các đáp án hiện tại.`,
      isDestructive: true,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        setActionLoadingId(candidate.session_id);
        try {
          const res = await assessmentApi.controlSession(candidate.session_id, 'force_submit');
          toast.success(res.message || 'Đã thu bài thành công.');
          await fetchLiveProctor();
        } catch (err: any) {
          toast.error(err.response?.data?.detail || 'Thu bài thất bại.');
        } finally {
          setActionLoadingId(null);
        }
      },
    });
  };

  const getCandidateTimings = (c: ProctorCandidate) => {
    const allowedMinutes = c.allowed_minutes ?? ((data?.duration_minutes || 50) + (c.extra_time_minutes || 0));
    const isInProgress = c.status === 'IN_PROGRESS' && !c.is_locked;
    const baseElapsed =
      c.elapsed_seconds !== undefined
        ? c.elapsed_seconds
        : c.start_time && (isInProgress || c.submit_time)
        ? Math.max(0, Math.floor(((c.submit_time ? Date.parse(c.submit_time) : Date.now()) - Date.parse(c.start_time)) / 1000))
        : null;
    const elapsedSec = isInProgress ? (baseElapsed ?? 0) + tickDeltaSec : baseElapsed;
    const baseRem = c.remaining_seconds !== undefined ? c.remaining_seconds : allowedMinutes * 60 - (baseElapsed ?? 0);
    const remainingSec = isInProgress ? baseRem - tickDeltaSec : 0;
    return { allowedMinutes, elapsedSec, remainingSec, isInProgress };
  };

  const filteredCandidates = (data?.candidates || [])
    .filter((c) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        c.full_name.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.school_id.toLowerCase().includes(q) ||
        c.class_name.toLowerCase().includes(q) ||
        (c.school || '').toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
      const matchesSchool = schoolFilter === 'ALL' || (c.school || 'THPT Quất Lâm') === schoolFilter;
      const matchesClass = classFilter === 'ALL' || c.class_name === classFilter;
      return matchesSearch && matchesStatus && matchesSchool && matchesClass;
    })
    .sort((a, b) => {
      if (sortBy === 'remaining_asc') {
        const aIn = a.status === 'IN_PROGRESS' && !a.is_locked;
        const bIn = b.status === 'IN_PROGRESS' && !b.is_locked;
        if (aIn && !bIn) return -1;
        if (!aIn && bIn) return 1;
        return getCandidateTimings(a).remainingSec - getCandidateTimings(b).remainingSec;
      }
      if (sortBy === 'progress_desc') {
        return b.progress_percentage - a.progress_percentage;
      }
      if (sortBy === 'score_desc') {
        return (b.total_score ?? -1) - (a.total_score ?? -1);
      }
      return Date.parse(b.start_time || '') - Date.parse(a.start_time || '');
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-6xl rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl p-6 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-600/20 text-red-400 border border-red-500/30">
              <Shield className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold text-white">Giám Sát Trực Tiếp Phòng Thi (Live Proctor)</h3>
                <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-ping" />
                {data && data.can_control === false && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                    <Eye className="h-3 w-3" />
                    Chế độ Giám sát (Chỉ xem)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Đề thi: <span className="font-semibold text-blue-400">{data?.exam_title || 'Đang tải...'}</span>
                {data?.duration_minutes ? (
                  <span className="ml-2 text-slate-400">
                    • Thời lượng quy định: <strong className="text-slate-200">{data.duration_minutes} phút</strong>
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stats KPIs */}
        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-4 border-b border-slate-800">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3 text-center">
              <div className="text-[11px] font-bold uppercase text-slate-400">Tổng Thí Sinh</div>
              <div className="text-xl font-black text-white">{data.total_candidates}</div>
            </div>
            <div className="rounded-2xl border border-blue-500/20 bg-blue-500/10 p-3 text-center">
              <div className="text-[11px] font-bold uppercase text-blue-400">Đang Làm Bài</div>
              <div className="text-xl font-black text-blue-300">{data.in_progress_count}</div>
            </div>
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-center">
              <div className="text-[11px] font-bold uppercase text-emerald-400">Đã Nộp Bài</div>
              <div className="text-xl font-black text-emerald-300">{data.submitted_count}</div>
            </div>
            <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-3 text-center">
              <div className="text-[11px] font-bold uppercase text-red-400">Bị Khóa / Vi Phạm</div>
              <div className="text-xl font-black text-red-400">{data.locked_count}</div>
            </div>
          </div>
        )}

        {/* Multi-school Summary Chips */}
        {data?.schools_summary && data.schools_summary.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 pt-3">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
              <Building2 className="h-3.5 w-3.5 text-indigo-400" />
              Theo trường:
            </span>
            {data.schools_summary.map((ss) => {
              const active = schoolFilter === ss.school;
              return (
                <button
                  key={ss.school}
                  type="button"
                  onClick={() => setSchoolFilter(active ? 'ALL' : ss.school)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                      : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span>{ss.school}</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {ss.submitted}/{ss.total}
                    {ss.locked > 0 ? ` • ${ss.locked} khóa` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="relative flex-1 min-w-[200px]">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo tên học sinh, trường, SBD, lớp..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2 pl-9 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            {data?.available_schools && data.available_schools.length > 0 && (
              <select
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-slate-300 focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">Tất cả trường ({data.available_schools.length})</option>
                {data.available_schools.map((sc) => (
                  <option key={sc} value={sc}>{sc}</option>
                ))}
              </select>
            )}
            {data?.available_classes && data.available_classes.length > 0 && (
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
              >
                <option value="ALL">Tất cả lớp</option>
                {data.available_classes.map((cl) => (
                  <option key={cl} value={cl}>{cl}</option>
                ))}
              </select>
            )}
            <select
              value={statusFilter}
              onChange={(e: any) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="IN_PROGRESS">Đang làm bài</option>
              <option value="SUBMITTED">Đã nộp bài</option>
              <option value="LOCKED_VIOLATION">Bị khóa do vi phạm</option>
            </select>

            <div className="flex items-center gap-1">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e: any) => setSortBy(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
                title="Sắp xếp danh sách thí sinh"
              >
                <option value="newest">Mới vào thi</option>
                <option value="remaining_asc">Sắp hết giờ trước</option>
                <option value="progress_desc">Tiến độ cao nhất</option>
                <option value="score_desc">Điểm cao nhất</option>
              </select>
            </div>

            <button
              onClick={fetchLiveProctor}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Làm mới
            </button>
          </div>
        </div>

        {/* Candidate List */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {isLoading ? (
            <div className="py-12 text-center text-slate-400 text-sm">Đang tải trạng thái phòng thi...</div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">{error}</div>
          ) : filteredCandidates.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm">Chưa có thí sinh nào tham gia phòng thi này.</div>
          ) : (
            filteredCandidates.map((c) => {
              const isLocked = c.is_locked || c.status === 'LOCKED_VIOLATION';
              const isDone = c.status === 'SUBMITTED';
              const { allowedMinutes, elapsedSec, remainingSec, isInProgress } = getCandidateTimings(c);
              const isOvertime = isInProgress && remainingSec <= 0;
              const isLowTime = isInProgress && remainingSec > 0 && remainingSec <= 300;
              const subBadge = getSubmissionBadgeMeta(c.submission_type, c.submission_type_display);

              return (
                <div
                  key={c.session_id}
                  className={`flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 p-3.5 rounded-2xl border transition-all ${
                    isLocked
                      ? 'border-red-500/50 bg-red-950/20'
                      : isOvertime
                      ? 'border-rose-500/60 bg-rose-950/20'
                      : isDone
                      ? 'border-emerald-500/30 bg-slate-950/40'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                  }`}
                >
                  {/* Candidate Identity & Submission Method */}
                  <div className="flex items-center gap-3 min-w-[235px]">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-bold text-xs ${
                        isLocked
                          ? 'bg-red-500 text-white'
                          : isDone
                          ? 'bg-emerald-600 text-white'
                          : 'bg-blue-600 text-white'
                      }`}
                    >
                      {c.full_name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-sm text-white truncate">{c.full_name}</span>
                        {isLocked && (
                          <span
                            className="rounded-md bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold text-red-400 border border-red-500/30 flex items-center gap-1"
                            title={c.lock_reason || 'Bị khóa phiên thi'}
                          >
                            <Lock className="h-2.5 w-2.5" /> BỊ KHÓA
                            {c.total_score !== null && c.total_score !== undefined ? ` (${c.total_score}đ)` : ''}
                          </span>
                        )}
                        {isDone && (
                          <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                            <CheckCircle2 className="h-2.5 w-2.5" /> ĐÃ NỘP ({c.total_score}đ)
                          </span>
                        )}
                        {(isDone || isLocked) && subBadge && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold border ${subBadge.className}`}
                            title={c.lock_reason || subBadge.label}
                          >
                            {subBadge.label}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                        {c.school && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                            <Building2 className="h-2.5 w-2.5" />
                            {c.school}
                          </span>
                        )}
                        <span>{c.class_name}</span>
                        <span>• SBD: <span className="font-mono text-slate-300">{c.school_id}</span></span>
                        {c.extra_time_minutes > 0 && (
                          <span className="text-amber-400 font-bold">+{c.extra_time_minutes}p gia hạn</span>
                        )}
                      </div>
                      {isLocked && c.lock_reason && (
                        <div className="text-[10px] text-red-300/90 mt-0.5 truncate max-w-[320px]" title={c.lock_reason}>
                          Lý do: {c.lock_reason}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Live Time Telemetry */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    {isInProgress ? (
                      <>
                        <div
                          className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-slate-300"
                          title={`Bắt đầu làm lúc ${formatTimeShort(c.start_time)}`}
                        >
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          <span>Vào: <strong className="text-slate-100">{formatTimeShort(c.start_time)}</strong></span>
                        </div>
                        <div
                          className="flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-sky-300"
                          title="Thời gian thí sinh đã làm bài"
                        >
                          <Timer className="h-3.5 w-3.5" />
                          <span>Đã làm: <strong>{formatCountdownMMSS(elapsedSec)}</strong></span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 ${
                            isOvertime
                              ? 'border-rose-500/60 bg-rose-500/20 text-rose-300 animate-pulse'
                              : isLowTime
                              ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          }`}
                          title={`Quỹ thời gian: ${allowedMinutes} phút`}
                        >
                          <Hourglass className="h-3.5 w-3.5" />
                          <span>
                            {isOvertime ? (
                              <>Hết giờ (<strong>+{formatCountdownMMSS(Math.abs(remainingSec))}</strong>)</>
                            ) : (
                              <>Còn: <strong>{formatCountdownMMSS(remainingSec)}</strong>/{allowedMinutes}p</>
                            )}
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-slate-300">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            {formatTimeShort(c.start_time)} → <strong className="text-slate-100">{formatTimeShort(c.submit_time)}</strong>
                          </span>
                        </div>
                        <div
                          className="flex items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-indigo-300"
                          title={`Tổng thời gian hoàn thành trên quỹ ${allowedMinutes} phút`}
                        >
                          <Timer className="h-3.5 w-3.5" />
                          <span>Làm: <strong>{formatDurationCompact(elapsedSec)}</strong></span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Progress & Violations */}
                  <div className="flex items-center gap-3 w-full lg:w-auto">
                    <div className="w-32">
                      <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                        <span>Tiến độ</span>
                        <span className="font-bold text-slate-200">
                          {c.answered_count}/{c.total_questions} ({c.progress_percentage}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isDone ? 'bg-emerald-500' : 'bg-blue-500'
                          }`}
                          style={{ width: `${c.progress_percentage}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1 min-w-[54px]">
                      <AlertTriangle
                        className={`h-3.5 w-3.5 ${
                          c.violation_count > 0 ? 'text-amber-400' : 'text-slate-600'
                        }`}
                      />
                      <span
                        className={`text-xs font-bold ${
                          c.violation_count > 0 ? 'text-amber-400' : 'text-slate-500'
                        }`}
                      >
                        {c.violation_count}/{c.max_violations}
                      </span>
                    </div>
                  </div>

                  {/* Live Controls */}
                  {data?.can_control !== false && (
                    <div className="flex items-center gap-1.5 self-end sm:self-center">
                      {isLocked && (
                        <button
                          onClick={() => handleUnlock(c)}
                          disabled={actionLoadingId === c.session_id}
                          className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                        >
                          <Unlock className="h-3 w-3" />
                          Mở Khóa
                        </button>
                      )}

                      {!isDone && (
                        <>
                          <button
                            onClick={() => handleAddExtraTime(c)}
                            disabled={actionLoadingId === c.session_id}
                            className="flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <PlusCircle className="h-3 w-3" />
                            +Thời gian
                          </button>

                          <button
                            onClick={() => handleForceSubmit(c)}
                            disabled={actionLoadingId === c.session_id}
                            className="flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/20 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="h-3 w-3" />
                            Thu bài
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Collapsible Proctor Action Logs */}
        {data?.proctor_logs && data.proctor_logs.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setShowLogs((prev) => !prev)}
              className="w-full flex items-center justify-between text-xs font-bold text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-blue-400" />
                Nhật ký tác động coi thi ({data.proctor_logs.length})
              </span>
              {showLogs ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showLogs && (
              <div className="mt-2 max-h-36 overflow-y-auto custom-scrollbar space-y-1.5 pr-1">
                {data.proctor_logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-[11px]"
                  >
                    <div className="text-slate-300">
                      <span className="font-semibold text-blue-300">{log.actor_name}</span>{' '}
                      <span className="text-slate-400">•</span>{' '}
                      <span className="font-mono text-amber-300">{log.action_type}</span>{' '}
                      <span className="text-slate-400">→</span>{' '}
                      <span className="font-semibold text-slate-100">{log.student_name}</span>
                      {log.details && <span className="text-slate-400"> ({log.details})</span>}
                    </div>
                    <span className="font-mono text-[10px] text-slate-500">
                      {formatTimeShort(log.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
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
            <h4 className="text-base font-bold text-slate-100">
              Cộng thêm thời gian
            </h4>
            <p className="text-xs text-slate-400">
              Nhập số phút muốn cộng thêm cho thí sinh <strong className="text-slate-200">{extraTimeTarget.full_name}</strong>:
            </p>
            <input
              type="number"
              min={1}
              max={120}
              value={extraMinutesInput}
              onChange={(e) => setExtraMinutesInput(e.target.value)}
              autoFocus
              className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExtraTimeTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white"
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
