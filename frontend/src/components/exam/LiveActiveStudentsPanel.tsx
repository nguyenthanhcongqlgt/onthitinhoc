import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileText,
  Hourglass,
  Radio,
  RotateCw,
  Search,
  Timer,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { LiveActiveSessionItem, LiveActiveSessionsData } from '../../types';
import { formatCountdownMMSS, formatTimeShort } from '../../utils/examTimeUtils';

interface Props {
  data: LiveActiveSessionsData | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error?: string;
  onRefresh: () => void;
  onOpenLiveProctor: (examId: number) => void;
  onInspectStudent?: (student: { id: number; name: string }) => void;
}

export const LiveActiveStudentsPanel: React.FC<Props> = ({
  data,
  isLoading,
  isRefreshing,
  error,
  onRefresh,
  onOpenLiveProctor,
  onInspectStudent,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [selectedExamId, setSelectedExamId] = useState<number | 'ALL'>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [fetchedAtMs, setFetchedAtMs] = useState<number>(() => Date.now());
  const [tickDeltaSec, setTickDeltaSec] = useState<number>(0);

  useEffect(() => {
    if (data?.server_now || data) {
      setFetchedAtMs(Date.now());
      setTickDeltaSec(0);
    }
  }, [data]);

  // Reset exam filter if that exam no longer has active students
  useEffect(() => {
    if (
      selectedExamId !== 'ALL' &&
      data &&
      !data.exams_summary.some((ex) => ex.exam_id === selectedExamId)
    ) {
      setSelectedExamId('ALL');
    }
  }, [data, selectedExamId]);

  const totalStudents = data?.total_active_students ?? 0;
  const totalSessions = data?.total_active_sessions ?? 0;
  const activeExamsCount = data?.active_exams_count ?? 0;

  // Tick every 1s only while there are active sessions and the panel is expanded
  useEffect(() => {
    if (totalSessions === 0 || !isExpanded) return;
    const ticker = setInterval(() => {
      setTickDeltaSec(Math.max(0, Math.floor((Date.now() - fetchedAtMs) / 1000)));
    }, 1000);
    return () => clearInterval(ticker);
  }, [fetchedAtMs, totalSessions, isExpanded]);

  const filteredSessions = useMemo(() => {
    const list = data?.sessions || [];
    const q = searchTerm.trim().toLowerCase();
    return list.filter((item) => {
      if (selectedExamId !== 'ALL' && item.exam_id !== selectedExamId) return false;
      if (!q) return true;
      return (
        item.full_name.toLowerCase().includes(q) ||
        item.username.toLowerCase().includes(q) ||
        item.class_name.toLowerCase().includes(q) ||
        item.school_id.toLowerCase().includes(q) ||
        item.exam_title.toLowerCase().includes(q)
      );
    });
  }, [data?.sessions, selectedExamId, searchTerm]);

  const connectionCounts = useMemo(() => {
    const list = data?.sessions || [];
    let online = 0;
    let idle = 0;
    let overtime = 0;
    for (const s of list) {
      const rem = s.remaining_seconds - tickDeltaSec;
      if (rem <= 0 || s.connection_state === 'OVERTIME') overtime += 1;
      else if (s.connection_state === 'ONLINE') online += 1;
      else idle += 1;
    }
    return { online, idle, overtime };
  }, [data?.sessions, tickDeltaSec]);

  const getTimings = (item: LiveActiveSessionItem) => {
    const elapsedSec = (item.elapsed_seconds ?? 0) + tickDeltaSec;
    const remainingSec = item.remaining_seconds - tickDeltaSec;
    return { elapsedSec, remainingSec };
  };

  // Compact banner when loading initially without data or when 0 students are active
  if (!isLoading && !error && totalSessions === 0) {
    return (
      <div className="mb-5 rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-800/80 text-slate-400 border border-slate-700/60">
            <Radio className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
              <span>Hiện chưa có học sinh nào đang làm bài trực tuyến</span>
              <span className="inline-flex h-2 w-2 rounded-full bg-slate-500" />
            </div>
            <p className="text-[11px] text-slate-500">
              Hệ thống tự giảm tần suất và tạm nghỉ khi không có thí sinh để tiết kiệm tài nguyên DB.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
        >
          <RotateCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Học sinh đang tham gia làm bài trực tuyến"
      className="mb-5 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-slate-950 via-slate-900/95 to-emerald-950/20 shadow-lg overflow-hidden"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 border-b border-slate-800/80">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <Activity className="h-5 w-5" />
            {totalSessions > 0 && (
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
              </span>
            )}
          </div>

          <div className="min-w-0">
            {isLoading && !data ? (
              <div className="text-xs font-semibold text-slate-300">
                Đang kiểm tra thí sinh đang làm bài...
              </div>
            ) : error && !data ? (
              <div className="text-xs font-semibold text-red-400">{error}</div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-white">
                    Đang có{' '}
                    <span className="text-emerald-400 font-black text-base">{totalStudents}</span>{' '}
                    học sinh đang làm bài
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 border border-blue-500/30 px-2.5 py-0.5 text-[11px] font-bold text-blue-300">
                    <FileText className="h-3 w-3" />
                    {activeExamsCount} đề thi
                  </span>
                  {totalSessions !== totalStudents && (
                    <span className="text-[11px] text-slate-400">({totalSessions} phiên)</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 mt-0.5 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <Wifi className="h-3 w-3" />
                    {connectionCounts.online} đang hoạt động
                  </span>
                  {connectionCounts.idle > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                      <WifiOff className="h-3 w-3" />
                      {connectionCounts.idle} mất tín hiệu
                    </span>
                  )}
                  {connectionCounts.overtime > 0 && (
                    <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                      <AlertTriangle className="h-3 w-3" />
                      {connectionCounts.overtime} quá giờ chưa nộp
                    </span>
                  )}
                  <span className="hidden sm:inline text-slate-500">
                    • Tự động cập nhật mỗi 20s
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
            title="Cập nhật ngay"
          >
            <RotateCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          {totalSessions > 0 && (
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span>{isExpanded ? 'Thu gọn' : 'Xem danh sách'}</span>
              {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Body */}
      {isExpanded && data && totalSessions > 0 && (
        <div className="p-4 space-y-3">
          {/* Exam Filter Chips + Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedExamId('ALL')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  selectedExamId === 'ALL'
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                    : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Tất cả ({totalSessions})</span>
              </button>

              {data.exams_summary.map((ex) => (
                <button
                  key={ex.exam_id}
                  type="button"
                  onClick={() =>
                    setSelectedExamId((prev) => (prev === ex.exam_id ? 'ALL' : ex.exam_id))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all max-w-[260px] cursor-pointer ${
                    selectedExamId === ex.exam_id
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                      : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700'
                  }`}
                  title={`${ex.exam_title} (${ex.active_count} học sinh)`}
                >
                  <span className="truncate">{ex.exam_title}</span>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      selectedExamId === ex.exam_id
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-500/15 text-emerald-400'
                    }`}
                  >
                    {ex.active_count}
                  </span>
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-64 shrink-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm tên HS, lớp, SBD, đề..."
                className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Active Students Table */}
          {filteredSessions.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 py-6 text-center text-xs text-slate-400">
              Không tìm thấy học sinh phù hợp với bộ lọc hiện tại.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/70">
              <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/95 text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Học sinh</th>
                      <th className="px-3 py-2.5">Đề đang làm</th>
                      <th className="px-3 py-2.5">Tiến độ</th>
                      <th className="px-3 py-2.5">Thời gian</th>
                      <th className="px-3 py-2.5">Vi phạm</th>
                      <th className="px-4 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredSessions.map((item) => {
                      const { elapsedSec, remainingSec } = getTimings(item);
                      const isOvertime = remainingSec <= 0 || item.connection_state === 'OVERTIME';
                      const isLowTime = !isOvertime && remainingSec <= 300;
                      const isIdle = !isOvertime && item.connection_state === 'IDLE';

                      return (
                        <tr
                          key={item.session_id}
                          className={`transition-colors ${
                            isOvertime
                              ? 'bg-rose-950/20 hover:bg-rose-950/30'
                              : 'hover:bg-slate-900/60'
                          }`}
                        >
                          {/* Student */}
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-bold text-xs text-white ${
                                  isOvertime
                                    ? 'bg-rose-600'
                                    : isIdle
                                    ? 'bg-amber-600'
                                    : 'bg-emerald-600'
                                }`}
                              >
                                {item.full_name.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-white truncate max-w-[180px]">
                                    {item.full_name}
                                  </span>
                                  {isOvertime ? (
                                    <span className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                      Quá giờ
                                    </span>
                                  ) : isIdle ? (
                                    <span
                                      className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                      title="Chưa thấy tín hiệu lưu nháp trong 45s gần đây"
                                    >
                                      Chậm tín hiệu
                                    </span>
                                  ) : (
                                    <span className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                      Online
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {item.class_name} • SBD:{' '}
                                  <span className="font-mono text-slate-300">{item.school_id}</span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Exam */}
                          <td className="px-3 py-2.5 max-w-[260px]">
                            <button
                              type="button"
                              onClick={() => onOpenLiveProctor(item.exam_id)}
                              className="text-left font-semibold text-blue-300 hover:text-blue-200 hover:underline truncate block max-w-full cursor-pointer"
                              title={`Mở phòng giám sát: ${item.exam_title}`}
                            >
                              {item.exam_title}
                            </button>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
                              <span>{item.duration_minutes}p</span>
                              {item.selected_branch && item.selected_branch !== 'NONE' && (
                                <span className="rounded bg-indigo-500/20 px-1.5 py-0.2 font-mono font-bold text-indigo-300">
                                  {item.selected_branch}
                                </span>
                              )}
                              {item.extra_time_minutes > 0 && (
                                <span className="text-amber-400 font-bold">
                                  +{item.extra_time_minutes}p
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Progress */}
                          <td className="px-3 py-2.5 min-w-[140px]">
                            <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                              <span className="text-slate-200 font-semibold">
                                {item.answered_count}/{item.total_questions} câu
                              </span>
                              <span className="text-slate-400">{item.progress_percentage}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-300"
                                style={{ width: `${item.progress_percentage}%` }}
                              />
                            </div>
                          </td>

                          {/* Timings */}
                          <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">
                            <div className="flex items-center gap-1 text-slate-400" title={`Vào lúc ${formatTimeShort(item.start_time)}`}>
                              <Clock className="h-3 w-3 text-slate-500" />
                              <span>Vào: {formatTimeShort(item.start_time)}</span>
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="inline-flex items-center gap-1 text-sky-300" title="Thời gian đã làm">
                                <Timer className="h-3 w-3" />
                                {formatCountdownMMSS(elapsedSec)}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-bold ${
                                  isOvertime
                                    ? 'text-rose-400'
                                    : isLowTime
                                    ? 'text-amber-300'
                                    : 'text-emerald-300'
                                }`}
                                title="Thời gian còn lại"
                              >
                                <Hourglass className="h-3 w-3" />
                                {isOvertime
                                  ? `Quá ${formatCountdownMMSS(Math.abs(remainingSec))}`
                                  : formatCountdownMMSS(remainingSec)}
                              </span>
                            </div>
                          </td>

                          {/* Violations */}
                          <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                            {item.violation_count > 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-red-500/15 border border-red-500/30 px-2 py-0.5 text-[11px] font-bold text-red-400">
                                <AlertTriangle className="h-3 w-3" />
                                {item.violation_count}/{item.max_violations}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-500">0/{item.max_violations}</span>
                            )}
                          </td>

                          {/* Quick Actions */}
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenLiveProctor(item.exam_id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 border border-red-500/30 px-2.5 py-1 text-[11px] font-bold text-red-300 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                                title="Mở Live Proctor (Gia hạn, Mở khóa, Thu bài)"
                              >
                                <Radio className="h-3 w-3" />
                                <span>Giám sát</span>
                              </button>
                              {onInspectStudent && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onInspectStudent({ id: item.student_id, name: item.full_name })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition-colors cursor-pointer"
                                  title="Xem lịch sử & tiến độ học sinh"
                                >
                                  <Eye className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
