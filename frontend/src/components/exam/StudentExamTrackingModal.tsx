import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { assessmentApi } from '../../services/api';
import { StudentExamTrackingData } from '../../types';
import {
  X,
  User,
  CheckCircle2,
  Clock,
  AlertCircle,
  Search,
  ExternalLink,
  Award,
  BookOpen,
  Calendar,
  AlertTriangle,
} from 'lucide-react';

interface Props {
  studentId: number;
  studentNameHint?: string;
  onClose: () => void;
}

type TrackingTab = 'ALL' | 'COMPLETED' | 'NOT_STARTED' | 'IN_PROGRESS';

export const StudentExamTrackingModal: React.FC<Props> = ({
  studentId,
  studentNameHint,
  onClose,
}) => {
  const navigate = useNavigate();
  const [data, setData] = useState<StudentExamTrackingData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [activeTab, setActiveTab] = useState<TrackingTab>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    const fetchTracking = async () => {
      setIsLoading(true);
      setError('');
      try {
        const res = await assessmentApi.getStudentExamTracking(studentId);
        setData(res);
      } catch (err: any) {
        setError(err.response?.data?.detail || 'Không thể tải dữ liệu tiến độ của học sinh.');
      } finally {
        setIsLoading(false);
      }
    };
    fetchTracking();
  }, [studentId]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const qLower = searchQuery.trim().toLowerCase();

  const filteredCompleted = useMemo(
    () =>
      (data?.completed_exams || []).filter((item) =>
        item.exam_title.toLowerCase().includes(qLower)
      ),
    [data, qLower]
  );

  const filteredInProgress = useMemo(
    () =>
      (data?.in_progress_exams || []).filter((item) =>
        item.exam_title.toLowerCase().includes(qLower)
      ),
    [data, qLower]
  );

  const filteredNotStarted = useMemo(
    () =>
      (data?.not_started_exams || []).filter((item) =>
        item.exam_title.toLowerCase().includes(qLower)
      ),
    [data, qLower]
  );

  const renderDeadlineBadge = (status: 'UPCOMING' | 'OPEN' | 'EXPIRED') => {
    if (status === 'EXPIRED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/15 text-red-400 border border-red-500/30">
          <AlertTriangle className="h-3 w-3" /> Đã quá hạn
        </span>
      );
    }
    if (status === 'UPCOMING') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-500/15 text-slate-300 border border-slate-500/30">
          <Calendar className="h-3 w-3" /> Chưa mở
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
        <Clock className="h-3 w-3" /> Đang mở
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-4xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Tra cứu Tiến độ Học sinh: {data?.student.full_name || studentNameHint || '...'}
              </h3>
              {data?.student && (
                <p className="text-xs text-slate-400 mt-0.5">
                  Lớp: <span className="text-blue-300 font-semibold">{data.student.class_name}</span> • Tài khoản:{' '}
                  <span className="font-mono text-slate-300">{data.student.username}</span>
                  {data.student.student_id && data.student.student_id !== data.student.username && (
                    <> • SBD: <span className="font-mono text-slate-300">{data.student.student_id}</span></>
                  )}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {isLoading ? (
            <div className="py-16 text-center text-slate-400 text-sm">
              <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-blue-500 border-r-transparent mb-3"></div>
              <p>Đang tổng hợp danh sách bài thi của học sinh...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : data ? (
            <>
              {/* KPI Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                  <div className="text-xs text-slate-400">Tổng bài được giao</div>
                  <div className="text-xl font-bold text-white mt-1">{data.summary.total_assigned}</div>
                </div>
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
                  <div className="text-xs text-emerald-400">Đã hoàn thành</div>
                  <div className="text-xl font-bold text-emerald-300 mt-1">
                    {data.summary.completed_count}{' '}
                    <span className="text-xs font-normal text-emerald-400/80">
                      ({data.summary.completion_rate}%)
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3.5">
                  <div className="text-xs text-rose-400">Chưa làm</div>
                  <div className="text-xl font-bold text-rose-300 mt-1">{data.summary.not_started_count}</div>
                </div>
                <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-3.5">
                  <div className="text-xs text-indigo-400">Điểm TB (gần nhất)</div>
                  <div className="text-xl font-bold text-indigo-300 mt-1 flex items-center gap-1.5">
                    <Award className="h-4 w-4 text-indigo-400" />
                    {data.summary.average_score}
                  </div>
                </div>
              </div>

              {/* Filter Tabs & Search */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => setActiveTab('ALL')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      activeTab === 'ALL'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Tất cả ({data.summary.total_assigned})
                  </button>
                  <button
                    onClick={() => setActiveTab('COMPLETED')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      activeTab === 'COMPLETED'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Đã làm ({data.summary.completed_count})
                  </button>
                  <button
                    onClick={() => setActiveTab('NOT_STARTED')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      activeTab === 'NOT_STARTED'
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Chưa làm ({data.summary.not_started_count})
                  </button>
                  {data.summary.in_progress_count > 0 && (
                    <button
                      onClick={() => setActiveTab('IN_PROGRESS')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        activeTab === 'IN_PROGRESS'
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      Đang làm ({data.summary.in_progress_count})
                    </button>
                  )}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Tìm tên bài kiểm tra..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Completed Exams Section */}
              {(activeTab === 'ALL' || activeTab === 'COMPLETED') && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    Các bài đã làm ({filteredCompleted.length})
                  </h4>
                  {filteredCompleted.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 text-xs text-slate-500 text-center">
                      Chưa có bài kiểm tra nào đã hoàn thành.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/50 overflow-hidden">
                      {filteredCompleted.map((item) => (
                        <div
                          key={item.exam_id}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-900/60 transition-colors"
                        >
                          <div className="space-y-1">
                            <div className="font-semibold text-sm text-slate-100 flex items-center gap-2">
                              <BookOpen className="h-4 w-4 text-emerald-400 shrink-0" />
                              <span>{item.exam_title}</span>
                            </div>
                            <div className="text-xs text-slate-400 flex flex-wrap items-center gap-3 pl-6">
                              <span>Nộp lúc: {item.submit_time || '—'}</span>
                              <span>Số lượt: {item.attempts_used}/{item.max_attempts || '∞'}</span>
                              {item.violation_count > 0 && (
                                <span className="text-amber-400">Vi phạm: {item.violation_count}</span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 self-end sm:self-center">
                            <div className="text-right">
                              <div className="text-sm font-bold text-emerald-400">
                                {item.latest_score} / {item.max_scale}đ
                              </div>
                              {item.attempts_used > 1 && item.best_score !== item.latest_score && (
                                <div className="text-[11px] text-slate-400">
                                  Cao nhất: {item.best_score}đ
                                </div>
                              )}
                            </div>
                            <button
                              onClick={() => {
                                onClose();
                                navigate(`/result/${item.latest_session_id}`);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600/20 border border-blue-500/30 px-2.5 py-1.5 text-xs font-semibold text-blue-300 hover:bg-blue-600 hover:text-white transition-colors"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Xem bài
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* In-Progress Exams Section */}
              {(activeTab === 'ALL' || activeTab === 'IN_PROGRESS') && filteredInProgress.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Clock className="h-4 w-4" />
                    Các bài đang làm dở ({filteredInProgress.length})
                  </h4>
                  <div className="divide-y divide-slate-800 rounded-xl border border-amber-500/20 bg-amber-500/5 overflow-hidden">
                    {filteredInProgress.map((item) => (
                      <div key={item.exam_id} className="p-3.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-sm text-slate-100">{item.exam_title}</div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            Bắt đầu: {item.start_time || '—'} • Vi phạm: {item.violation_count}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          Đang làm bài
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Not Started Exams Section */}
              {(activeTab === 'ALL' || activeTab === 'NOT_STARTED') && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-rose-400 flex items-center gap-1.5">
                    <AlertCircle className="h-4 w-4" />
                    Các bài chưa làm ({filteredNotStarted.length})
                  </h4>
                  {filteredNotStarted.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 text-xs text-slate-500 text-center">
                      Học sinh đã hoàn thành tất cả các bài được giao!
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/50 overflow-hidden">
                      {filteredNotStarted.map((item) => (
                        <div
                          key={item.exam_id}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-900/60 transition-colors"
                        >
                          <div className="space-y-1">
                            <div className="font-semibold text-sm text-slate-200">{item.exam_title}</div>
                            <div className="text-xs text-slate-400 flex flex-wrap items-center gap-3">
                              <span>Thời lượng: {item.duration_minutes} phút</span>
                              {item.assigned_end_time && (
                                <span>Hạn nộp: {item.assigned_end_time}</span>
                              )}
                            </div>
                          </div>
                          <div className="self-end sm:self-center">
                            {renderDeadlineBadge(item.deadline_status)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
