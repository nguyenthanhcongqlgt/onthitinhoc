import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { examsApi, assessmentApi } from '../services/api';
import { ExamAnalyticsData, PerStudentScore, QuestionBreakdown } from '../types';
import { SubmissionDonutChart } from '../components/exam/charts/SubmissionDonutChart';
import { StudentScoreBarChart } from '../components/exam/charts/StudentScoreBarChart';
import { QuestionBreakdownChart } from '../components/exam/charts/QuestionBreakdownChart';
import { QuestionStudentDetailPanel } from '../components/exam/charts/QuestionStudentDetailPanel';
import { StudentExamTrackingModal } from '../components/exam/StudentExamTrackingModal';
import { HsgReportPanel } from '../components/exam/HsgReportPanel';
import { ThptReportPanel } from '../components/exam/ThptReportPanel';
import { ExamOfficialReportPrintModal } from '../components/exam/ExamOfficialReportPrintModal';
import { useAuth } from '../context/AuthContext';
import { formatDurationCompact, formatTimeShort, getSubmissionBadgeMeta } from '../utils/examTimeUtils';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Bell,
  FileSpreadsheet,
  Eye,
  BarChart3,
  Users,
  Award,
  TrendingUp,
  Target,
  Download,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Copy,
  Building2,
  Printer,
  Lock,
  Unlock,
  UserX,
  GraduationCap,
  Image as ImageIcon,
  Code2,
} from 'lucide-react';

