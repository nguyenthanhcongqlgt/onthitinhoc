import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { assessmentApi } from '../services/api';
import { ExamSessionDetail } from '../types';
import { MathFormula } from '../components/exam/MathFormula';
import { CodeViewer } from '../components/exam/CodeViewer';
import { QuestionDisputeModal } from '../components/exam/QuestionDisputeModal';
import { formatDurationCompact, formatTimeShort, getSubmissionBadgeMeta } from '../utils/examTimeUtils';
import {
  Home,
  Award,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  AlertCircle,
  ArrowLeft,
  ShieldAlert,
  Layers,
  Sparkles,
  Flag,
  Lock,
  Clock,
  EyeOff,
} from 'lucide-react';
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from 'recharts';

export const ExamResult: React.FC = () => {
  const { user } = useAuth();
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [session, setSession] = useState<ExamSessionDetail | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Dispute / Report Question Modal State
  const [disputeQuestion, setDisputeQuestion] = useState<{ id: number; number: number; content: string } | null>(null);
  const [answerFilter, setAnswerFilter] = useState<'ALL' | 'PART_I' | 'PART_II' | 'REVIEW'>('ALL');

  useEffect(() => {
    // Đảm bảo thoát hoàn toàn khỏi chế độ toàn màn hình khi vào trang kết quả thi
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    const fetchResult = async () => {
      if (!sessionId) return;
      setIsLoading(true);
      setErrorMsg('');
      try {
        const data = await assessmentApi.getSessionDetail(Number(sessionId));
        setSession(data);
      } catch (err: any) {
        console.error(err);
        setErrorMsg(err.response?.data?.detail || 'Không thể tải kết quả bài thi. Vui lòng kiểm tra kết nối mạng.');
      } finally {
        setIsLoading(false);
      }
    };
    fetchResult();
  }, [sessionId]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-300">
        <div className="text-center space-y-3">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-blue-500 border-r-transparent"></div>
          <p className="text-sm font-semibold">Đang tổng hợp báo cáo khảo thí số...</p>
        </div>
      </div>
    );
  }

  if (errorMsg || !session) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-slate-300 p-6">
        <div className="bg-slate-800/50 p-8 rounded-2xl border border-slate-700 max-w-md w-full text-center space-y-4 shadow-xl">
          <div className="w-16 h-16 bg-red-500/20 text-red-400 rounded-full flex items-center justify-center mx-auto mb-2">
            <AlertCircle size={32} />
          </div>
          <h2 className="text-xl font-bold text-white">Lỗi Tải Dữ Liệu</h2>
          <p className="text-slate-400 text-sm leading-relaxed">{errorMsg || 'Không tìm thấy dữ liệu bài làm này.'}</p>
          <div className="pt-4 flex flex-col gap-3">
            <button 
              onClick={() => window.location.reload()}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-colors"
            >
              Thử Lại
            </button>
            <button 
              onClick={() => navigate('/dashboard')}
              className="w-full py-2.5 bg-slate-700 hover:bg-slate-600 text-white font-bold rounded-xl transition-colors"
            >
              Về Bảng Điều Khiển
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Prepare data for Competency Radar Chart
  const competencyMap: Record<string, string> = {
    PROG_BASIC: 'Lập trình cơ bản',
    ALGO_DS: 'Thuật toán & CTDL',
    OPTIMIZATION: 'Tối ưu hóa',
    DB_NETWORK: 'CSDL & Mạng',
    ICT_APP: 'Ứng dụng Tin học',
  };

  const radarData = Object.entries(session.competency_scores || {}).map(([key, val]) => ({
    subject: competencyMap[key] || key,
    score: val.percentage,
    fullMark: 100,
  }));

  const isViolationLocked = session.status === 'LOCKED_VIOLATION';

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Top Action */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-950/60 px-4 py-2 text-xs font-bold text-blue-300 hover:bg-blue-600 hover:text-white transition-all shadow-sm"
              title="Về Trang Chủ hệ thống"
            >
              <Home className="h-4 w-4" />
              Trang Chủ
            </Link>
            <button
              onClick={() => navigate(user?.role === 'STUDENT' ? '/dashboard' : '/teacher')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Về Bảng Điều Khiển
            </button>
          </div>
          <span className="text-xs font-semibold text-slate-400">
            Mã phiên thi: #{session.id} • Thí sinh: {session.student_name}
          </span>
        </div>

        {/* Violation Banner if Locked */}
        {isViolationLocked && (
          <div className="rounded-3xl border border-red-500/40 bg-red-950/40 backdrop-blur-md p-6 text-red-200 space-y-2">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 text-white">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-white">BÀI THI BỊ KHÓA DO VI PHẠM QUY CHẾ</h3>
                <p className="text-xs text-red-300">
                  {session.lock_reason || 'Vi phạm chuyển tab quá số lần cho phép.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Score Header Card */}
        <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-950/80 p-8 shadow-2xl">
          {session.total_score === null || session.total_score === undefined ? (
            <div className="text-center py-6 space-y-3">
              <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/30">
                <EyeOff className="h-7 w-7" />
              </div>
              <h3 className="text-xl font-bold text-white">ĐIỂM SỐ ĐANG ĐƯỢC BẢO MẬT</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Giáo viên đã cấu hình giữ bí mật điểm số cho kỳ thi này. Điểm số và xếp hạng của bạn sẽ được Thầy/Cô công bố sau khi toàn bộ các lớp hoàn thành bài thi.
              </p>
              {session.result_release_at && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-bold text-amber-200">
                  <Clock className="h-4 w-4 text-amber-400 shrink-0" />
                  <span>
                    Thời gian công bố dự kiến:{' '}
                    {(() => {
                      const d = new Date(session.result_release_at);
                      if (isNaN(d.getTime())) return session.result_release_at;
                      const pad = (n: number) => String(n).padStart(2, '0');
                      return `${pad(d.getHours())}:${pad(d.getMinutes())} ngày ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
                    })()}
                  </span>
                </div>
              )}
              <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-slate-300 font-semibold">
                <span>Trạng thái: </span>
                <strong className="text-emerald-400">{session.status_display}</strong>
                {(() => {
                  const subMeta = getSubmissionBadgeMeta(session.submission_type, session.submission_type_display);
                  if (!subMeta || subMeta.label.toLowerCase() === (session.status_display || '').toLowerCase()) return null;
                  return (
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${subMeta.className}`}>
                      {subMeta.label}
                    </span>
                  );
                })()}
                {session.duration_spent_seconds !== null && session.duration_spent_seconds !== undefined && (
                  <span className="text-sky-300 font-mono">
                    • Làm bài: {formatDurationCompact(session.duration_spent_seconds)}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                {/* Total Score */}
                <div className="text-center md:text-left space-y-1.5">
                  <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-blue-400">
                    <Award className="h-4 w-4" /> Tổng Điểm Đạt Được
                  </span>
                  <div className="flex items-baseline justify-center md:justify-start gap-2">
                    <span className="font-mono text-5xl sm:text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400">
                      {session.total_score}
                    </span>
                    <span className="text-sm font-semibold text-slate-400">/ {session.exam_total_points ?? '20.00'} điểm</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 pt-1">
                    <span className="text-xs text-slate-400">
                      Trạng thái: <strong className="text-slate-200">{session.status_display}</strong>
                    </span>
                    {(() => {
                      const subMeta = getSubmissionBadgeMeta(session.submission_type, session.submission_type_display);
                      if (!subMeta || subMeta.label.toLowerCase() === (session.status_display || '').toLowerCase()) return null;
                      return (
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${subMeta.className}`}>
                          {subMeta.label}
                        </span>
                      );
                    })()}
                  </div>
                  {(session.duration_spent_seconds !== null && session.duration_spent_seconds !== undefined) && (
                    <p className="text-[11px] text-slate-400 font-mono">
                      Thời lượng: <strong className="text-sky-300">{formatDurationCompact(session.duration_spent_seconds)}</strong>
                      {session.start_time && (
                        <span className="text-slate-500">
                          {' '}({formatTimeShort(session.start_time)}{session.submit_time ? ` → ${formatTimeShort(session.submit_time)}` : ''})
                        </span>
                      )}
                    </p>
                  )}
                </div>

                {/* Part Breakdown */}
                {session.section_summary ? (() => {
                  const ss = session.section_summary;
                  const eff = ss.conclusion.effective_branch;

                  const renderBranchCard = (
                    label: string,
                    accentClass: string,
                    brKey: 'CS' | 'ICT',
                    item: NonNullable<typeof ss.part2_cs>
                  ) => {
                    if (item.status === 'NO_QUESTIONS' || item.total_questions === 0) return null;
                    const isUsed = eff === brKey;
                    const isSkipped = item.status === 'SKIPPED';
                    const isNotSelected = item.status === 'NOT_SELECTED';
                    return (
                      <div
                        className={`rounded-2xl border p-4 ${
                          isUsed
                            ? 'border-emerald-500/40 bg-emerald-950/20'
                            : isSkipped || isNotSelected
                            ? 'border-slate-800/80 bg-slate-900/40 opacity-85'
                            : 'border-slate-800 bg-slate-900/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className={`text-[11px] font-bold uppercase ${accentClass}`}>
                            {label}
                          </span>
                          {isUsed ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              Tính điểm
                            </span>
                          ) : isSkipped ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30">
                              Không làm
                            </span>
                          ) : isNotSelected ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                              Không chọn
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                              Không lấy (thấp hơn)
                            </span>
                          )}
                        </div>

                        {isNotSelected ? (
                          <>
                            <div className="font-mono text-lg font-bold text-slate-400">Không thi</div>
                            <div className="text-xs text-slate-500 mt-1">
                              {item.total_questions} câu ({item.total_subitems} ý) • Không tính vào điểm
                            </div>
                          </>
                        ) : isSkipped ? (
                          <>
                            <div className="font-mono text-2xl font-bold text-slate-400">
                              0.00 <span className="text-sm font-normal">/ {item.max_score.toFixed(2)}đ</span>
                            </div>
                            <div className="text-xs text-rose-300/90 mt-1">
                              Bỏ trống 0/{item.total_questions} câu • Không tính vào điểm
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="font-mono text-2xl font-bold text-white">
                              {item.score.toFixed(2)}{' '}
                              <span className="text-sm text-slate-400 font-normal">/ {item.max_score.toFixed(2)}đ</span>
                            </div>
                            <div className="text-xs text-slate-300 mt-1">
                              Đúng trọn <strong className="text-white">{item.full_correct_questions}/{item.total_questions}</strong> câu •{' '}
                              <strong className="text-white">{item.correct_subitems}/{item.total_subitems}</strong> ý
                            </div>
                          </>
                        )}
                      </div>
                    );
                  };

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 col-span-2">
                      {/* Part 1 */}
                      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[11px] font-bold uppercase text-blue-400">
                            Phần I: Trắc nghiệm
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30">
                            Tính điểm
                          </span>
                        </div>
                        <div className="font-mono text-2xl font-bold text-white">
                          {ss.part1.score.toFixed(2)}{' '}
                          <span className="text-sm text-slate-400 font-normal">/ {ss.part1.max_score.toFixed(2)}đ</span>
                        </div>
                        <div className="text-xs text-slate-300 mt-1">
                          Đúng <strong className="text-white">{ss.part1.correct_questions}/{ss.part1.total_questions}</strong> câu
                          {ss.part1.answered_questions < ss.part1.total_questions && (
                            <span className="text-amber-300 ml-1">
                              (Đã làm {ss.part1.answered_questions}/{ss.part1.total_questions})
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Part 2 Common */}
                      {ss.part2_common.total_questions > 0 && (
                        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[11px] font-bold uppercase text-indigo-400">
                              Phần II: Phần Chung
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                              Tính điểm
                            </span>
                          </div>
                          <div className="font-mono text-2xl font-bold text-white">
                            {ss.part2_common.score.toFixed(2)}{' '}
                            <span className="text-sm text-slate-400 font-normal">/ {ss.part2_common.max_score.toFixed(2)}đ</span>
                          </div>
                          <div className="text-xs text-slate-300 mt-1">
                            Đúng trọn <strong className="text-white">{ss.part2_common.full_correct_questions}/{ss.part2_common.total_questions}</strong> câu •{' '}
                            <strong className="text-white">{ss.part2_common.correct_subitems}/{ss.part2_common.total_subitems}</strong> ý
                          </div>
                        </div>
                      )}

                      {renderBranchCard('Phần II: Nhánh CS (KHMT)', 'text-cyan-300', 'CS', ss.part2_cs)}
                      {renderBranchCard('Phần II: Nhánh ICT (THƯD)', 'text-purple-300', 'ICT', ss.part2_ict)}
                    </div>
                  );
                })() : (
                  <div className="grid grid-cols-2 gap-3 col-span-2">
                    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                      <div className="text-[11px] font-bold uppercase text-blue-400 mb-1">
                        Phần I: Trắc nghiệm
                      </div>
                      <div className="font-mono text-2xl font-bold text-white">
                        {session.part1_score} <span className="text-sm text-slate-400 font-normal">/ {session.exam_part1_total_points ?? '12.00'}đ</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        Đúng {session.part1_correct_count} câu
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                      <div className="text-[11px] font-bold uppercase text-indigo-400 mb-1">
                        Phần II: Đúng / Sai ({session.selected_branch === 'BOTH' ? 'Cả CS & ICT' : session.selected_branch === 'NONE' ? 'Chưa chọn nhánh' : session.selected_branch})
                      </div>
                      <div className="font-mono text-2xl font-bold text-white">
                        {session.part2_score} <span className="text-sm text-slate-400 font-normal">/ {session.exam_part2_total_points ?? '8.00'}đ</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        Đúng {session.part2_correct_subitems_count} ý
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Explicit Conclusion Banner */}
              {session.section_summary && (
                <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-indigo-200 font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>Kết luận cách tính điểm:</span>
                    <span className="font-mono text-white font-bold">
                      {session.section_summary.conclusion.formula_text}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    Phần không làm / không chọn không được tính vào điểm
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Competency Radar Chart & Diagnostics */}
        <section className="rounded-3xl border border-slate-800 bg-slate-950/80 p-6 sm:p-8 shadow-xl space-y-6">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-4">
            <Sparkles className="h-5 w-5 text-indigo-400" />
            <h3 className="text-lg font-bold text-white">
              BIỂU ĐỒ NĂNG LỰC HỌC SINH (SPIDER / RADAR CHART)
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            {/* Radar Chart */}
            <div className="h-72 w-full flex items-center justify-center">
              {radarData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="75%" data={radarData}>
                    <PolarGrid stroke="#334155" />
                    <PolarAngleAxis dataKey="subject" stroke="#94a3b8" tick={{ fill: '#cbd5e1', fontSize: 11 }} />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="#475569" />
                    <Radar
                      name="Năng lực"
                      dataKey="score"
                      stroke="#6366f1"
                      fill="#6366f1"
                      fillOpacity={0.45}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              ) : (
                <div className="text-xs text-slate-500">Chưa đủ dữ liệu biểu đồ năng lực.</div>
              )}
            </div>

            {/* Learning Intelligence Feedback */}
            <div className="space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                Đánh giá Chuyên môn & Định hướng Bồi dưỡng:
              </h4>
              <div className="space-y-3">
                {Object.entries(session.competency_scores || {}).map(([key, val]) => (
                  <div key={key} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-slate-300">{competencyMap[key] || key}</span>
                      <span className="font-mono text-indigo-400 font-bold">{val.percentage}% ({val.earned}/{val.max}đ)</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, Math.max(0, val.percentage))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Violations Log List */}
        {session.violations && session.violations.length > 0 && (
          <section className="rounded-3xl border border-slate-800 bg-slate-950/80 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-400" />
              <h3 className="text-base font-bold text-white">
                NHẬT KÝ GIÁM SÁT VI PHẠM TRONG PHÒNG THI ({session.violations.length} LẦN)
              </h3>
            </div>
            <div className="space-y-2">
              {session.violations.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-red-400">#{v.violation_number}</span>
                    <span className="font-semibold text-slate-200">{v.violation_type_display}</span>
                    <span className="text-slate-400">- {v.details || 'Hệ thống tự động phát hiện'}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {new Date(v.timestamp).toLocaleTimeString('vi-VN')}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Question by Question Review */}
        {session.answers && session.answers.length > 0 && (() => {
          const allAnswers = session.answers;
          const part1Count = allAnswers.filter((a) => a.question_part === 'PART_I').length;
          const part2Count = allAnswers.filter((a) => a.question_part === 'PART_II').length;
          const hasScores = allAnswers.some((a) => a.score_awarded !== null && a.score_awarded !== undefined);
          const isNeedsReview = (a: typeof allAnswers[number]) => {
            if (a.score_awarded === null || a.score_awarded === undefined) return false;
            if (a.question_part === 'PART_I') return a.is_correct !== true;
            const totalSub = a.part2_details?.length || 4;
            return (a.correct_subitems_count ?? 0) < totalSub;
          };
          const reviewCount = hasScores ? allAnswers.filter(isNeedsReview).length : 0;

          const filteredAnswers = allAnswers.filter((a) => {
            if (answerFilter === 'PART_I') return a.question_part === 'PART_I';
            if (answerFilter === 'PART_II') return a.question_part === 'PART_II';
            if (answerFilter === 'REVIEW') return isNeedsReview(a);
            return true;
          });

          const choiceOwnerLabel = user?.role === 'STUDENT' ? 'Bạn chọn' : 'HS chọn';

          return (
          <section className="rounded-3xl border border-slate-800 bg-slate-950/80 p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-blue-400" />
                <h3 className="text-lg font-bold text-white">
                  CHI TIẾT ĐÁP ÁN & LỜI GIẢI CÁC CÂU HỎI
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAnswerFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    answerFilter === 'ALL'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  Tất cả ({allAnswers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAnswerFilter('PART_I')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    answerFilter === 'PART_I'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  Phần I ({part1Count})
                </button>
                <button
                  type="button"
                  onClick={() => setAnswerFilter('PART_II')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    answerFilter === 'PART_II'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  Phần II - Đúng/Sai ({part2Count})
                </button>
                {hasScores && (
                  <button
                    type="button"
                    onClick={() => setAnswerFilter('REVIEW')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      answerFilter === 'REVIEW'
                        ? 'bg-amber-600 text-white'
                        : 'bg-slate-900 text-amber-300 border border-slate-800 hover:bg-slate-800'
                    }`}
                  >
                    Chưa đạt tối đa ({reviewCount})
                  </button>
                )}
              </div>
            </div>

            {filteredAnswers.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">
                Không có câu hỏi nào trong mục này.
              </div>
            ) : (
            <div className="space-y-4">
              {filteredAnswers.map((ans) => {
                const samePartAnswers = allAnswers.filter((item) => item.question_part === ans.question_part);
                const partIdx = samePartAnswers.findIndex((item) => item.id === ans.id);
                const displayNumber = ans.question_order_index || (partIdx >= 0 ? partIdx + 1 : 1);
                const scoreKnown = ans.score_awarded !== null && ans.score_awarded !== undefined;

                return (
                <div
                  key={ans.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-slate-200">
                        Câu {displayNumber}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                          ans.question_part === 'PART_I'
                            ? 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                            : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30'
                        }`}
                      >
                        {ans.question_part === 'PART_I'
                          ? 'Phần I • Trắc nghiệm'
                          : `Phần II • Đúng/Sai (${ans.question_branch === 'COMMON' ? 'Phần Chung' : ans.question_branch})`}
                      </span>
                    </div>

                    {scoreKnown ? (
                      <span
                        className={`font-mono text-xs font-bold px-2.5 py-1 rounded-lg ${
                          Number(ans.score_awarded) > 0
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-red-500/20 text-red-300 border border-red-500/30'
                        }`}
                      >
                        +{ans.score_awarded} {ans.question_point ? `/ ${ans.question_point}` : ''} điểm
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
                        <Lock className="h-3 w-3 text-amber-400" /> Đang bảo mật
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-slate-300 space-y-2">
                    <MathFormula text={ans.question_content} />
                    {ans.question_code_snippet && (
                      <CodeViewer
                        code={ans.question_code_snippet}
                        language={ans.question_code_language || 'python'}
                      />
                    )}
                  </div>

                  {ans.question_part === 'PART_I' && (
                    <div className="space-y-2.5">
                      {ans.part1_options && ans.part1_options.length > 0 && (
                        <div className="space-y-2 pt-1">
                          {ans.part1_options.map((opt) => {
                            const isSelected = ans.selected_option === opt.id;
                            const isCorrectOpt = opt.is_correct === true;

                            let boxStyle = 'border-slate-800 bg-slate-950/50 text-slate-300';
                            if (isCorrectOpt) {
                              boxStyle = 'border-emerald-500/40 bg-emerald-950/25 text-emerald-100';
                            } else if (isSelected && opt.is_correct === false) {
                              boxStyle = 'border-red-500/40 bg-red-950/25 text-red-100';
                            } else if (isSelected) {
                              boxStyle = 'border-blue-500/40 bg-blue-950/25 text-blue-100';
                            }

                            return (
                              <div
                                key={opt.id}
                                className={`rounded-xl border p-3 text-xs space-y-1.5 ${boxStyle}`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="leading-relaxed">
                                    <strong className="text-indigo-300 mr-1.5">{opt.label}.</strong>
                                    <MathFormula text={opt.content} />
                                  </div>
                                  <div className="shrink-0 flex items-center gap-1.5">
                                    {isSelected && (
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                          opt.is_correct === true
                                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                            : opt.is_correct === false
                                            ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                                            : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                        }`}
                                      >
                                        HS chọn
                                      </span>
                                    )}
                                    {isCorrectOpt && (
                                      <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                                        <CheckCircle2 className="h-3.5 w-3.5" /> Đáp án đúng
                                      </span>
                                    )}
                                    {isSelected && opt.is_correct === false && (
                                      <span className="inline-flex items-center gap-1 text-red-400 font-semibold">
                                        <XCircle className="h-3.5 w-3.5" /> Sai
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {opt.code_snippet && (
                                  <CodeViewer
                                    code={opt.code_snippet}
                                    language={ans.question_code_language || 'python'}
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="text-xs text-slate-400 flex flex-wrap items-center gap-3 pt-1">
                        <span>
                          Lựa chọn:{' '}
                          <strong className="text-white">
                            {ans.selected_option_label ? `Ý ${ans.selected_option_label}` : 'Chưa chọn'}
                          </strong>
                        </span>
                        {ans.is_correct === true ? (
                          <span className="text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" /> (Chính xác)
                          </span>
                        ) : ans.is_correct === false ? (
                          <span className="text-red-400 font-semibold flex items-center gap-1">
                            <XCircle className="h-3.5 w-3.5" /> (Chưa chính xác)
                          </span>
                        ) : null}
                      </div>
                    </div>
                  )}

                  {ans.question_part === 'PART_II' && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                        <div>
                          <span>Số ý Đúng/Sai làm đúng: </span>
                          <strong className="text-indigo-300 font-bold font-mono">
                            {ans.correct_subitems_count !== null && ans.correct_subitems_count !== undefined
                              ? `${ans.correct_subitems_count} / ${ans.part2_details?.length || 4} ý`
                              : 'Đang bảo mật'}
                          </strong>
                        </div>
                        {ans.part2_details &&
                          ans.part2_details.length > 0 &&
                          ans.part2_details.every((sub) => sub.student_choice === null) && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-400 border border-slate-700 text-[11px] font-medium">
                              Chưa trả lời ý nào
                            </span>
                          )}
                      </div>

                      {ans.part2_details && ans.part2_details.length > 0 ? (
                        <div className="space-y-2 pt-1">
                          {ans.part2_details.map((sub) => {
                            const isUnanswered = sub.student_choice === null;
                            const choiceLabel =
                              sub.student_choice === true
                                ? 'Đúng'
                                : sub.student_choice === false
                                ? 'Sai'
                                : 'Chưa chọn';
                            const correctLabel =
                              sub.correct_answer === true
                                ? 'Đúng'
                                : sub.correct_answer === false
                                ? 'Sai'
                                : null;

                            let subBoxClass = 'border-slate-800 bg-slate-950/50';
                            if (isUnanswered) {
                              subBoxClass = 'border-slate-700/80 bg-slate-950/60';
                            } else if (sub.is_correct === true) {
                              subBoxClass = 'border-emerald-500/30 bg-emerald-950/20';
                            } else if (sub.is_correct === false) {
                              subBoxClass = 'border-red-500/30 bg-red-950/20';
                            }

                            return (
                              <div
                                key={sub.id}
                                className={`rounded-xl border p-3 text-xs space-y-2 ${subBoxClass}`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="text-slate-200 leading-relaxed">
                                    <strong className="text-indigo-300 mr-1.5">{sub.label})</strong>
                                    <MathFormula text={sub.content} />
                                  </div>

                                  {isUnanswered ? (
                                    <span className="shrink-0 inline-flex items-center gap-1 text-slate-400 font-medium bg-slate-800/80 px-2 py-0.5 rounded-md text-[11px]">
                                      Chưa chọn
                                    </span>
                                  ) : sub.is_correct === true ? (
                                    <span className="shrink-0 inline-flex items-center gap-1 text-emerald-400 font-semibold">
                                      <CheckCircle2 className="h-3.5 w-3.5" /> Đúng
                                    </span>
                                  ) : sub.is_correct === false ? (
                                    <span className="shrink-0 inline-flex items-center gap-1 text-red-400 font-semibold">
                                      <XCircle className="h-3.5 w-3.5" /> Sai
                                    </span>
                                  ) : null}
                                </div>

                                {sub.code_snippet && (
                                  <CodeViewer
                                    code={sub.code_snippet}
                                    language={ans.question_code_language || 'python'}
                                  />
                                )}

                                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                                  <span>
                                    {choiceOwnerLabel}:{' '}
                                    <strong
                                      className={
                                        sub.student_choice === null
                                          ? 'text-slate-500'
                                          : sub.student_choice
                                          ? 'text-blue-300'
                                          : 'text-amber-300'
                                      }
                                    >
                                      {choiceLabel}
                                    </strong>
                                  </span>
                                  {correctLabel && (
                                    <span>
                                      Đáp án đúng: <strong className="text-emerald-300">{correctLabel}</strong>
                                    </span>
                                  )}
                                </div>

                                {sub.explanation && (
                                  <div className="text-[11px] text-amber-200/90 bg-slate-950/60 rounded-lg px-2.5 py-1.5 border border-amber-500/20">
                                    <span className="font-semibold text-amber-400">Giải thích: </span>
                                    <MathFormula text={sub.explanation} />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs text-slate-400">
                          Không tìm thấy dữ liệu các ý a, b, c, d của câu hỏi này.
                        </div>
                      )}
                    </div>
                  )}

                  {ans.question_explanation && (
                    <div className="mt-3 p-3.5 rounded-xl bg-slate-950/70 border border-amber-500/20 text-xs text-slate-300 space-y-1.5">
                      <span className="text-[10px] font-bold uppercase text-amber-400 flex items-center gap-1">
                        <Sparkles className="h-3.5 w-3.5" /> Lời giải & Hướng dẫn chi tiết:
                      </span>
                      <div className="leading-relaxed">
                        <MathFormula text={ans.question_explanation} />
                      </div>
                    </div>
                  )}

                  {/* Dispute / Report Question Button */}
                  <div className="pt-2 border-t border-slate-800/80 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => setDisputeQuestion({ id: ans.question, number: displayNumber, content: ans.question_content })}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-red-400 hover:bg-red-500/10 px-2.5 py-1 rounded-lg transition-all"
                      title="Nếu phát hiện câu hỏi hoặc đáp án này có sai sót, hãy gửi phản ánh cho Thầy/Cô"
                    >
                      <Flag className="h-3.5 w-3.5 text-red-400" />
                      <span>Báo lỗi câu hỏi này 🚩</span>
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
            )}
          </section>
          );
        })()}

        {/* Question Dispute Modal */}
        {disputeQuestion && (
          <QuestionDisputeModal
            isOpen={true}
            onClose={() => setDisputeQuestion(null)}
            examId={session.exam}
            questionId={disputeQuestion.id}
            questionNumber={disputeQuestion.number}
            questionContent={disputeQuestion.content}
            sessionId={session.id}
          />
        )}

        {/* Bottom Navigation Actions */}
        <div className="pt-6 border-t border-slate-800/80 flex items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl border border-blue-500/40 bg-blue-950/60 px-5 py-2.5 text-xs font-bold text-blue-300 hover:bg-blue-600 hover:text-white transition-all shadow-sm"
            title="Về Trang Chủ hệ thống"
          >
            <Home className="h-4 w-4" />
            Về Trang Chủ
          </Link>
          <button
            onClick={() => navigate(user?.role === 'STUDENT' ? '/dashboard' : '/teacher')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-5 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Về Bảng Điều Khiển
          </button>
        </div>
      </div>
    </div>
  );
};