export const ExamReport: React.FC = () => {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState<ExamAnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSchool, setSelectedSchool] = useState('ALL');
  const [selectedClass, setSelectedClass] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'NOT_STARTED' | 'IN_PROGRESS'>('ALL');
  const [sortBy, setSortBy] = useState<'score_desc' | 'score_asc' | 'name'>('score_desc');
  const [isReminding, setIsReminding] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingAbsent, setIsExportingAbsent] = useState(false);
  const [isRegrading, setIsRegrading] = useState(false);
  const [isTogglingRelease, setIsTogglingRelease] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showClassComparison, setShowClassComparison] = useState(false);
  const [trackingStudent, setTrackingStudent] = useState<{ id: number; name: string } | null>(null);
  const [reportMode, setReportMode] = useState<'OVERVIEW' | 'HSG' | 'THPT'>('OVERVIEW');
  const [pinnedQuestionId, setPinnedQuestionId] = useState<number | null>(null);
  const [expandedAnalysisQids, setExpandedAnalysisQids] = useState<Set<number>>(() => new Set());

  const fetchAnalytics = useCallback(async (classFilter?: string, schoolFilter?: string) => {
    if (!examId) return;
    setIsLoading(true);
    setError('');
    try {
      const paramsObj: { class_name?: string; school?: string } = {};
      if (classFilter && classFilter !== 'ALL') paramsObj.class_name = classFilter;
      if (schoolFilter && schoolFilter !== 'ALL') paramsObj.school = schoolFilter;
      const res = await examsApi.getExamAnalytics(Number(examId), paramsObj);
      setData(res);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Không thể tải dữ liệu phân tích.');
    } finally {
      setIsLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    setPinnedQuestionId(null);
    setExpandedAnalysisQids(new Set());
    fetchAnalytics(selectedClass, selectedSchool);
  }, [fetchAnalytics, selectedClass, selectedSchool]);

  const handleRemindStudents = async () => {
    if (!examId) return;
    setIsReminding(true);
    try {
      const res = await examsApi.remindStudents(Number(examId));
      toast.success(res.message || `Đã tìm thấy ${res.total_not_started} học sinh chưa làm bài.`);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Không thể lấy danh sách nhắc nhở.');
    } finally {
      setIsReminding(false);
    }
  };

  const handleRegradeAll = async () => {
    if (!examId) return;
    setIsRegrading(true);
    try {
      const res = await assessmentApi.regradeExam(Number(examId));
      toast.success(res.message || 'Đã chấm lại điểm cho toàn bộ bài thi!');
      await fetchAnalytics(selectedClass, selectedSchool);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Không thể chấm lại bài thi.');
    } finally {
      setIsRegrading(false);
    }
  };

  const handleToggleReleaseResults = async () => {
    if (!examId || !data) return;
    setIsTogglingRelease(true);
    try {
      const nextRelease = !data.results_released;
      await examsApi.releaseResults(Number(examId), { release: nextRelease });
      toast.success(
        nextRelease
          ? 'Đã công bố điểm số cho học sinh!'
          : 'Đã tạm khóa hiển thị điểm số cho học sinh!'
      );
      await fetchAnalytics(selectedClass, selectedSchool);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Không thể thay đổi trạng thái công bố điểm.');
    } finally {
      setIsTogglingRelease(false);
    }
  };

  const handleExportExcel = async () => {
    if (!examId) return;
    setIsExporting(true);
    try {
      const blob = await examsApi.exportExcel(Number(examId), {
        school: selectedSchool !== 'ALL' ? selectedSchool : undefined,
        class_name: selectedClass !== 'ALL' ? selectedClass : undefined,
        mode: 'full',
      });
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `bang_diem_tong_hop_${examId}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Đã tải xuống bảng điểm Excel (3 sheet)!');
    } catch (err: any) {
      toast.error('Không thể xuất file Excel.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportAbsentExcel = async () => {
    if (!examId) return;
    setIsExportingAbsent(true);
    try {
      const blob = await examsApi.exportExcel(Number(examId), {
        school: selectedSchool !== 'ALL' ? selectedSchool : undefined,
        class_name: selectedClass !== 'ALL' ? selectedClass : undefined,
        mode: 'absent_only',
      });
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `ds_vang_thi_${examId}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Đã tải xuống danh sách học sinh vắng thi!');
    } catch {
      toast.error('Không thể xuất danh sách vắng thi.');
    } finally {
      setIsExportingAbsent(false);
    }
  };

  // Filter and sort students
  const getFilteredStudents = (): PerStudentScore[] => {
    if (!data?.per_student_scores) return [];
    let filtered = [...data.per_student_scores];

    // Search
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (s) =>
          s.student_name.toLowerCase().includes(q) ||
          s.student_class.toLowerCase().includes(q) ||
          (s.student_code || '').toLowerCase().includes(q) ||
          (s.student_school || '').toLowerCase().includes(q)
      );
    }

    // Filter by status
    if (statusFilter === 'COMPLETED') {
      filtered = filtered.filter((s) => s.status === 'SUBMITTED' || s.status === 'LOCKED_VIOLATION');
    } else if (statusFilter === 'NOT_STARTED') {
      filtered = filtered.filter((s) => s.status === 'NOT_STARTED');
    } else if (statusFilter === 'IN_PROGRESS') {
      filtered = filtered.filter((s) => s.status === 'IN_PROGRESS');
    }

    // Sort
    filtered.sort((a, b) => {
      if (sortBy === 'score_desc') {
        return (b.total_score ?? -1) - (a.total_score ?? -1);
      } else if (sortBy === 'score_asc') {
        return (a.total_score ?? 999) - (b.total_score ?? 999);
      } else {
        const nameA = a.student_name || '';
        const nameB = b.student_name || '';
        return nameA.localeCompare(nameB, 'vi');
      }
    });

    return filtered;
  };

  const filteredStudents = getFilteredStudents();

  const statusCounts = React.useMemo(() => {
    const list = data?.per_student_scores || [];
    return {
      all: list.length,
      completed: list.filter((s) => s.status === 'SUBMITTED' || s.status === 'LOCKED_VIOLATION').length,
      notStarted: list.filter((s) => s.status === 'NOT_STARTED').length,
      inProgress: list.filter((s) => s.status === 'IN_PROGRESS').length,
    };
  }, [data?.per_student_scores]);

  const handleCopyNotStarted = async () => {
    const notStartedList = (data?.per_student_scores || []).filter((s) => s.status === 'NOT_STARTED');
    if (notStartedList.length === 0) {
      toast.info('Không có học sinh nào chưa làm bài.');
      return;
    }
    const text = notStartedList
      .map((s, idx) => `${idx + 1}. ${s.student_name} (${s.student_class})`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(
        `Danh sách học sinh chưa làm bài "${data?.exam_title || ''}":\n${text}`
      );
      toast.success(`Đã sao chép ${notStartedList.length} học sinh chưa làm bài!`);
    } catch {
      toast.error('Không thể sao chép vào clipboard.');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block h-10 w-10 animate-spin rounded-full border-4 border-solid border-blue-500 border-r-transparent mb-4"></div>
          <p className="text-slate-400 text-sm">Đang tải báo cáo...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center max-w-md">
          <AlertTriangle className="h-12 w-12 text-red-400 mx-auto mb-4" />
          <p className="text-red-300 mb-4">{error}</p>
          <button onClick={() => navigate(-1)} className="px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700">
            Quay lại
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const avgPercentage = data.max_scale > 0 ? (data.average_score / data.max_scale) * 100 : 0;

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Top Bar */}
      <div className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-sm border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/teacher')}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-lg font-bold text-white flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-blue-400" />
                Báo cáo: {data.exam_title}
              </h1>
              <p className="text-xs text-slate-400">Tổng quan kết quả bài kiểm tra</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {data.available_schools && data.available_schools.length > 0 && (
              <div className="flex items-center gap-1.5 bg-slate-800 border border-indigo-500/40 rounded-lg px-2.5 py-1.5">
                <Building2 className="h-3.5 w-3.5 text-indigo-400" />
                <select
                  value={selectedSchool}
                  onChange={(e) => {
                    setSelectedSchool(e.target.value);
                    setSelectedClass('ALL');
                  }}
                  className="bg-transparent text-xs font-semibold text-slate-200 focus:outline-none max-w-[180px]"
                  aria-label="Lọc theo trường"
                >
                  <option value="ALL" className="bg-slate-900">Tất cả trường ({data.available_schools.length})</option>
                  {data.available_schools.map((sc) => (
                    <option key={sc} value={sc} className="bg-slate-900">
                      {sc}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {user?.school &&
              data.available_schools &&
              data.available_schools.length > 1 &&
              data.available_schools.includes(user.school) && (
                <button
                  type="button"
                  onClick={() => setSelectedSchool(selectedSchool === user.school ? 'ALL' : user.school)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                    selectedSchool === user.school
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/20'
                  }`}
                >
                  Trường của tôi
                </button>
              )}
            {data.available_classes && data.available_classes.length > 0 && (
              <div className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5">
                <Filter className="h-3.5 w-3.5 text-slate-400" />
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-200 focus:outline-none"
                  aria-label="Lọc theo lớp"
                >
                  <option value="ALL" className="bg-slate-900">Tất cả lớp</option>
                  {data.available_classes.map((cls) => (
                    <option key={cls} value={cls} className="bg-slate-900">
                      Lớp {cls}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {data.can_control && (
              <button
                type="button"
                onClick={handleToggleReleaseResults}
                disabled={isTogglingRelease}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer ${
                  data.results_released
                    ? 'bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 border-amber-500/30'
                    : 'bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 border-emerald-500/30'
                }`}
                title="Bật hoặc tạm khóa quyền xem điểm số của học sinh"
              >
                {data.results_released ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {isTogglingRelease
                  ? 'Đang cập nhật...'
                  : data.results_released
                  ? 'Khóa điểm tạm thời'
                  : 'Công bố điểm ngay'}
              </button>
            )}
            <button
              onClick={handleRegradeAll}
              disabled={isRegrading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 border border-indigo-500/30 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
              title="Tính toán lại điểm số cho tất cả bài đã nộp theo quy chuẩn mới"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRegrading ? 'animate-spin' : ''}`} />
              {isRegrading ? 'Đang chấm lại...' : 'Chấm lại'}
            </button>
            <button
              onClick={handleRemindStudents}
              disabled={isReminding}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border border-amber-500/30 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Bell className="h-3.5 w-3.5" />
              {isReminding ? 'Đang kiểm tra...' : 'Nhắc HS chưa làm'}
            </button>
            <button
              onClick={handleExportExcel}
              disabled={isExporting}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/30 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
              title="Xuất bảng điểm tổng hợp Excel gồm 3 sheet"
            >
              <Download className="h-3.5 w-3.5" />
              {isExporting ? 'Đang xuất...' : 'Xuất Excel (3 sheet)'}
            </button>
            <button
              onClick={handleExportAbsentExcel}
              disabled={isExportingAbsent}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
              title="Xuất riêng danh sách thí sinh vắng thi"
            >
              <UserX className="h-3.5 w-3.5" />
              {isExportingAbsent ? 'Đang xuất...' : 'DS Vắng'}
            </button>
            <button
              type="button"
              onClick={() => setShowPrintModal(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700 text-xs font-bold transition-colors cursor-pointer"
              title="Xem trước và in Biên bản Tổng hợp kết quả khổ A4 / PDF"
            >
              <Printer className="h-3.5 w-3.5" />
              In Biên bản A4
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Mode Switcher: Tổng quan vs HSG (Xét giải % động) vs TN THPT */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 p-2 rounded-2xl border border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setReportMode('OVERVIEW')}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                reportMode === 'OVERVIEW'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              Báo cáo Tổng quan
            </button>
            <button
              onClick={() => setReportMode('HSG')}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                reportMode === 'HSG'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-indigo-300 hover:bg-indigo-500/10'
              }`}
            >
              <Award className="h-4 w-4 text-amber-400" />
              Báo cáo & Xét giải HSG (% động)
            </button>
            <button
              onClick={() => setReportMode('THPT')}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                reportMode === 'THPT'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-emerald-300 hover:bg-emerald-500/10'
              }`}
            >
              <GraduationCap className="h-4 w-4" />
              Phổ điểm & Thống kê TN THPT
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs px-2">
            {selectedSchool !== 'ALL' && (
              <span className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-indigo-300">
                Trường: <strong>{selectedSchool}</strong>
              </span>
            )}
            {selectedClass !== 'ALL' && (
              <span className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-2 py-1 text-blue-300">
                Lớp: <strong>{selectedClass}</strong>
              </span>
            )}
          </div>
        </div>

        {reportMode === 'HSG' ? (
          <HsgReportPanel
            examId={Number(examId)}
            selectedClass={selectedClass}
            selectedSchool={selectedSchool}
            canControl={data.can_control}
            onSelectStudent={(id, name) => setTrackingStudent({ id, name })}
          />
        ) : reportMode === 'THPT' ? (
          data.thpt_analytics ? (
            <ThptReportPanel
              thptAnalytics={data.thpt_analytics}
              averageScore={data.average_score}
              totalSubmissions={data.total_submissions}
            />
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-12 text-center text-slate-400 text-sm">
              Chưa có đủ dữ liệu nộp bài để hiển thị phổ điểm & thống kê chuyên sâu TN THPT.
            </div>
          )
        ) : (
          <>
        {/* Row 1: KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 text-center">
            <div className="text-xs font-bold uppercase text-slate-400 mb-1">Số Lượt Nộp</div>
            <div className="text-2xl font-black text-white">{data.total_submissions}</div>
          </div>
          <div className="rounded-2xl border border-blue-500/20 bg-blue-500/10 p-4 text-center">
            <div className="text-xs font-bold uppercase text-blue-400 mb-1">Điểm Trung Bình</div>
            <div className="text-2xl font-black text-blue-300">{data.average_score} <span className="text-xs font-normal">/ {data.max_scale}đ</span></div>
          </div>
          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-center">
            <div className="text-xs font-bold uppercase text-emerald-400 mb-1">Điểm Cao Nhất</div>
            <div className="text-2xl font-black text-emerald-300">{data.highest_score}đ</div>
          </div>
          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4 text-center">
            <div className="text-xs font-bold uppercase text-amber-400 mb-1">Điểm Thấp Nhất</div>
            <div className="text-2xl font-black text-amber-300">{data.lowest_score}đ</div>
          </div>
        </div>

        {/* Row 2: Donut + Bar Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Donut Chart - Submission Rate */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-4 flex items-center gap-2">
              <Users className="h-4 w-4 text-blue-400" />
              Tỉ Lệ Nộp Bài
            </h3>
            <SubmissionDonutChart
              submitted={data.submission_rate?.submitted ?? data.total_submissions}
              total={data.submission_rate?.total_assigned ?? data.total_submissions}
            />
          </div>

          {/* Bar Chart - Per Student Scores */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-4 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-400" />
              Tỉ Lệ Hoàn Thành Từng Học Sinh
            </h3>
            <div className="h-72">
              <StudentScoreBarChart
                students={data.per_student_scores || []}
                averagePercentage={Number(avgPercentage.toFixed(1))}
              />
            </div>
          </div>
        </div>

        {/* Row 3: Question Breakdown Stacked Bar */}
        {(() => {
          const breakdownList: QuestionBreakdown[] = data.per_question_breakdown || [];
          const pinnedQuestion = pinnedQuestionId
            ? breakdownList.find((q) => q.question_id === pinnedQuestionId) || null
            : null;
          const hasStudentDetails = Boolean(data.include_student_question_details);

          return (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <Target className="h-4 w-4 text-emerald-400" />
                  Tỉ Lệ Đúng / Sai Từng Câu Hỏi
                </h3>
                {hasStudentDetails && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-[11px] text-indigo-300 font-medium">
                    Chi tiết từng HS ({data.exam_type === 'HSG' ? 'Đề HSG' : '≤ 20 bài nộp'}) • Di chuột hoặc bấm cột để xem
                  </span>
                )}
              </div>
              <div className="h-72">
                <QuestionBreakdownChart
                  questions={breakdownList}
                  selectedQuestionId={pinnedQuestionId}
                  onSelectQuestion={
                    hasStudentDetails
                      ? (q) =>
                          setPinnedQuestionId((prev) =>
                            prev === q.question_id ? null : q.question_id
                          )
                      : undefined
                  }
                />
              </div>
              {pinnedQuestion && hasStudentDetails && (
                <QuestionStudentDetailPanel
                  question={pinnedQuestion}
                  onClose={() => setPinnedQuestionId(null)}
                />
              )}
            </div>
          );
        })()}

        {/* Row 4: Student List Table */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-400" />
              Danh Sách Học Sinh
            </h3>
            <div className="flex items-center gap-2 flex-wrap">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Tìm theo tên, lớp..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 w-48"
                />
              </div>
              {/* Sort */}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="text-xs rounded-lg bg-slate-800 border border-slate-700 text-slate-300 px-2 py-1.5 focus:outline-none focus:border-blue-500"
              >
                <option value="score_desc">Điểm cao → thấp</option>
                <option value="score_asc">Điểm thấp → cao</option>
                <option value="name">Theo tên A-Z</option>
              </select>
              {/* Status Filter Pills */}
              <div className="flex items-center gap-1 bg-slate-950/70 p-1 rounded-lg border border-slate-800">
                <button
                  onClick={() => setStatusFilter('ALL')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    statusFilter === 'ALL'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Tất cả ({statusCounts.all})
                </button>
                <button
                  onClick={() => setStatusFilter('COMPLETED')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    statusFilter === 'COMPLETED'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Đã làm ({statusCounts.completed})
                </button>
                <button
                  onClick={() => setStatusFilter('NOT_STARTED')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    statusFilter === 'NOT_STARTED'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Chưa làm ({statusCounts.notStarted})
                </button>
                {statusCounts.inProgress > 0 && (
                  <button
                    onClick={() => setStatusFilter('IN_PROGRESS')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      statusFilter === 'IN_PROGRESS'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Đang làm ({statusCounts.inProgress})
                  </button>
                )}
              </div>

              {statusCounts.notStarted > 0 && (
                <button
                  onClick={handleCopyNotStarted}
                  title="Sao chép danh sách học sinh chưa làm để gửi nhắc nhở"
                  className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border bg-slate-800 border-slate-700 text-amber-300 hover:bg-slate-700 transition-colors"
                >
                  <Copy className="h-3 w-3" />
                  Copy DS chưa làm
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase text-[11.5px] tracking-wide">
                  <th className="pb-2.5 font-bold">STT</th>
                  <th className="pb-2.5 font-bold">Họ và tên</th>
                  <th className="pb-2.5 font-bold">Trường</th>
                  <th className="pb-2.5 font-bold">Lớp</th>
                  <th className="pb-2.5 font-bold text-center">Lần làm</th>
                  <th className="pb-2.5 font-bold text-center">Điểm số</th>
                  <th className="pb-2.5 font-bold text-center">Hạng / Giải</th>
                  <th className="pb-2.5 font-bold text-center">Trạng thái & Nộp bài</th>
                  <th className="pb-2.5 font-bold text-center">Thời gian làm</th>
                  <th className="pb-2.5 font-bold text-center">Vi phạm</th>
                  <th className="pb-2.5 font-bold text-center">Xếp loại</th>
                  <th className="pb-2.5 font-bold text-right">Xem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                {filteredStudents.map((student, idx) => (
                  <tr key={student.student_id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 font-mono text-slate-500">{idx + 1}</td>
                    <td className="py-2.5 font-semibold text-white">
                      <button
                        type="button"
                        onClick={() => setTrackingStudent({ id: student.student_id, name: student.student_name })}
                        className="text-left hover:text-blue-400 hover:underline transition-colors cursor-pointer"
                        title="Bấm để tra cứu tất cả bài đã làm / chưa làm của học sinh này"
                      >
                        {student.student_name}
                      </button>
                      {student.student_code && (
                        <div className="text-[10px] font-mono text-indigo-300">SBD: {student.student_code}</div>
                      )}
                    </td>
                    <td className="py-2.5 text-[11px] text-slate-300 whitespace-nowrap">
                      {student.student_school || 'THPT Quất Lâm'}
                    </td>
                    <td className="py-2.5 text-slate-400">{student.student_class}</td>
                    <td className="py-2.5 text-center">{student.attempts_count}</td>
                    <td className="py-2.5 text-center font-bold">
                      {student.total_score !== null ? (
                        <div className="space-y-0.5">
                          <span className="text-indigo-300">{student.total_score}</span>
                          {student.section_summary ? (() => {
                            const ss = student.section_summary;
                            const eff = ss.conclusion.effective_branch;
                            const fmtBr = (name: 'CS' | 'ICT', item: typeof ss.part2_cs) => {
                              if (item.status === 'NO_QUESTIONS' || item.total_questions === 0) return null;
                              if (item.status === 'NOT_SELECTED') return `${name}: Không thi`;
                              if (item.status === 'SKIPPED') return `${name}: Bỏ (0đ)`;
                              const used = eff === name ? '✓' : '';
                              return `${name}${used}: ${item.score}đ (${item.full_correct_questions}/${item.total_questions}c)`;
                            };
                            const csTxt = fmtBr('CS', ss.part2_cs);
                            const ictTxt = fmtBr('ICT', ss.part2_ict);
                            return (
                              <div className="text-[10px] font-normal text-slate-400 whitespace-nowrap">
                                P1: <strong className="text-blue-300">{ss.part1.score}</strong>
                                {ss.part2_common.total_questions > 0 && (
                                  <> • Chung: <strong className="text-indigo-300">{ss.part2_common.score}</strong></>
                                )}
                                {csTxt && <> • <span className="text-cyan-300">{csTxt}</span></>}
                                {ictTxt && <> • <span className="text-purple-300">{ictTxt}</span></>}
                              </div>
                            );
                          })() : (
                            student.cs_total_score !== null &&
                            student.cs_total_score !== undefined &&
                            student.ict_total_score !== null &&
                            student.ict_total_score !== undefined && (
                              <div className="text-[10px] font-normal text-slate-400 whitespace-nowrap">
                                CS: <strong className="text-cyan-300">{student.cs_total_score}</strong> • ICT:{' '}
                                <strong className="text-purple-300">{student.ict_total_score}</strong>
                              </div>
                            )
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="py-2.5 text-center whitespace-nowrap">
                      {student.rank_overall ? (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="font-mono text-[11px] font-bold text-indigo-300">
                            #{student.rank_overall}
                          </span>
                          {student.award_code && student.award_code !== 'NONE' && (
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${
                                student.award_code === 'FIRST'
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                  : student.award_code === 'SECOND'
                                  ? 'bg-slate-300/20 text-slate-200 border-slate-400/40'
                                  : student.award_code === 'THIRD'
                                  ? 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                                  : 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                              }`}
                            >
                              {student.award_label}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="py-2.5 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            student.status === 'SUBMITTED'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : student.status === 'LOCKED_VIOLATION'
                              ? 'bg-red-500/20 text-red-400'
                              : student.status === 'IN_PROGRESS'
                              ? 'bg-blue-500/20 text-blue-400'
                              : 'bg-slate-700/50 text-slate-400'
                          }`}
                        >
                          {student.status === 'SUBMITTED'
                            ? 'Đã nộp'
                            : student.status === 'LOCKED_VIOLATION'
                            ? 'Bị khóa'
                            : student.status === 'IN_PROGRESS'
                            ? 'Đang làm'
                            : 'Chưa làm'}
                        </span>
                        {(student.status === 'SUBMITTED' || student.status === 'LOCKED_VIOLATION') && (() => {
                          const subMeta = getSubmissionBadgeMeta(student.submission_type, student.submission_type_display);
                          if (!subMeta || (student.status === 'SUBMITTED' && subMeta.label === 'Đã nộp bài')) return null;
                          return (
                            <span className={`px-1.5 py-0.5 rounded border text-[9px] font-semibold whitespace-nowrap ${subMeta.className}`}>
                              {subMeta.label}
                            </span>
                          );
                        })()}
                      </div>
                    </td>
                    <td className="py-2.5 text-center whitespace-nowrap">
                      {student.duration_spent_display || (student.duration_spent_seconds !== null && student.duration_spent_seconds !== undefined) ? (
                        <div className="flex flex-col items-center">
                          <span className="font-mono text-[11px] font-semibold text-slate-200">
                            {student.duration_spent_display || formatDurationCompact(student.duration_spent_seconds)}
                          </span>
                          {(student.start_time || student.submit_time) && (
                            <span className="text-[9px] text-slate-500 font-mono">
                              {student.start_time ? formatTimeShort(student.start_time) : ''}
                              {student.submit_time ? ` → ${formatTimeShort(student.submit_time)}` : ''}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="py-2.5 text-center">
                      {student.violation_count > 0 ? (
                        <span className="text-red-400 font-bold">{student.violation_count}</span>
                      ) : (
                        <span className="text-slate-600">0</span>
                      )}
                    </td>
                    <td className="py-2.5 text-center">
                      {student.grade_classification_display ? (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            student.grade_classification === 'XUAT_SAC'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : student.grade_classification === 'GIOI'
                              ? 'bg-blue-500/20 text-blue-400'
                              : student.grade_classification === 'KHA'
                              ? 'bg-indigo-500/20 text-indigo-400'
                              : student.grade_classification === 'TRUNG_BINH'
                              ? 'bg-amber-500/20 text-amber-400'
                              : student.grade_classification === 'YEU'
                              ? 'bg-red-500/20 text-red-400'
                              : 'bg-slate-700/50 text-slate-400'
                          }`}
                        >
                          {student.grade_classification_display}
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      {(student.status === 'SUBMITTED' || student.status === 'LOCKED_VIOLATION') && (student.session_id ?? student.student_id) ? (
                        <a
                          href={`/result/${student.session_id ?? student.student_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 text-[10px] font-bold transition-colors"
                        >
                          <Eye className="h-3 w-3" />
                          Chi tiết
                        </a>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filteredStudents.length === 0 && (
            <div className="py-8 text-center text-slate-500 text-sm">Không tìm thấy học sinh nào.</div>
          )}
        </div>

        {/* Row 5: Score Distribution (Enhanced with recharts) */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-4 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-400" />
            Phổ Điểm (Score Distribution)
          </h3>
          <div className="space-y-3">
            {data.score_distribution.map((bracket, i) => {
              const pct = data.total_submissions > 0 ? Math.round((bracket.count / data.total_submissions) * 100) : 0;
              return (
                <div key={i} className="flex items-center gap-3 text-xs">
                  <span className="w-28 font-mono font-semibold text-slate-300">{bracket.range}đ</span>
                  <div className="flex-1 h-6 rounded-lg bg-slate-800 overflow-hidden flex items-center">
                    <div
                      className="h-full bg-gradient-to-r from-blue-600 to-indigo-500 rounded-lg transition-all flex items-center justify-end pr-2"
                      style={{ width: `${Math.max(pct, 2)}%` }}
                    >
                      {pct > 10 && <span className="text-[10px] font-bold text-white">{pct}%</span>}
                    </div>
                  </div>
                  <span className="w-24 text-right font-bold text-slate-200">
                    {bracket.count} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Row 5.5: Cross-School Comparison (if available) */}
        {data.schools_comparison && data.schools_comparison.length > 0 && (
          <div className="rounded-2xl border border-indigo-500/30 bg-slate-900/80 p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-indigo-400" />
              Đối sánh Chất lượng giữa các Trường ({data.schools_comparison.length} đơn vị)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                    <th className="py-2 pr-2">Hạng đoàn</th>
                    <th className="py-2 pr-3">Trường</th>
                    <th className="py-2 text-center">Số bài nộp</th>
                    <th className="py-2 text-center">Điểm TB</th>
                    <th className="py-2 text-center">TB P.I</th>
                    <th className="py-2 text-center">TB P.II</th>
                    <th className="py-2 text-center">Trung vị</th>
                    <th className="py-2 text-center">Cao nhất</th>
                    <th className="py-2 text-center">Tỷ lệ Đạt</th>
                    <th className="py-2 text-center">Nhất / Nhì / Ba / KK</th>
                    <th className="py-2 text-center">Tổng giải</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {data.schools_comparison.map((sc) => (
                    <tr key={sc.school_name} className="hover:bg-slate-800/40">
                      <td className="py-2 pr-2 font-mono text-indigo-300 font-bold">#{sc.team_rank}</td>
                      <td className="py-2 pr-3 font-semibold text-white">{sc.school_name}</td>
                      <td className="py-2 text-center">{sc.total_submissions}</td>
                      <td className="py-2 text-center font-mono font-bold text-blue-300">{sc.average_score.toFixed(2)}</td>
                      <td className="py-2 text-center font-mono text-slate-300">{sc.part1_avg.toFixed(2)}</td>
                      <td className="py-2 text-center font-mono text-slate-300">{sc.part2_avg.toFixed(2)}</td>
                      <td className="py-2 text-center font-mono text-slate-300">{sc.median_score.toFixed(2)}</td>
                      <td className="py-2 text-center font-mono text-emerald-300">{sc.highest_score.toFixed(2)}</td>
                      <td className="py-2 text-center font-mono">{sc.pass_rate}%</td>
                      <td className="py-2 text-center font-mono text-[11px]">
                        <span className="text-amber-300">{sc.first_count}</span> /{' '}
                        <span className="text-slate-200">{sc.second_count}</span> /{' '}
                        <span className="text-orange-300">{sc.third_count}</span> /{' '}
                        <span className="text-sky-300">{sc.honorable_count}</span>
                      </td>
                      <td className="py-2 text-center font-black text-emerald-300">{sc.total_awards}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Row 6: Class Comparison (if available) */}
        {data.classes_comparison && data.classes_comparison.length > 0 && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <button
              onClick={() => setShowClassComparison(!showClassComparison)}
              className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-300 mb-2"
            >
              <span className="flex items-center gap-2">
                <Award className="h-4 w-4 text-purple-400" />
                So Sánh Giữa Các Lớp
              </span>
              {showClassComparison ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showClassComparison && (
              <div className="overflow-x-auto mt-3">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                      <th className="pb-2.5 font-bold">Lớp</th>
                      <th className="pb-2.5 font-bold text-center">Số lượt</th>
                      <th className="pb-2.5 font-bold text-center">TB</th>
                      <th className="pb-2.5 font-bold text-center">Cao nhất</th>
                      <th className="pb-2.5 font-bold text-center">Thấp nhất</th>
                      <th className="pb-2.5 font-bold text-center">Xuất sắc</th>
                      <th className="pb-2.5 font-bold text-center">Giỏi</th>
                      <th className="pb-2.5 font-bold text-center">Khá</th>
                      <th className="pb-2.5 font-bold text-center">Chưa đạt</th>
                      <th className="pb-2.5 font-bold text-center">Tỉ lệ đạt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-slate-300">
                    {data.classes_comparison.map((cls) => (
                      <tr key={cls.class_name} className="hover:bg-slate-800/30">
                        <td className="py-2.5 font-semibold text-white">{cls.class_name}</td>
                        <td className="py-2.5 text-center">{cls.total_submissions}</td>
                        <td className="py-2.5 text-center font-bold text-blue-300">{cls.average_score}</td>
                        <td className="py-2.5 text-center text-emerald-400">{cls.highest_score}</td>
                        <td className="py-2.5 text-center text-amber-400">{cls.lowest_score}</td>
                        <td className="py-2.5 text-center">
                          <span className="bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded text-[10px] font-bold">{cls.excellent_count}</span>
                        </td>
                        <td className="py-2.5 text-center">
                          <span className="bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded text-[10px] font-bold">{cls.good_count}</span>
                        </td>
                        <td className="py-2.5 text-center">
                          <span className="bg-indigo-500/20 text-indigo-400 px-1.5 py-0.5 rounded text-[10px] font-bold">{cls.average_count}</span>
                        </td>
                        <td className="py-2.5 text-center">
                          <span className="bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded text-[10px] font-bold">{cls.below_average_count}</span>
                        </td>
                        <td className="py-2.5 text-center font-bold">
                          <span className={cls.pass_rate >= 80 ? 'text-emerald-400' : cls.pass_rate >= 50 ? 'text-amber-400' : 'text-red-400'}>
                            {cls.pass_rate}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Row 7: Item Analysis Table */}
        {(() => {
          const breakdownMap = new Map<number, QuestionBreakdown>(
            (data.per_question_breakdown || []).map((qb) => [qb.question_id, qb])
          );
          const canExpandDetails = Boolean(data.include_student_question_details);
          const expandableQids = data.questions_analysis
            .filter((q) => breakdownMap.has(q.question_id))
            .map((q) => q.question_id);
          const allExpanded =
            expandableQids.length > 0 &&
            expandableQids.every((id) => expandedAnalysisQids.has(id));

          const toggleQuestionExpand = (qid: number) => {
            setExpandedAnalysisQids((prev) => {
              const next = new Set(prev);
              if (next.has(qid)) {
                next.delete(qid);
              } else {
                next.add(qid);
              }
              return next;
            });
          };

          const handleToggleExpandAll = () => {
            if (allExpanded) {
              setExpandedAnalysisQids(new Set());
            } else {
              setExpandedAnalysisQids(new Set(expandableQids));
            }
          };

          return (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <Target className="h-4 w-4 text-emerald-400" />
                  Phân Tích Chất Lượng Câu Hỏi (Item Analysis)
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-slate-400">
                    Bấm vào từng dòng để xem đầy đủ câu hỏi, ảnh, phương án{canExpandDetails ? ' & chi tiết HS' : ''}
                  </span>
                  {expandableQids.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleExpandAll}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 hover:bg-indigo-500/25 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 transition-colors"
                    >
                      {allExpanded ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          Thu gọn tất cả
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          Mở rộng tất cả
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 uppercase text-[11.5px] tracking-wide">
                      <th className="pb-2.5 font-bold">Câu</th>
                      <th className="pb-2.5 font-bold">Phần / Nhánh</th>
                      <th className="pb-2.5 font-bold">Nội dung tóm tắt</th>
                      <th className="pb-2.5 font-bold text-center">Tỷ lệ đúng</th>
                      <th className="pb-2.5 font-bold text-center">Đánh giá</th>
                      <th className="pb-2.5 font-bold text-center">Độ phân hóa</th>
                      <th className="pb-2.5 font-bold text-right">
                        {canExpandDetails ? 'Chi tiết HS' : 'Xem đề'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-slate-300">
                    {data.questions_analysis.map((q) => {
                      const qb = breakdownMap.get(q.question_id);
                      const isExpanded = expandedAnalysisQids.has(q.question_id);
                      const details = qb?.student_details || [];
                      const wrongP1 =
                        qb?.part_type === 'PART_I'
                          ? details.filter((d) => d.status === 'WRONG')
                          : [];
                      const p2Active =
                        qb?.part_type === 'PART_II'
                          ? details.filter((d) => !d.is_branch_skipped)
                          : [];
                      const p2WithMistake = p2Active.filter((d) => d.status !== 'CORRECT');

                      return (
                        <React.Fragment key={q.question_id}>
                          <tr
                            onClick={qb ? () => toggleQuestionExpand(q.question_id) : undefined}
                            className={`hover:bg-slate-800/40 transition-colors ${
                              qb ? 'cursor-pointer' : ''
                            } ${isExpanded ? 'bg-indigo-950/30' : ''}`}
                          >
                            <td className="py-2.5 font-bold font-mono text-white">#{q.order_index}</td>
                            <td className="py-2.5 whitespace-nowrap">
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                                {q.part_type} {q.branch !== 'COMMON' ? `(${q.branch})` : ''}
                              </span>
                            </td>
                            <td className="py-2.5 text-slate-400 max-w-xs">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="truncate">{q.content_snippet}</span>
                                {qb?.has_image && (
                                  <span
                                    className="inline-flex items-center gap-0.5 shrink-0 rounded bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300"
                                    title="Câu hỏi có hình ảnh"
                                  >
                                    <ImageIcon className="h-2.5 w-2.5" />
                                    Ảnh
                                  </span>
                                )}
                                {qb?.has_code && (
                                  <span
                                    className="inline-flex items-center gap-0.5 shrink-0 rounded bg-violet-500/15 border border-violet-500/30 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300"
                                    title="Câu hỏi có đoạn mã"
                                  >
                                    <Code2 className="h-2.5 w-2.5" />
                                    Code
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 text-center font-bold text-white">{q.facility_index}%</td>
                            <td className="py-2.5 text-center whitespace-nowrap">
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                  q.facility_index >= 70
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : q.facility_index >= 40
                                    ? 'bg-blue-500/20 text-blue-400'
                                    : 'bg-red-500/20 text-red-400'
                                }`}
                              >
                                {q.difficulty_label}
                              </span>
                            </td>
                            <td className="py-2.5 text-center font-mono font-semibold text-indigo-300">
                              +{q.discrimination_index}
                            </td>
                            <td className="py-2.5 text-right whitespace-nowrap">
                              {qb ? (
                                <span className="inline-flex items-center gap-1.5 text-[11px]">
                                  {canExpandDetails ? (
                                    qb.part_type === 'PART_I' ? (
                                      wrongP1.length > 0 ? (
                                        <span
                                          className="text-rose-300 max-w-[200px] truncate"
                                          title={`Làm sai: ${wrongP1.map((s) => `${s.student_name} (${s.chosen_label})`).join(', ')}`}
                                        >
                                          Sai: {wrongP1.slice(0, 2).map((s) => `${s.student_name} (${s.chosen_label})`).join(', ')}
                                          {wrongP1.length > 2 ? ` +${wrongP1.length - 2}` : ''}
                                        </span>
                                      ) : (
                                        <span className="text-emerald-400 font-semibold">100% đúng ✓</span>
                                      )
                                    ) : p2Active.length === 0 ? (
                                      <span className="italic text-slate-500">Chưa có HS làm nhánh</span>
                                    ) : (
                                      <span className={p2WithMistake.length > 0 ? 'text-amber-300' : 'text-emerald-400'}>
                                        {p2WithMistake.length > 0
                                          ? `${p2WithMistake.length}/${p2Active.length} HS sai ý`
                                          : '100% đúng 4/4 ý'}
                                      </span>
                                    )
                                  ) : (
                                    <span className="text-indigo-300 font-medium">
                                      {isExpanded ? 'Thu gọn' : 'Xem đầy đủ'}
                                    </span>
                                  )}
                                  {isExpanded ? (
                                    <ChevronUp className="h-3.5 w-3.5 text-indigo-400" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                                  )}
                                </span>
                              ) : (
                                <span className="text-slate-600">—</span>
                              )}
                            </td>
                          </tr>
                          {qb && isExpanded && (
                            <tr className="bg-slate-950/60">
                              <td colSpan={7} className="p-3 min-w-0">
                                <QuestionStudentDetailPanel
                                  question={qb}
                                  compact
                                  showStudentSection={canExpandDetails}
                                  onClose={() => toggleQuestionExpand(q.question_id)}
                                />
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}
          </>
        )}
      </div>

      {trackingStudent && (
        <StudentExamTrackingModal
          studentId={trackingStudent.id}
          studentNameHint={trackingStudent.name}
          onClose={() => setTrackingStudent(null)}
        />
      )}

      {showPrintModal && data && (
        <ExamOfficialReportPrintModal
          data={data}
          selectedSchool={selectedSchool}
          selectedClass={selectedClass}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </div>
  );
};
