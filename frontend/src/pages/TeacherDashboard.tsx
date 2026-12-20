import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { authApi, examsApi, assessmentApi, classApi, bankApi, sittingsApi, foldersApi } from '../services/api';
import { User, ExamInfo, ExamFolder, ExamSessionDetail, SystemStats, QuestionFeedback, ClassRoom, QuestionCategory, BankQuestion, ExamSitting, LiveActiveSessionsData, TeacherDashboardCounts } from '../types';
const ConfirmModal = React.lazy(() => import('../components/common/ConfirmModal').then(m => ({ default: m.ConfirmModal })));
const DocxImportModal = React.lazy(() => import('../components/exam/DocxImportModal').then(m => ({ default: m.DocxImportModal })));
const AssignExamModal = React.lazy(() => import('../components/exam/AssignExamModal').then(m => ({ default: m.AssignExamModal })));
const ShareExamModal = React.lazy(() => import('../components/exam/ShareExamModal').then(m => ({ default: m.ShareExamModal })));
const CreateSittingModal = React.lazy(() => import('../components/exam/CreateSittingModal').then(m => ({ default: m.CreateSittingModal })));
const SittingResultsModal = React.lazy(() => import('../components/exam/SittingResultsModal').then(m => ({ default: m.SittingResultsModal })));
const AISettingsModal = React.lazy(() => import('../components/common/AISettingsModal').then(m => ({ default: m.AISettingsModal })));
const LiveProctorModal = React.lazy(() => import('../components/exam/LiveProctorModal').then(m => ({ default: m.LiveProctorModal })));

const BulkUserImportModal = React.lazy(() => import('../components/admin/BulkUserImportModal').then(m => ({ default: m.BulkUserImportModal })));
const ResetPasswordModal = React.lazy(() => import('../components/admin/ResetPasswordModal').then(m => ({ default: m.ResetPasswordModal })));
const EditUserModal = React.lazy(() => import('../components/admin/EditUserModal').then(m => ({ default: m.EditUserModal })));
const CreateClassModal = React.lazy(() => import('../components/classroom/CreateClassModal').then(m => ({ default: m.CreateClassModal })));
const ClassManagementModal = React.lazy(() => import('../components/classroom/ClassManagementModal').then(m => ({ default: m.ClassManagementModal })));
const CreateCategoryModal = React.lazy(() => import('../components/bank/CreateCategoryModal').then(m => ({ default: m.CreateCategoryModal })));
const CreateBankQuestionModal = React.lazy(() => import('../components/bank/CreateBankQuestionModal').then(m => ({ default: m.CreateBankQuestionModal })));
const CreateFolderModal = React.lazy(() => import('../components/exam/CreateFolderModal').then(m => ({ default: m.CreateFolderModal })));
const MoveExamModal = React.lazy(() => import('../components/exam/MoveExamModal').then(m => ({ default: m.MoveExamModal })));
const TwoFactorModal = React.lazy(() => import('../components/common/TwoFactorModal').then(m => ({ default: m.TwoFactorModal })));
const StudentExamTrackingModal = React.lazy(() => import('../components/exam/StudentExamTrackingModal').then(m => ({ default: m.StudentExamTrackingModal })));

import { SystemStatsTab } from '../components/admin/SystemStatsTab';
import { SittingsTab } from '../components/exam/SittingsTab';
import { BankTab } from '../components/bank/BankTab';
import { LiveActiveStudentsPanel } from '../components/exam/LiveActiveStudentsPanel';
import { AppShell, AppShellSidebarGroup } from '../components/common/AppShell';
import { PaginationBar } from '../components/common/PaginationBar';
import { formatDurationCompact, getSubmissionBadgeMeta } from '../utils/examTimeUtils';
import {
  Home,
  GraduationCap,
  Users,
  FileText,
  Shield,
  ShieldCheck,
  Code2,
  CheckCircle,
  XCircle,
  AlertTriangle,
  AlertCircle,
  X,
  LogOut,
  UserCheck,
  BarChart,
  Eye,
  Flag,
  MessageSquare,
  Upload,
  Plus,
  Edit3,
  Send,
  Trash2,
  RotateCw,
  Bot,
  Sparkles,
  Search,
  KeyRound,
  UserPlus,
  Radio,
  BarChart3,
  Activity,
  Layers,
  Settings2,
  Share2,
  Trophy,
  Award,
  Globe,
  Lock,
  ChevronRight,
  ChevronDown,
  Folder,
  FolderPlus,
  FolderOpen,
  FolderSymlink,
  BookOpen,
  Download,
  Crown,
  Clock,
  Info,
} from 'lucide-react';

export const TeacherDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout, isAdmin } = useAuth();

  const [confirmConfig, setConfirmConfig] = useState<{isOpen: boolean, title: string, message: string, onConfirm: () => void, isDestructive?: boolean}>({isOpen: false, title: '', message: '', onConfirm: () => {}});

  const [pendingTeachers, setPendingTeachers] = useState<User[]>([]);
  const [exams, setExams] = useState<ExamInfo[]>([]);
  const [sessions, setSessions] = useState<ExamSessionDetail[]>([]);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [systemStats, setSystemStats] = useState<SystemStats | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [actionMsg, setActionMsg] = useState<string>('');

  // Modals state
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [assigningExam, setAssigningExam] = useState<ExamInfo | null>(null);
  const [sharingExam, setSharingExam] = useState<ExamInfo | null>(null);
  const [showAISettingsModal, setShowAISettingsModal] = useState<boolean>(false);
  const [showTwoFactorModal, setShowTwoFactorModal] = useState<boolean>(false);
  const [liveProctorExamId, setLiveProctorExamId] = useState<number | null>(null);

  const [showBulkImportModal, setShowBulkImportModal] = useState<boolean>(false);
  const [resetPasswordTargetUser, setResetPasswordTargetUser] = useState<User | null>(null);
  const [editUserTarget, setEditUserTarget] = useState<User | null>(null);
  const [trackingStudent, setTrackingStudent] = useState<{ id: number; name: string } | null>(null);
  const [liveActiveData, setLiveActiveData] = useState<LiveActiveSessionsData | null>(null);
  const [isLiveActiveLoading, setIsLiveActiveLoading] = useState<boolean>(true);
  const [isLiveActiveRefreshing, setIsLiveActiveRefreshing] = useState<boolean>(false);
  const [liveActiveError, setLiveActiveError] = useState<string>('');
  const [dashboardCounts, setDashboardCounts] = useState<TeacherDashboardCounts | null>(null);
  const loadedTabsRef = React.useRef<Set<string>>(new Set());

  // Question Feedbacks / Disputes state
  const [feedbacks, setFeedbacks] = useState<QuestionFeedback[]>([]);
  const [reviewingFeedback, setReviewingFeedback] = useState<QuestionFeedback | null>(null);
  const [rejectingFeedback, setRejectingFeedback] = useState<QuestionFeedback | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [isRejectingFeedback, setIsRejectingFeedback] = useState<boolean>(false);
  const [feedbackFilter, setFeedbackFilter] = useState<'ALL' | 'PENDING' | 'ACCEPTED' | 'REJECTED'>('ALL');

  // Classroom management states
  const [classRooms, setClassRooms] = useState<ClassRoom[]>([]);
  const [showCreateClassModal, setShowCreateClassModal] = useState<boolean>(false);
  const [classToEdit, setClassToEdit] = useState<ClassRoom | null>(null);
  const [managingClass, setManagingClass] = useState<ClassRoom | null>(null);
  const [classSearch, setClassSearch] = useState<string>('');
  const [classGradeFilter, setClassGradeFilter] = useState<string>('ALL');

  // Active Tab for Admin / Teacher
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab')?.toUpperCase() || 'EXAMS') as 
    'EXAMS' | 'SITTINGS' | 'SESSIONS' | 'FEEDBACKS' | 'CLASSES' | 'BANK' | 'USERS' | 'TEACHERS' | 'STATS';
  
  const setActiveTab = (tab: typeof activeTab) => {
    setSearchParams({ tab: tab.toLowerCase() });
  };

  // Exam classification & ownership filter states
  const [examTypeFilter, setExamTypeFilter] = useState<'ALL' | 'HSG' | 'TN_THPT'>('ALL');
  const [ownershipFilter, setOwnershipFilter] = useState<'ALL' | 'MY_EXAMS' | 'SHARED_WITH_ME'>('ALL');
  const [examSearch, setExamSearch] = useState<string>('');

  // User filter state
  const [userSearch, setUserSearch] = useState<string>('');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('ALL');

  // Session filters and pagination
  const [sessionSearch, setSessionSearch] = useState<string>('');
  const [sessionClassFilter, setSessionClassFilter] = useState<string>('ALL');
  const [sessionExamFilter, setSessionExamFilter] = useState<string>('ALL');
  const [sessionStatusFilter, setSessionStatusFilter] = useState<string>('ALL');
  const [sessionSortBy, setSessionSortBy] = useState<string>('newest');
  const [sessionPage, setSessionPage] = useState<number>(1);
  const SESSIONS_PER_PAGE = 20;

  const [bankCategories, setBankCategories] = useState<QuestionCategory[]>([]);
  const [bankQuestions, setBankQuestions] = useState<BankQuestion[]>([]);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [categoryToEdit, setCategoryToEdit] = useState<QuestionCategory | null>(null);
  const [showBankQuestionModal, setShowBankQuestionModal] = useState(false);
  const [bankQuestionToEdit, setBankQuestionToEdit] = useState<BankQuestion | null>(null);
  
  // SITTINGS
  const [sittings, setSittings] = useState<ExamSitting[]>([]);
  const [isCreateSittingModalOpen, setIsCreateSittingModalOpen] = useState(false);
  const [sittingToEdit, setSittingToEdit] = useState<ExamSitting | null>(null);
  const [selectedSittingForResults, setSelectedSittingForResults] = useState<ExamSitting | null>(null);

  // EXAM FOLDERS STATE
  const [folders, setFolders] = useState<ExamFolder[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<number | 'ALL' | 'UNCATEGORIZED'>('ALL');
  const [expandedFolders, setExpandedFolders] = useState<Record<number, boolean>>({});
  const [showCreateFolderModal, setShowCreateFolderModal] = useState<boolean>(false);
  const [folderToEdit, setFolderToEdit] = useState<ExamFolder | null>(null);
  const [parentFolderIdForCreate, setParentFolderIdForCreate] = useState<number | null>(null);
  const [movingExam, setMovingExam] = useState<ExamInfo | null>(null);
  const [folderScopeTab, setFolderScopeTab] = useState<'ALL' | 'SHARED' | 'MY_FOLDERS'>('ALL');
  const [folderSearch, setFolderSearch] = useState<string>('');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);

  // Exam Bank: Sorting & Pagination
  const [examSortBy, setExamSortBy] = useState<string>('newest');
  const [examPage, setExamPage] = useState<number>(1);
  const EXAMS_PER_PAGE = 12;

  // Question Bank: Search, Filter, Sort & Pagination
  const [bankSearch, setBankSearch] = useState<string>('');
  const [selectedBankCategoryId, setSelectedBankCategoryId] = useState<number | 'ALL'>('ALL');
  const [bankPartFilter, setBankPartFilter] = useState<'ALL' | 'PART_I' | 'PART_II'>('ALL');
  const [bankBranchFilter, setBankBranchFilter] = useState<string>('ALL');
  const [bankDifficultyFilter, setBankDifficultyFilter] = useState<string>('ALL');
  const [bankSortBy, setBankSortBy] = useState<string>('newest');
  const [bankPage, setBankPage] = useState<number>(1);
  const BANK_PER_PAGE = 15;

  const fetchCounts = useCallback(async () => {
    try {
      const counts = await assessmentApi.getDashboardCounts();
      setDashboardCounts(counts);
    } catch (err) {
      console.error('Failed to fetch dashboard counts:', err);
    }
  }, []);

  const loadTabData = useCallback(async (tab: typeof activeTab, force = false) => {
    const loaded = loadedTabsRef.current;
    if (!force && loaded.has(tab)) return;

    try {
      if (tab === 'EXAMS') {
        const [exRes, folRes] = await Promise.allSettled([
          examsApi.getExams(),
          foldersApi.getFolders(),
        ]);
        if (exRes.status === 'fulfilled') setExams(exRes.value);
        if (folRes.status === 'fulfilled') setFolders(folRes.value);
        loaded.add('EXAMS');
      } else if (tab === 'SITTINGS') {
        const tasks: Promise<any>[] = [sittingsApi.list()];
        const needExams = force || !loaded.has('EXAMS');
        const needClasses = force || !loaded.has('CLASSES');
        if (needExams) tasks.push(examsApi.getExams());
        if (needClasses) tasks.push(classApi.getClasses());
        const res = await Promise.allSettled(tasks);
        if (res[0].status === 'fulfilled') setSittings(res[0].value);
        let idx = 1;
        if (needExams) {
          const examItem = res[idx];
          if (examItem?.status === 'fulfilled') setExams(examItem.value);
          loaded.add('EXAMS');
          idx += 1;
        }
        if (needClasses) {
          const classItem = res[idx];
          if (classItem?.status === 'fulfilled') setClassRooms(classItem.value);
          loaded.add('CLASSES');
        }
        loaded.add('SITTINGS');
      } else if (tab === 'SESSIONS') {
        const data = await assessmentApi.getSessions();
        setSessions(data);
        loaded.add('SESSIONS');
      } else if (tab === 'CLASSES') {
        const data = await classApi.getClasses();
        setClassRooms(data);
        loaded.add('CLASSES');
      } else if (tab === 'BANK') {
        const [catRes, qRes] = await Promise.allSettled([
          bankApi.getCategories(),
          bankApi.getQuestions(),
        ]);
        if (catRes.status === 'fulfilled') setBankCategories(catRes.value);
        if (qRes.status === 'fulfilled') setBankQuestions(qRes.value);
        loaded.add('BANK');
      } else if (tab === 'FEEDBACKS') {
        const data = await examsApi.getQuestionFeedbacks();
        setFeedbacks(data);
        loaded.add('FEEDBACKS');
      } else if (tab === 'USERS' && isAdmin) {
        const data = await authApi.getUsers();
        setUsersList(data);
        loaded.add('USERS');
      } else if (tab === 'TEACHERS' && isAdmin) {
        const data = await authApi.getPendingTeachers();
        setPendingTeachers(data);
        loaded.add('TEACHERS');
      } else if (tab === 'STATS' && isAdmin) {
        const data = await authApi.getSystemStats();
        setSystemStats(data);
        loaded.add('STATS');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [isAdmin]);

  const fetchData = useCallback(async () => {
    loadedTabsRef.current.clear();
    await Promise.allSettled([
      fetchCounts(),
      loadTabData(activeTab, true),
    ]);
  }, [activeTab, fetchCounts, loadTabData]);

  const emptyLiveStreakRef = React.useRef<number>(0);
  const livePollTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const livePollRunnerRef = React.useRef<(() => void) | null>(null);

  const scheduleNextLivePoll = useCallback((fn: () => void) => {
    if (livePollTimerRef.current) {
      clearTimeout(livePollTimerRef.current);
      livePollTimerRef.current = null;
    }
    const streak = emptyLiveStreakRef.current;
    // Stop auto-polling after 10 consecutive empty checks so Neon can auto-suspend
    if (streak >= 10) return;
    const delayMs = streak === 0 ? 20000 : streak < 3 ? 60000 : 120000;
    livePollTimerRef.current = setTimeout(fn, delayMs);
  }, []);

  const fetchLiveActiveSessions = useCallback(async (manual = false) => {
    if (manual) {
      emptyLiveStreakRef.current = 0;
      setIsLiveActiveRefreshing(true);
    }
    try {
      const res = await assessmentApi.getLiveActiveSessions();
      setLiveActiveData(res);
      setLiveActiveError('');
      if ((res?.total_active_sessions ?? 0) > 0) {
        emptyLiveStreakRef.current = 0;
      } else {
        emptyLiveStreakRef.current += 1;
      }
    } catch (err: any) {
      console.error('Failed to fetch live active sessions:', err);
      setLiveActiveError(err.response?.data?.detail || 'Không thể tải danh sách học sinh đang làm bài.');
    } finally {
      setIsLiveActiveLoading(false);
      if (manual) setIsLiveActiveRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts, isAdmin]);

  useEffect(() => {
    loadTabData(activeTab, false);
  }, [activeTab, loadTabData]);

  useEffect(() => {
    let cancelled = false;
    const runAndSchedule = async () => {
      if (cancelled) return;
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        await fetchLiveActiveSessions(false);
      }
      if (!cancelled) {
        scheduleNextLivePoll(runAndSchedule);
      }
    };

    livePollRunnerRef.current = runAndSchedule;
    runAndSchedule();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        emptyLiveStreakRef.current = 0;
        livePollRunnerRef.current = runAndSchedule;
    runAndSchedule();
      } else if (livePollTimerRef.current) {
        clearTimeout(livePollTimerRef.current);
        livePollTimerRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      if (livePollTimerRef.current) {
        clearTimeout(livePollTimerRef.current);
        livePollTimerRef.current = null;
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchLiveActiveSessions, scheduleNextLivePoll]);

  // Reset exam page when filters change
  useEffect(() => { setExamPage(1); }, [examTypeFilter, ownershipFilter, examSearch, selectedFolderId, examSortBy]);

  // Reset bank page when filters change
  useEffect(() => { setBankPage(1); }, [bankSearch, selectedBankCategoryId, bankPartFilter, bankBranchFilter, bankDifficultyFilter, bankSortBy]);

  // Reset session page when filters change
  useEffect(() => { setSessionPage(1); }, [sessionSearch, sessionClassFilter, sessionExamFilter, sessionStatusFilter, sessionSortBy]);

  const handleToggleUserStatus = async (targetUser: User, newStatus: 'ACTIVE' | 'REJECTED' | 'PENDING') => {
    try {
      await authApi.toggleUserStatus(targetUser.id, newStatus);
      toast.success(`Đã cập nhật trạng thái tài khoản ${targetUser.username} thành công.`);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Thao tác thất bại.');
    }
  };

  const handleApproveTeacher = async (teacherId: number, status: 'ACTIVE' | 'REJECTED') => {
    try {
      await authApi.approveTeacher(teacherId, status);
      toast.success(`Đã cập nhật trạng thái giáo viên thành ${status === 'ACTIVE' ? 'Hoạt động' : 'Từ chối'}.`);
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Thao tác thất bại.');
    }
  };

  const handleDeleteExam = async (examId: number, examTitle: string) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Xác nhận xóa',
      message: `Thầy có chắc chắn muốn xóa đề thi "${examTitle}" không?\nToàn bộ câu hỏi trong đề này sẽ bị xóa khỏi hệ thống.`,
      isDestructive: true,
      onConfirm: async () => {
        try {
          await examsApi.deleteExam(examId);
          toast.success(`Đã xóa đề thi "${examTitle}" thành công.`);
          fetchData();
        } catch (err: any) {
          toast.error(err.response?.data?.detail || 'Xóa đề thi thất bại.');
        }
      }
    });
  };

  const handleExportDocx = async (examId: number, examTitle: string) => {
    try {
      toast.loading('Đang xuất file Word...', { id: 'export-docx' });
      const blob = await examsApi.exportDocx(examId);
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${examTitle}.docx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Xuất file thành công!', { id: 'export-docx' });
    } catch (err) {
      toast.error('Có lỗi xảy ra khi xuất file.', { id: 'export-docx' });
    }
  };

  const handleCreateFolder = (parentId?: number | null) => {
    setFolderToEdit(null);
    setParentFolderIdForCreate(parentId !== undefined ? parentId : null);
    setShowCreateFolderModal(true);
  };

  const handleEditFolder = (folder: ExamFolder, e: React.MouseEvent) => {
    e.stopPropagation();
    setFolderToEdit(folder);
    setShowCreateFolderModal(true);
  };

  const handleDeleteFolder = async (folder: ExamFolder, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmConfig({
      isOpen: true,
      title: 'Xác nhận xóa',
      message: `Thầy/Cô có chắc chắn muốn xóa thư mục "${folder.name}" không?\n\n(Tất cả bài kiểm tra bên trong sẽ được chuyển an toàn ra thư mục cha hoặc mục Chưa phân loại, không bị mất đề thi).`,
      isDestructive: true,
      onConfirm: async () => {
        try {
          await foldersApi.deleteFolder(folder.id);
          toast.success(`Đã xóa thư mục "${folder.name}" thành công.`);
          if (selectedFolderId === folder.id) {
            setSelectedFolderId('ALL');
          }
          fetchData();
        } catch (err: any) {
          toast.error(err.response?.data?.detail || 'Xóa thư mục thất bại.');
        }
      }
    });
  };

  const toggleExpandFolder = (folderId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedFolders(prev => ({ ...prev, [folderId]: !prev[folderId] }));
  };

  const handleDeleteClass = async (classId: number, className: string) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Xác nhận xóa',
      message: `Thầy/Cô có chắc chắn muốn xóa lớp học "${className}" không?\nThao tác này sẽ giải tán lớp học khỏi hệ thống.`,
      isDestructive: true,
      onConfirm: async () => {
        try {
          await classApi.deleteClass(classId);
          toast.success(`Đã xóa lớp học "${className}" thành công.`);
          fetchData();
        } catch (err: any) {
          toast.error(err.response?.data?.detail || 'Xóa lớp học thất bại.');
        }
      }
    });
  };

  const handleDeleteSitting = async (sittingId: number, sittingName: string) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Xác nhận xóa',
      message: `Thầy/Cô có chắc chắn muốn xóa Ca thi "${sittingName}" không?\n\nLưu ý: Các đề thi liên kết vẫn được giữ nguyên an toàn trong Ngân hàng đề, chỉ xóa thiết lập phòng thi và phân bổ của ca này.`,
      isDestructive: true,
      onConfirm: async () => {
        try {
          await sittingsApi.delete(sittingId);
          toast.success(`Đã xóa ca thi "${sittingName}" thành công.`);
          fetchData();
        } catch (err: any) {
          toast.error(err.response?.data?.detail || 'Xóa ca thi thất bại.');
        }
      }
    });
  };

  const handleRegradeExam = async (examId: number, examTitle: string) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Xác nhận chấm lại',
      message: `Thầy có muốn chấm lại toàn bộ các bài thi của học sinh cho đề "${examTitle}" không?\n\nHệ thống sẽ đối chiếu lại câu trả lời của từng học sinh với đáp án mới nhất và tự động cập nhật lại toàn bộ điểm số, xếp hạng và báo cáo năng lực.`,
      onConfirm: async () => {
        try {
          const res = await assessmentApi.regradeExam(examId);
          toast.success(res.message || 'Đã chấm lại toàn bộ bài làm của học sinh thành công.');
          fetchData();
        } catch (err: any) {
          toast.error(err.response?.data?.detail || 'Chấm lại bài thi thất bại.');
        }
      }
    });
  };

  const pendingFeedbackCount = loadedTabsRef.current.has('FEEDBACKS')
    ? feedbacks.filter((f) => f.status === 'PENDING').length
    : (dashboardCounts?.pending_feedbacks ?? 0);

  const sidebarGroups: AppShellSidebarGroup[] = [
    {
      title: 'Tổ chức Thi',
      items: [
        {
          id: 'EXAMS',
          label: 'Ngân hàng Đề thi',
          icon: <FileText className="h-4 w-4" />,
          badge: loadedTabsRef.current.has('EXAMS') ? exams.length : (dashboardCounts?.exams ?? 0),
          active: activeTab === 'EXAMS',
          onClick: () => setActiveTab('EXAMS'),
        },
        {
          id: 'SITTINGS',
          label: 'Ca thi & Phòng thi',
          icon: <Users className="h-4 w-4" />,
          badge: loadedTabsRef.current.has('SITTINGS') ? sittings.length : (dashboardCounts?.sittings ?? 0),
          active: activeTab === 'SITTINGS',
          onClick: () => setActiveTab('SITTINGS'),
        },
        {
          id: 'SESSIONS',
          label: 'Lịch sử Bài làm',
          icon: <Activity className="h-4 w-4" />,
          badge: loadedTabsRef.current.has('SESSIONS') ? sessions.length : (dashboardCounts?.sessions ?? 0),
          active: activeTab === 'SESSIONS',
          onClick: () => setActiveTab('SESSIONS'),
        },
      ],
    },
    {
      title: 'Nội dung & Ngân hàng',
      items: [
        {
          id: 'QUESTION_BANK',
          label: 'Thư viện Câu hỏi',
          icon: <Layers className="h-4 w-4" />,
          badge: loadedTabsRef.current.has('BANK') ? bankQuestions.length : (dashboardCounts?.bank_questions ?? 0),
          onClick: () => navigate('/teacher/question-bank'),
        },
        {
          id: 'AUTO_GENERATE',
          label: 'Tạo đề Tự động',
          icon: <Settings2 className="h-4 w-4" />,
          onClick: () => navigate('/teacher/auto-generate'),
        },
        {
          id: 'PLAYGROUND',
          label: 'Phòng Thực hành Code',
          icon: <Code2 className="h-4 w-4" />,
          onClick: () => navigate('/playground'),
        },
      ],
    },
    {
      title: 'Lớp & Phản ánh',
      items: [
        {
          id: 'CLASSES',
          label: 'Quản lý Lớp học',
          icon: <GraduationCap className="h-4 w-4" />,
          badge: loadedTabsRef.current.has('CLASSES') ? classRooms.length : (dashboardCounts?.classrooms ?? 0),
          active: activeTab === 'CLASSES',
          onClick: () => setActiveTab('CLASSES'),
        },
        {
          id: 'FEEDBACKS',
          label: 'Phản ánh Câu hỏi',
          icon: <Flag className="h-4 w-4" />,
          badge: pendingFeedbackCount > 0
            ? pendingFeedbackCount
            : (loadedTabsRef.current.has('FEEDBACKS') ? feedbacks.length : (dashboardCounts?.feedbacks ?? 0)),
          active: activeTab === 'FEEDBACKS',
          onClick: () => setActiveTab('FEEDBACKS'),
        },
      ],
    },
    ...(isAdmin
      ? [
          {
            title: 'Hệ thống Admin',
            items: [
              {
                id: 'USERS',
                label: 'Quản lý Người dùng',
                icon: <Users className="h-4 w-4" />,
                badge: loadedTabsRef.current.has('USERS') ? usersList.length : (dashboardCounts?.users ?? 0),
                active: activeTab === 'USERS',
                onClick: () => setActiveTab('USERS'),
              },
              {
                id: 'TEACHERS',
                label: 'Duyệt Giáo viên',
                icon: <UserCheck className="h-4 w-4" />,
                badge: loadedTabsRef.current.has('TEACHERS') ? pendingTeachers.length : (dashboardCounts?.teachers ?? 0),
                active: activeTab === 'TEACHERS',
                onClick: () => setActiveTab('TEACHERS'),
              },
              {
                id: 'STATS',
                label: 'Thống kê Toàn trường',
                icon: <BarChart3 className="h-4 w-4" />,
                active: activeTab === 'STATS',
                onClick: () => setActiveTab('STATS'),
              },
            ],
          },
        ]
      : []),
  ];

  const handleConfirmRejectFeedback = async () => {
    if (!rejectingFeedback) return;
    setIsRejectingFeedback(true);
    try {
      await examsApi.reviewQuestionFeedback(rejectingFeedback.id, {
        status: 'REJECTED',
        teacher_reply: rejectReason.trim(),
      });
      toast.success(`Đã từ chối phản ánh của ${rejectingFeedback.student_name}.`);
      setRejectingFeedback(null);
      setRejectReason('');
      fetchData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Không thể cập nhật phản ánh.');
    } finally {
      setIsRejectingFeedback(false);
    }
  };

  return (
    <AppShell
      title="Không gian Quản lý & Giảng dạy"
      subtitle={`${isAdmin ? 'Super Admin' : 'Giáo viên Bộ môn'} • ${user?.full_name || user?.username || ''}`}
      icon={<Shield className="h-5 w-5" />}
      backTo="/"
      backLabel="Trang chủ"
      maxWidthClass="max-w-[1600px]"
      sidebarGroups={sidebarGroups}
      sidebarFooter={
        <div className="space-y-2 text-xs">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-1">
            <div className="font-bold text-slate-200 truncate">{user?.full_name || user?.username}</div>
            <div className="text-[11px] font-semibold text-blue-400 uppercase">{user?.role}</div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setShowAISettingsModal(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-2 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500/20 transition-colors cursor-pointer"
              title="Cài đặt API Key và AI"
            >
              <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cài đặt AI</span>
            </button>
            <button
              type="button"
              onClick={() => setShowTwoFactorModal(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer"
              title="Bảo mật 2FA"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>2FA</span>
            </button>
          </div>
          <Link
            to="/change-password"
            className="flex items-center justify-center gap-1.5 w-full rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Đổi mật khẩu</span>
          </Link>
        </div>
      }
      headerActions={
        <>
          {(liveActiveData?.total_active_students ?? 0) > 0 && (
            <span
              className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300"
              title={`${liveActiveData?.total_active_students} học sinh đang làm bài ở ${liveActiveData?.active_exams_count} đề thi`}
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{liveActiveData?.total_active_students} đang thi</span>
            </span>
          )}
          <Link
            to="/teacher/create-exam"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-3 py-2 text-xs font-bold text-white shadow-sm transition-colors"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tạo Đề Mới</span>
          </Link>
          <button
            type="button"
            onClick={() => setShowAISettingsModal(true)}
            className="p-2 rounded-xl border border-slate-800 bg-slate-950/70 text-slate-300 hover:text-indigo-400 hover:border-indigo-500/40 transition-colors cursor-pointer"
            title="Cài đặt API Key và AI"
            aria-label="Cài đặt AI"
          >
            <Bot className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setShowTwoFactorModal(true)}
            className="p-2 rounded-xl border border-slate-800 bg-slate-950/70 text-slate-300 hover:text-emerald-400 hover:border-emerald-500/40 transition-colors relative cursor-pointer"
            title="Bảo mật 2FA"
            aria-label="Bảo mật 2FA"
          >
            {user?.is_two_factor_enabled ? (
              <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Shield className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </>
      }
    >
        {actionMsg && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs font-semibold text-emerald-300 shadow-md">
            {actionMsg}
          </div>
        )}

        <LiveActiveStudentsPanel
          data={liveActiveData}
          isLoading={isLiveActiveLoading}
          isRefreshing={isLiveActiveRefreshing}
          error={liveActiveError}
          onRefresh={() => {
            emptyLiveStreakRef.current = 0;
            fetchLiveActiveSessions(true).then(() => {
              if (livePollRunnerRef.current) scheduleNextLivePoll(livePollRunnerRef.current);
            });
          }}
          onOpenLiveProctor={(examId) => setLiveProctorExamId(examId)}
          onInspectStudent={(student) => setTrackingStudent(student)}
        />

        {/* TAB 1: EXAMS MANAGEMENT */}
        {activeTab === 'EXAMS' && (() => {
          // Folder helpers
          const getDescendantFolderIds = (folderId: number): number[] => {
            const ids = [folderId];
            const queue = [folderId];
            while (queue.length > 0) {
              const current = queue.shift()!;
              const children = folders.filter((f) => f.parent === current);
              for (const child of children) {
                ids.push(child.id);
                queue.push(child.id);
              }
            }
            return ids;
          };

          const getFolderExamCount = (folderId: number): number => {
            const descendantIds = getDescendantFolderIds(folderId);
            return exams.filter((e) => e.folder && descendantIds.includes(e.folder)).length;
          };

          const uncategorizedCount = exams.filter((e) => !e.folder).length;
          const sharedFoldersList = folders.filter((f) => f.is_shared);
          const myFoldersList = folders.filter((f) => !f.is_shared);

          let filteredFolderList = folders;
          if (folderScopeTab === 'SHARED') {
            filteredFolderList = sharedFoldersList;
          } else if (folderScopeTab === 'MY_FOLDERS') {
            filteredFolderList = myFoldersList;
          }

          if (folderSearch.trim()) {
            const q = folderSearch.toLowerCase();
            filteredFolderList = filteredFolderList.filter(
              (f) => f.name.toLowerCase().includes(q) || (f.full_path && f.full_path.toLowerCase().includes(q))
            );
          }

          const rootFolders = filteredFolderList.filter((f) => !f.parent);

          const getFolderColorClass = (color?: string) => {
            switch (color) {
              case 'emerald': return 'text-emerald-400';
              case 'purple': return 'text-purple-400';
              case 'amber': return 'text-amber-400';
              case 'cyan': return 'text-cyan-400';
              case 'rose': return 'text-rose-400';
              default: return 'text-blue-400';
            }
          };

          const renderFolderIcon = (iconName?: string, colorClass = 'text-blue-400') => {
            switch (iconName) {
              case 'book': return <BookOpen className={`h-4 w-4 shrink-0 ${colorClass}`} />;
              case 'trophy': return <Trophy className={`h-4 w-4 shrink-0 ${colorClass}`} />;
              case 'graduation-cap': return <GraduationCap className={`h-4 w-4 shrink-0 ${colorClass}`} />;
              case 'code': return <Code2 className={`h-4 w-4 shrink-0 ${colorClass}`} />;
              default: return <Folder className={`h-4 w-4 shrink-0 ${colorClass}`} />;
            }
          };

          // Render tree item recursively
          const renderFolderTreeItem = (f: ExamFolder, depth = 0) => {
            const children = filteredFolderList.filter((c) => c.parent === f.id);
            const hasChildren = children.length > 0;
            const isExpanded = expandedFolders[f.id] ?? true;
            const isSelected = selectedFolderId === f.id;
            const examCount = getFolderExamCount(f.id);
            const colorClass = getFolderColorClass(f.color);
            const canManage = f.is_owner || isAdmin;

            return (
              <div key={f.id} className="space-y-0.5">
                <div
                  onClick={() => setSelectedFolderId(f.id)}
                  className={`group flex items-center justify-between px-2 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`}
                  style={{ paddingLeft: `${Math.max(8, depth * 14 + 8)}px` }}
                >
                  <div className="flex items-center gap-1.5 truncate mr-1">
                    {hasChildren ? (
                      <button
                        type="button"
                        onClick={(e) => toggleExpandFolder(f.id, e)}
                        className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200"
                      >
                        {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                      </button>
                    ) : (
                      <span className="w-3.5" />
                    )}

                    {renderFolderIcon(f.icon, isSelected ? 'text-white' : colorClass)}

                    <span className="truncate" title={f.name}>
                      {f.name}
                    </span>
                    {f.is_shared ? (
                      <span title="Toàn trường" className="inline-flex items-center">
                        <Globe className="h-2.5 w-2.5 text-blue-400 shrink-0 opacity-70" />
                      </span>
                    ) : (
                      <span title="Cá nhân" className="inline-flex items-center">
                        <Lock className="h-2.5 w-2.5 text-indigo-400 shrink-0 opacity-70" />
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {examCount}
                    </span>

                    {/* Quick action buttons on hover */}
                    <div className="flex lg:hidden lg:group-hover:flex items-center gap-0.5 ml-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCreateFolder(f.id);
                        }}
                        className="p-1 rounded-md hover:bg-slate-800 text-slate-400 hover:text-slate-200"
                        title="Thêm thư mục con"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => handleEditFolder(f, e)}
                            className="p-1 rounded-md hover:bg-slate-800 text-slate-400 hover:text-slate-200"
                            title="Chỉnh sửa thư mục"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteFolder(f, e)}
                            className="p-1 rounded-md hover:bg-red-500/30 text-red-300 hover:text-red-200"
                            title="Xóa thư mục"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Subfolders */}
                {hasChildren && isExpanded && (
                  <div className="border-l border-slate-800 ml-3 pl-1 space-y-0.5">
                    {children.map((child) => renderFolderTreeItem(child, depth + 1))}
                  </div>
                )}
              </div>
            );
          };

          // Calculate filtered list
          const totalExams = exams.length;
          const hsgExams = exams.filter((e) => (e.exam_type || (e.matrix_preset === 'BGD_2025' ? 'TN_THPT' : 'HSG')) === 'HSG');
          const tnExams = exams.filter((e) => (e.exam_type || (e.matrix_preset === 'BGD_2025' ? 'TN_THPT' : 'HSG')) === 'TN_THPT');
          const myExams = exams.filter((e) => e.is_owner);
          const sharedWithMeExams = exams.filter((e) => e.is_shared);

          const displayedExams = exams.filter((exam) => {
            // Folder filtering
            if (selectedFolderId === 'UNCATEGORIZED') {
              if (exam.folder) return false;
            } else if (typeof selectedFolderId === 'number') {
              const descendantIds = getDescendantFolderIds(selectedFolderId);
              if (!exam.folder || !descendantIds.includes(exam.folder)) return false;
            }

            const currentType = exam.exam_type || (exam.matrix_preset === 'BGD_2025' ? 'TN_THPT' : 'HSG');
            if (examTypeFilter !== 'ALL' && currentType !== examTypeFilter) return false;
            if (ownershipFilter === 'MY_EXAMS' && !exam.is_owner) return false;
            if (ownershipFilter === 'SHARED_WITH_ME' && !exam.is_shared) return false;
            if (examSearch.trim()) {
              const query = examSearch.toLowerCase();
              const matchTitle = exam.title?.toLowerCase().includes(query);
              const matchClasses = exam.assigned_classes?.toLowerCase().includes(query);
              const matchCreator = exam.creator_name?.toLowerCase().includes(query);
              const matchFolder = exam.folder_name?.toLowerCase().includes(query) || exam.folder_path?.toLowerCase().includes(query);
              if (!matchTitle && !matchClasses && !matchCreator && !matchFolder) return false;
            }
            return true;
          }).sort((a, b) => {
            switch (examSortBy) {
              case 'oldest': return Number(a.id) - Number(b.id);
              case 'name_az': return (a.title || '').localeCompare(b.title || '', 'vi');
              case 'name_za': return (b.title || '').localeCompare(a.title || '', 'vi');
              case 'questions_desc': return (Number(b.questions_count) || 0) - (Number(a.questions_count) || 0);
              case 'questions_asc': return (Number(a.questions_count) || 0) - (Number(b.questions_count) || 0);
              case 'newest':
              default: return Number(b.id) - Number(a.id);
            }
          });

          const totalExamPages = Math.ceil(displayedExams.length / EXAMS_PER_PAGE);
          const paginatedExams = displayedExams.slice((examPage - 1) * EXAMS_PER_PAGE, examPage * EXAMS_PER_PAGE);

          return (
            <section className="space-y-5">
              {/* Header with Title & Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                      NGÂN HÀNG ĐỀ THI & PHÒNG THI TRỰC TUYẾN
                    </h3>
                    <p className="text-xs text-slate-400">
                      Tổng cộng <strong className="text-white">{totalExams}</strong> đề thi ({myExams.length} của Thầy/Cô, {sharedWithMeExams.length} được chia sẻ)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    onClick={() => setShowAISettingsModal(true)}
                    className="flex items-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-950/40 px-3.5 py-2.5 text-xs font-bold text-indigo-300 hover:bg-indigo-900/50 hover:text-white transition-all shadow-sm"
                    title="Cài đặt API Key AI (Gemini, ChatGPT, DeepSeek, Claude, Grok)"
                  >
                    <Sparkles className="h-4 w-4 text-yellow-400" />
                    <span>Cài Đặt AI</span>
                  </button>

                  <button
                    onClick={() => navigate(`/teacher/create-exam${typeof selectedFolderId === 'number' ? `?folder=${selectedFolderId}` : ''}`)}
                    className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:from-blue-500 hover:to-indigo-500 shadow-md shadow-blue-600/20 transition-all cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tạo Đề Thi Mới</span>
                  </button>

                  <button
                    onClick={() => setShowImportModal(true)}
                    className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700 transition-all cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Nhập File Word / PDF</span>
                  </button>
                </div>
              </div>

              {/* 2-Column Main Layout: Left Folder Tree, Right Exams Grid */}
              <div className="flex flex-col lg:flex-row gap-5 items-start">
                {/* LEFT: CÂY THƯ MỤC SIDEBAR */}
                <div className="w-full lg:w-72 shrink-0 space-y-3">
                  <button
                    onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
                    className="lg:hidden flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm font-bold text-slate-300 shadow-sm"
                  >
                    <div className="flex items-center gap-2">
                      <FolderOpen className="h-4 w-4 text-blue-400" />
                      <span>Thư Mục Đề Thi</span>
                    </div>
                    <span>{isMobileSidebarOpen ? 'Thu gọn' : 'Mở rộng'}</span>
                  </button>
                  <div className={`rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3 shadow-md sticky top-20 ${isMobileSidebarOpen ? 'block' : 'hidden lg:block'}`}>
                    {/* Header with Title & Add Folder button */}
                    <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
                      <div className="flex items-center gap-2">
                        <FolderOpen className="h-4 w-4 text-blue-400" />
                        <span className="font-bold text-xs uppercase tracking-wider text-slate-200">Thư Mục Đề Thi</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCreateFolder(null)}
                        className="flex items-center gap-1 rounded-lg bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white border border-blue-500/30 px-2 py-1 text-[11px] font-bold transition-all"
                        title="Tạo thư mục mới"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Tạo mục</span>
                      </button>
                    </div>

                    {/* Scope Tabs (Choice C): Tất cả | Dùng chung | Cá nhân */}
                    <div className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setFolderScopeTab('ALL')}
                        className={`py-1 rounded-lg font-bold transition-all ${
                          folderScopeTab === 'ALL'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Tất cả
                      </button>
                      <button
                        type="button"
                        onClick={() => setFolderScopeTab('SHARED')}
                        className={`py-1 rounded-lg font-bold transition-all flex items-center justify-center gap-1 ${
                          folderScopeTab === 'SHARED'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-blue-400 hover:text-blue-300'
                        }`}
                        title="Thư mục dùng chung toàn trường / tổ bộ môn"
                      >
                        <Globe className="h-3 w-3" />
                        <span>Chung</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFolderScopeTab('MY_FOLDERS')}
                        className={`py-1 rounded-lg font-bold transition-all flex items-center justify-center gap-1 ${
                          folderScopeTab === 'MY_FOLDERS'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-indigo-400 hover:text-indigo-300'
                        }`}
                        title="Thư mục riêng tư của tôi"
                      >
                        <Lock className="h-3 w-3" />
                        <span>Của tôi</span>
                      </button>
                    </div>

                    {/* Search folder input */}
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-slate-400" />
                      <input
                        type="text"
                        value={folderSearch}
                        onChange={(e) => setFolderSearch(e.target.value)}
                        placeholder="Lọc thư mục..."
                        className="w-full rounded-xl border border-slate-800 bg-slate-900 pl-7 pr-2.5 py-1 text-xs text-slate-200 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    {/* Tree Items List */}
                    <div className="space-y-1 max-h-[480px] overflow-y-auto pr-1">
                      {/* Tất cả bài kiểm tra */}
                      <button
                        type="button"
                        onClick={() => setSelectedFolderId('ALL')}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                          selectedFolderId === 'ALL'
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                            : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <Layers className="h-4 w-4 shrink-0 text-blue-300" />
                          <span className="truncate">Tất cả đề thi</span>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            selectedFolderId === 'ALL' ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {totalExams}
                        </span>
                      </button>

                      {/* Render Folder Nodes */}
                      {rootFolders.length === 0 ? (
                        <div className="py-4 text-center text-xs text-slate-500 italic">
                          Chưa có thư mục nào. Bấm "+ Tạo mục" để thêm.
                        </div>
                      ) : (
                        rootFolders.map((rootF) => renderFolderTreeItem(rootF, 0))
                      )}

                      {/* Chưa phân loại */}
                      <button
                        type="button"
                        onClick={() => setSelectedFolderId('UNCATEGORIZED')}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                          selectedFolderId === 'UNCATEGORIZED'
                            ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                            : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <Folder className="h-4 w-4 shrink-0 text-amber-400" />
                          <span className="truncate">Chưa phân loại</span>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            selectedFolderId === 'UNCATEGORIZED' ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {uncategorizedCount}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* RIGHT: MAIN EXAMS MANAGEMENT AREA */}
                <div className="flex-1 min-w-0 space-y-4">
                  {/* Active Folder Breadcrumb Bar */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
                    <div className="flex items-center gap-1.5 flex-wrap text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedFolderId('ALL')}
                        className="text-slate-400 hover:text-blue-400 font-semibold flex items-center gap-1"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        <span>Kho Đề Thi</span>
                      </button>

                      {typeof selectedFolderId === 'number' && (() => {
                        const activeFolder = folders.find((f) => f.id === selectedFolderId);
                        if (!activeFolder) return null;
                        return (
                          <>
                            <ChevronRight className="h-3 w-3 text-slate-600" />
                            <span className="font-bold text-white flex items-center gap-1.5 bg-blue-600/10 border border-blue-500/30 px-2.5 py-1 rounded-lg text-blue-300">
                              {renderFolderIcon(activeFolder.icon, getFolderColorClass(activeFolder.color))}
                              <span>{activeFolder.full_path || activeFolder.name}</span>
                            </span>
                            <span className="text-[11px] text-slate-400 font-medium ml-1">
                              ({displayedExams.length} đề thi)
                            </span>
                          </>
                        );
                      })()}

                      {selectedFolderId === 'UNCATEGORIZED' && (
                        <>
                          <ChevronRight className="h-3 w-3 text-slate-600" />
                          <span className="font-bold text-amber-400 flex items-center gap-1 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
                            <Folder className="h-3.5 w-3.5 text-amber-400" />
                            <span>Chưa phân loại ({displayedExams.length} đề)</span>
                          </span>
                        </>
                      )}

                      {selectedFolderId === 'ALL' && (
                        <>
                          <ChevronRight className="h-3 w-3 text-slate-600" />
                          <span className="font-semibold text-slate-300">
                            Tất cả thư mục ({displayedExams.length} đề thi)
                          </span>
                        </>
                      )}
                    </div>

                    {typeof selectedFolderId === 'number' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCreateFolder(selectedFolderId)}
                          className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition-all shadow-sm"
                          title="Thêm thư mục con vào thư mục này"
                        >
                          <FolderPlus className="h-3.5 w-3.5 text-blue-400" />
                          <span>+ Thư mục con</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 2-Tier Filter Navigation */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3 space-y-3 shadow-md">
                    {/* Tier 1: Exam Type Classification (HSG vs Tốt Nghiệp) */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
                      <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
                        <button
                          type="button"
                          onClick={() => setExamTypeFilter('ALL')}
                          className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                            examTypeFilter === 'ALL'
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <Layers className="h-3.5 w-3.5" />
                          <span>Tất cả ({totalExams})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setExamTypeFilter('HSG')}
                          className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                            examTypeFilter === 'HSG'
                              ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-sm'
                              : 'text-purple-400 hover:text-purple-300'
                          }`}
                        >
                          <Trophy className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                          <span>Đề HSG ({hsgExams.length})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setExamTypeFilter('TN_THPT')}
                          className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                            examTypeFilter === 'TN_THPT'
                              ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-sm'
                              : 'text-cyan-400 hover:text-cyan-300'
                          }`}
                        >
                          <GraduationCap className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                          <span>Tốt Nghiệp ({tnExams.length})</span>
                        </button>
                      </div>

                      {/* Search Input */}
                      <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={examSearch}
                          onChange={(e) => setExamSearch(e.target.value)}
                          placeholder="Tìm tên đề, thư mục..."
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Tier 2: Ownership & Sharing Filter */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-400 text-[11px] uppercase tracking-wider">
                          Phân quyền:
                        </span>
                        <button
                          type="button"
                          onClick={() => setOwnershipFilter('ALL')}
                          className={`px-3 py-1 rounded-lg font-bold transition-all ${
                            ownershipFilter === 'ALL'
                              ? 'bg-slate-800 text-white border border-slate-700'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Tất cả nguồn ({exams.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setOwnershipFilter('MY_EXAMS')}
                          className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
                            ownershipFilter === 'MY_EXAMS'
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-blue-400 hover:bg-blue-950/40'
                          }`}
                        >
                          <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Đề của tôi ({myExams.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setOwnershipFilter('SHARED_WITH_ME')}
                          className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
                            ownershipFilter === 'SHARED_WITH_ME'
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : 'text-indigo-400 hover:bg-indigo-950/40'
                          }`}
                        >
                          <Share2 className="h-3 w-3" />
                          <span>Được chia sẻ ({sharedWithMeExams.length})</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={examSortBy}
                          onChange={(e) => setExamSortBy(e.target.value)}
                          className="rounded-xl border border-slate-700 bg-slate-950 text-xs text-slate-300 px-3 py-1.5 focus:border-blue-500 focus:outline-none cursor-pointer"
                        >
                          <option value="newest">Mới nhất</option>
                          <option value="oldest">Cũ nhất</option>
                          <option value="name_az">Tên A → Z</option>
                          <option value="name_za">Tên Z → A</option>
                          <option value="questions_desc">Câu hỏi (nhiều → ít)</option>
                          <option value="questions_asc">Câu hỏi (ít → nhiều)</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Exams Cards Grid */}
                  {displayedExams.length === 0 ? (
                    <div className="py-12 text-center rounded-2xl border border-dashed border-slate-800 bg-slate-950/40 p-8 space-y-3">
                      <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-slate-500">
                        <FileText className="h-6 w-6" />
                      </div>
                      <h4 className="text-sm font-bold text-slate-300">Không tìm thấy đề thi phù hợp trong thư mục này</h4>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        Thầy/Cô có thể tạo đề mới vào thư mục này, nạp file Word (.docx) hoặc chọn "Tất cả đề thi" ở cây thư mục bên trái.
                      </p>
                      <button
                        onClick={() => {
                          setSelectedFolderId('ALL');
                          setExamTypeFilter('ALL');
                          setOwnershipFilter('ALL');
                          setExamSearch('');
                        }}
                        className="text-xs text-blue-400 hover:underline font-semibold"
                      >
                        Hiển thị tất cả đề thi
                      </button>
                    </div>
                  ) : (
                    <>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                      {paginatedExams.map((exam) => {
                        const isHSG = (exam.exam_type || (exam.matrix_preset === 'BGD_2025' ? 'TN_THPT' : 'HSG')) === 'HSG';
                        const canEditOrDelete = exam.is_owner || isAdmin;

                        return (
                          <div
                            key={exam.id}
                            className={`rounded-2xl border bg-slate-950/70 p-5 shadow-lg space-y-4 transition-all hover:border-slate-700 flex flex-col justify-between ${
                              exam.is_assigned
                                ? 'border-emerald-500/40 ring-1 ring-emerald-500/20'
                                : 'border-slate-800'
                            }`}
                          >
                            <div className="space-y-3">
                              {/* Top Status Badges */}
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                {/* Exam Type Badge */}
                                <span
                                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border flex items-center gap-1.5 shadow-sm ${
                                    isHSG
                                      ? 'bg-purple-950/80 text-purple-300 border-purple-600/50'
                                      : 'bg-cyan-950/80 text-cyan-300 border-cyan-600/50'
                                  }`}
                                >
                                  {isHSG ? (
                                    <>
                                      <Trophy className="h-3 w-3 text-amber-400" aria-hidden="true" />
                                      <span>Đề HSG THPT</span>
                                    </>
                                  ) : (
                                    <>
                                      <GraduationCap className="h-3 w-3 text-cyan-300" aria-hidden="true" />
                                      <span>Ôn Tốt Nghiệp</span>
                                    </>
                                  )}
                                </span>

                                {/* Assigned Status */}
                                <span
                                  className={`rounded-lg px-2 py-0.5 text-[10px] font-bold border flex items-center gap-1 ${
                                    exam.is_assigned
                                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                  }`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${exam.is_assigned ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                                  {exam.is_assigned ? 'Đã giao đề' : 'Bản nháp'}
                                </span>
                              </div>

                              {/* Title */}
                              <h4 className="font-bold text-slate-100 text-sm line-clamp-2 leading-snug" title={exam.title}>
                                {exam.title}
                              </h4>

                              {/* Folder Badge & Ownership */}
                              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                                {/* Folder location badge */}
                                {exam.folder_name ? (
                                  <button
                                    type="button"
                                    onClick={() => exam.folder && setSelectedFolderId(exam.folder)}
                                    className="inline-flex items-center gap-1 rounded-md bg-slate-900 border border-slate-700 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:border-blue-500 hover:text-blue-300 transition-colors"
                                    title={exam.folder_path || exam.folder_name}
                                  >
                                    <Folder className="h-3 w-3 text-blue-400 shrink-0" />
                                    <span className="truncate max-w-[150px]">{exam.folder_name}</span>
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-900/50 border border-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                                    <Folder className="h-3 w-3 text-slate-600 shrink-0" />
                                    <span>Chưa phân loại</span>
                                  </span>
                                )}

                                {exam.is_owner ? (
                                  <span className="rounded-md bg-blue-500/20 text-blue-300 border border-blue-500/40 px-2 py-0.5 font-bold text-[11px] inline-flex items-center gap-1">
                                    <Crown className="h-3 w-3" aria-hidden="true" />
                                    Của tôi
                                  </span>
                                ) : (
                                  <span className="rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 px-2 py-0.5 font-bold text-[11px] inline-flex items-center gap-1">
                                    <Users className="h-3 w-3" aria-hidden="true" />
                                    {exam.creator_name || 'Giáo viên khác'}
                                  </span>
                                )}

                                {exam.is_owner && exam.is_shared_with_all_teachers && (
                                  <span className="rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 font-semibold text-[10px] flex items-center gap-1">
                                    <Globe className="h-3 w-3" /> Toàn trường
                                  </span>
                                )}
                              </div>

                              {/* Info details */}
                              <div className="space-y-1 text-xs text-slate-400 pt-1">
                                <div className="flex items-center justify-between">
                                  <span>Thời gian làm bài:</span>
                                  <span className="font-semibold text-slate-200 inline-flex items-center gap-1">
                                    <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                                    {exam.duration_minutes} phút
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span>Phân quyền lớp:</span>
                                  <span className="font-semibold text-slate-200">{exam.assigned_classes || 'Toàn trường'}</span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span>Ngân hàng câu hỏi:</span>
                                  <span className="font-bold text-blue-400">
                                    {exam.questions_count?.total || 0} câu ({exam.questions_count?.part1 || 0} P1 / {(exam.questions_count?.part2_cs || 0) + (exam.questions_count?.part2_ict || 0)} P2)
                                  </span>
                                </div>
                                {exam.access_code && (
                                  <div className="flex items-center justify-between text-amber-400">
                                    <span>Mã bảo vệ:</span>
                                    <span className="font-mono font-bold inline-flex items-center gap-1">
                                      <Lock className="h-3 w-3" aria-hidden="true" />
                                      {exam.access_code}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>

                              {/* Action Buttons Redesign */}
                              <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
                                {/* Primary Actions: Edit & Assign */}
                                <div className="grid grid-cols-2 gap-2">
                                  {canEditOrDelete ? (
                                    <button
                                      type="button"
                                      onClick={() => navigate(`/teacher/create-exam?edit=${exam.id}`)}
                                      className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white transition-all shadow-sm"
                                      title="Chỉnh sửa nội dung, câu hỏi và đáp án đề thi"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                      <span>Sửa đề thi</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => navigate(`/teacher/create-exam?edit=${exam.id}`)}
                                      className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white transition-all shadow-sm"
                                      title="Xem nội dung đề thi được chia sẻ"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                      <span>Xem đề thi</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setAssigningExam(exam)}
                                    className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all shadow-sm ${
                                      exam.is_assigned
                                        ? 'bg-emerald-600/90 text-white hover:bg-emerald-500 shadow-emerald-600/20'
                                        : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-500 hover:to-indigo-500 shadow-blue-600/20'
                                    }`}
                                  >
                                    <Send className="h-3.5 w-3.5" />
                                    <span>{exam.is_assigned ? 'Cài đặt giao đề' : 'Giao đề ngay'}</span>
                                  </button>
                                </div>

                                {/* Secondary Tools Bar (Icons Only) */}
                                <div className="flex items-center justify-between rounded-xl bg-slate-900/50 p-1 border border-slate-800/50">
                                  <div className="flex items-center gap-0.5">
                                    <button
                                      type="button"
                                      onClick={() => window.open(`/exam/${exam.id}?preview=true`, '_blank')}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 transition-all"
                                      title="Xem trước giao diện phòng thi của học sinh"
                                    >
                                      <Eye className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setLiveProctorExamId(exam.id)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-all"
                                      title="Giám sát trực tiếp thí sinh đang làm bài (Live)"
                                    >
                                      <Radio className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => navigate(`/report-exam/${exam.id}`)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-400 hover:bg-indigo-500/10 transition-all"
                                      title="Xem báo cáo tổng quan"
                                    >
                                      <BarChart3 className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setMovingExam(exam)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-purple-400 hover:bg-purple-500/10 transition-all"
                                      title="Chuyển bài kiểm tra sang thư mục khác"
                                    >
                                      <FolderSymlink className="h-4 w-4" />
                                    </button>
                                    {canEditOrDelete && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => setSharingExam(exam)}
                                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-400 hover:bg-blue-500/10 transition-all"
                                          title="Chia sẻ đề thi cho giáo viên khác"
                                        >
                                          <Share2 className="h-4 w-4" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleRegradeExam(exam.id, exam.title)}
                                          className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 transition-all"
                                          title="Chấm lại toàn bộ bài làm của học sinh"
                                        >
                                          <RotateCw className="h-4 w-4" />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                  
                                  {canEditOrDelete && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteExam(exam.id, exam.title)}
                                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all mr-0.5"
                                      title="Xóa đề thi này"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleExportDocx(exam.id, exam.title)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-green-400 hover:bg-green-500/10 transition-all"
                                    title="Xuất file Word (.docx)"
                                  >
                                    <Download className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                          </div>
                        );
                      })}
                    </div>
                    <PaginationBar
                      currentPage={examPage}
                      totalPages={totalExamPages}
                      totalItems={displayedExams.length}
                      itemsPerPage={EXAMS_PER_PAGE}
                      onPageChange={setExamPage}
                      label="đề thi"
                    />
                    </>
                  )}
                </div>
              </div>
            </section>
          );
        })()}

        {/* TAB 1.5: SITTINGS (Ca Thi) */}
        {activeTab === 'SITTINGS' && (
          <SittingsTab
            sittings={sittings}
            setIsCreateSittingModalOpen={setIsCreateSittingModalOpen}
            setSittingToEdit={setSittingToEdit}
            setSelectedSittingForResults={setSelectedSittingForResults}
            fetchData={fetchData}
            setConfirmConfig={setConfirmConfig}
            handleDeleteSitting={handleDeleteSitting}
          />
        )}

        {/* TAB 2: LIVE SESSIONS & RESULTS */}
        {activeTab === 'SESSIONS' && (() => {
          // Unique values for dropdowns
          const uniqueClasses = Array.from(new Set(sessions.map(s => s.student_class).filter(Boolean)));
          const uniqueExams = Array.from(new Set(sessions.map(s => s.exam_title).filter(Boolean)));
          const uniqueStatuses = Array.from(new Set(sessions.map(s => s.status_display).filter(Boolean)));

          // Filter
          let filteredSessions = sessions.filter(s => {
            if (sessionClassFilter !== 'ALL' && s.student_class !== sessionClassFilter) return false;
            if (sessionExamFilter !== 'ALL' && s.exam_title !== sessionExamFilter) return false;
            if (sessionStatusFilter !== 'ALL' && s.status_display !== sessionStatusFilter) return false;
            if (sessionSearch.trim()) {
              const q = sessionSearch.trim().toLowerCase();
              return (s.student_name?.toLowerCase().includes(q) || s.student_class?.toLowerCase().includes(q));
            }
            return true;
          });

          // Sort
          filteredSessions.sort((a, b) => {
            if (sessionSortBy === 'newest') {
              return new Date(b.start_time || 0).getTime() - new Date(a.start_time || 0).getTime();
            }
            if (sessionSortBy === 'oldest') {
              return new Date(a.start_time || 0).getTime() - new Date(b.start_time || 0).getTime();
            }
            if (sessionSortBy === 'score_desc') return b.total_score - a.total_score;
            if (sessionSortBy === 'score_asc') return a.total_score - b.total_score;
            if (sessionSortBy === 'violations_desc') return b.violation_count - a.violation_count;
            return 0;
          });

          // Paginate
          const totalSessionPages = Math.ceil(filteredSessions.length / SESSIONS_PER_PAGE) || 1;
          const paginatedSessions = filteredSessions.slice(
            (sessionPage - 1) * SESSIONS_PER_PAGE,
            sessionPage * SESSIONS_PER_PAGE
          );

          const handleExportExcel = () => {
            const header = ['Học sinh', 'Lớp', 'Đề thi', 'Nhánh P2', 'Điểm P1', 'Điểm P2', 'Tổng điểm', 'Cảnh báo vi phạm', 'Trạng thái', 'Hình thức nộp', 'Thời gian bắt đầu', 'Thời gian nộp bài', 'Thời lượng làm bài'];
            const csvRows = [header.join(',')];
            
            for (const s of filteredSessions) {
              const row = [
                '"' + s.student_name + '"',
                '"' + (s.student_class || '') + '"',
                '"' + s.exam_title + '"',
                s.selected_branch,
                s.part1_score,
                s.part2_score,
                s.total_score,
                s.violation_count,
                '"' + s.status_display + '"',
                '"' + (s.submission_type_display || '') + '"',
                '"' + (s.start_time ? new Date(s.start_time).toLocaleString('vi-VN') : '') + '"',
                '"' + (s.submit_time ? new Date(s.submit_time).toLocaleString('vi-VN') : '') + '"',
                '"' + (s.duration_spent_seconds !== null && s.duration_spent_seconds !== undefined ? formatDurationCompact(s.duration_spent_seconds) : '') + '"'
              ];
              csvRows.push(row.join(','));
            }

            const csvContent = "\uFEFF" + csvRows.join('\n');
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Lich_su_bai_thi_${new Date().getTime()}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          };

          return (
            <section className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-2">
                  <BarChart className="h-5 w-5 text-blue-400" />
                  <h3 className="text-lg font-bold text-white uppercase">
                    Lịch sử bài thi & Giám sát kết quả
                  </h3>
                </div>
                
                <button
                  onClick={handleExportExcel}
                  className="flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-600/30 transition-all"
                  title="Xuất danh sách đã lọc ra Excel (CSV)"
                >
                  <Download className="h-4 w-4" />
                  <span>Xuất Excel</span>
                </button>
              </div>

              {/* Filter Bar */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3 space-y-3 shadow-md">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={sessionSearch}
                      onChange={(e) => setSessionSearch(e.target.value)}
                      placeholder="Tìm tên học sinh, lớp..."
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  
                  <select
                    value={sessionClassFilter}
                    onChange={(e) => setSessionClassFilter(e.target.value)}
                    className="rounded-xl border border-slate-700 bg-slate-900 text-xs text-slate-300 px-3 py-1.5 focus:border-blue-500 focus:outline-none cursor-pointer max-w-[150px]"
                  >
                    <option value="ALL">Tất cả Lớp</option>
                    {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>

                  <select
                    value={sessionExamFilter}
                    onChange={(e) => setSessionExamFilter(e.target.value)}
                    className="rounded-xl border border-slate-700 bg-slate-900 text-xs text-slate-300 px-3 py-1.5 focus:border-blue-500 focus:outline-none cursor-pointer max-w-[200px]"
                  >
                    <option value="ALL">Tất cả Đề thi</option>
                    {uniqueExams.map(e => <option key={e} value={e}>{e}</option>)}
                  </select>

                  <select
                    value={sessionStatusFilter}
                    onChange={(e) => setSessionStatusFilter(e.target.value)}
                    className="rounded-xl border border-slate-700 bg-slate-900 text-xs text-slate-300 px-3 py-1.5 focus:border-blue-500 focus:outline-none cursor-pointer max-w-[150px]"
                  >
                    <option value="ALL">Tất cả Trạng thái</option>
                    {uniqueStatuses.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>

                  <select
                    value={sessionSortBy}
                    onChange={(e) => setSessionSortBy(e.target.value)}
                    className="rounded-xl border border-slate-700 bg-slate-900 text-xs text-slate-300 px-3 py-1.5 focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="newest">Mới nhất</option>
                    <option value="oldest">Cũ nhất</option>
                    <option value="score_desc">Tổng điểm (Cao - Thấp)</option>
                    <option value="score_asc">Tổng điểm (Thấp - Cao)</option>
                    <option value="violations_desc">Vi phạm nhiều nhất</option>
                  </select>
                </div>
              </div>

              {paginatedSessions.length === 0 ? (
                <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-6 text-center text-xs text-slate-500">
                  Không tìm thấy phiên làm bài nào phù hợp.
                </div>
              ) : (
                <>
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/60 shadow-xl">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-300">
                      <thead className="border-b border-slate-800 bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-5 py-3.5">Học sinh / SBD</th>
                          <th className="px-4 py-3.5">Lớp</th>
                          <th className="px-4 py-3.5">Đề thi</th>
                          <th className="px-4 py-3.5">Thời gian</th>
                          <th className="px-4 py-3.5">Nhánh P2</th>
                          <th className="px-4 py-3.5">Điểm P1</th>
                          <th className="px-4 py-3.5">Điểm P2</th>
                          <th className="px-4 py-3.5 cursor-pointer hover:text-blue-400" onClick={() => setSessionSortBy(sessionSortBy === 'score_desc' ? 'score_asc' : 'score_desc')}>Tổng điểm ↕</th>
                          <th className="px-4 py-3.5 cursor-pointer hover:text-red-400" onClick={() => setSessionSortBy('violations_desc')}>Cảnh báo ↕</th>
                          <th className="px-4 py-3.5">Trạng thái</th>
                          <th className="px-5 py-3.5 text-right">Chi tiết</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {paginatedSessions.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-900/50 transition-colors">
                            <td className="px-5 py-4 font-semibold text-white">
                              {s.student_name}
                            </td>
                            <td className="px-4 py-4 font-medium text-slate-400">{s.student_class || '12A1'}</td>
                            <td className="px-4 py-4 max-w-xs truncate text-slate-200" title={s.exam_title}>{s.exam_title}</td>
                            <td className="px-4 py-4 text-[10px] text-slate-400">
                              <div>Bắt đầu: {s.start_time ? new Date(s.start_time).toLocaleString('vi-VN') : ''}</div>
                              {s.submit_time && <div className="text-slate-500">Nộp: {new Date(s.submit_time).toLocaleString('vi-VN')}</div>}
                              {s.duration_spent_seconds !== null && s.duration_spent_seconds !== undefined && (
                                <div className="text-sky-400 font-mono font-semibold mt-0.5">
                                  Làm: {formatDurationCompact(s.duration_spent_seconds)}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              <span className="inline-flex rounded-md bg-indigo-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-300">
                                {s.selected_branch}
                              </span>
                            </td>
                            <td className="px-4 py-4 font-mono">{s.part1_score}đ</td>
                            <td className="px-4 py-4 font-mono">{s.part2_score}đ</td>
                            <td className="px-4 py-4 font-mono text-sm font-bold text-blue-400">{s.total_score}đ</td>
                            <td className="px-4 py-4 font-mono">
                              {s.violation_count > 0 ? (
                                <span className="inline-flex items-center gap-1 text-red-400 font-bold">
                                  <AlertTriangle className="h-3 w-3" /> {s.violation_count} lần
                                </span>
                              ) : (
                                <span className="text-slate-500">0</span>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                    s.status === 'SUBMITTED'
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : s.status === 'LOCKED_VIOLATION'
                                      ? 'bg-red-500/20 text-red-300'
                                      : 'bg-amber-500/20 text-amber-300'
                                  }`}
                                >
                                  {s.status_display}
                                </span>
                                {(s.status === 'SUBMITTED' || s.status === 'LOCKED_VIOLATION') && (() => {
                                  const subMeta = getSubmissionBadgeMeta(s.submission_type, s.submission_type_display);
                                  if (!subMeta || subMeta.label.toLowerCase() === (s.status_display || '').toLowerCase()) return null;
                                  return (
                                    <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${subMeta.className}`}>
                                      {subMeta.label}
                                    </span>
                                  );
                                })()}
                              </div>
                            </td>
                            <td className="px-5 py-4 text-right">
                              <button
                                onClick={() => navigate(`/result/${s.id}`)}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-600/20 px-3 py-1.5 text-xs font-bold text-blue-400 hover:bg-blue-600 hover:text-white transition-all"
                              >
                                <Eye className="h-3.5 w-3.5" /> Báo cáo
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                
                <PaginationBar
                  currentPage={sessionPage}
                  totalPages={totalSessionPages}
                  totalItems={filteredSessions.length}
                  itemsPerPage={SESSIONS_PER_PAGE}
                  onPageChange={setSessionPage}
                  label="lượt thi"
                />
                </>
              )}
            </section>
          );
        })()}

        {/* TAB: CLASSROOM MANAGEMENT */}
        {activeTab === 'CLASSES' && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-emerald-400" />
                <h3 className="text-lg font-bold text-white">DANH SÁCH LỚP HỌC & ĐỘI TUYỂN BỒI DƯỠNG</h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowBulkImportModal(true)}
                  className="flex items-center gap-2 rounded-xl border border-blue-500/40 bg-blue-600/15 hover:bg-blue-600/25 px-4 py-2.5 text-xs font-bold text-blue-300 transition-all cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  <span>Nhập DS Học sinh & Thẻ dự thi</span>
                </button>
                <button
                  onClick={() => {
                    setClassToEdit(null);
                    setShowCreateClassModal(true);
                  }}
                  className="flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tạo Lớp Học Mới</span>
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/60 p-3.5 rounded-2xl border border-slate-800">
              <div className="relative w-full sm:w-80">
                <input
                  type="text"
                  value={classSearch}
                  onChange={(e) => setClassSearch(e.target.value)}
                  placeholder="Tìm kiếm theo tên lớp, mã lớp..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
                <Search size={14} className="absolute left-3 top-2.5 text-slate-500" />
              </div>

              {/* Grade Filter */}
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {[
                  { key: 'ALL', label: `Tất cả (${classRooms.length})` },
                  { key: '12', label: 'Khối 12' },
                  { key: '11', label: 'Khối 11' },
                  { key: '10', label: 'Khối 10' },
                  { key: 'HSG', label: 'Đội tuyển HSG' },
                ].map((g) => (
                  <button
                    key={g.key}
                    onClick={() => setClassGradeFilter(g.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      classGradeFilter === g.key
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Filtered Classrooms */}
            {(() => {
              const filtered = classRooms.filter((c) => {
                if (classGradeFilter !== 'ALL' && c.grade !== classGradeFilter) return false;
                if (classSearch.trim()) {
                  const q = classSearch.toLowerCase();
                  return (
                    c.name.toLowerCase().includes(q) ||
                    c.code.toLowerCase().includes(q) ||
                    c.description?.toLowerCase().includes(q)
                  );
                }
                return true;
              });

              if (filtered.length === 0) {
                return (
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-12 text-center text-slate-400 space-y-3">
                    <GraduationCap className="mx-auto h-10 w-10 text-slate-600" />
                    <p className="font-semibold text-slate-300">
                      {classRooms.length === 0
                        ? 'Thầy/Cô chưa tạo lớp học nào.'
                        : 'Không tìm thấy lớp học nào phù hợp với bộ lọc.'}
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Hãy tạo các lớp học để quản lý danh sách học sinh, phân phối đề thi chính xác và theo dõi tiến độ học tập.
                    </p>
                    {classRooms.length === 0 && (
                      <button
                        onClick={() => {
                          setClassToEdit(null);
                          setShowCreateClassModal(true);
                        }}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg transition-all"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Tạo Lớp Đầu Tiên</span>
                      </button>
                    )}
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filtered.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-col justify-between rounded-3xl border border-slate-800 bg-slate-950/70 p-5 shadow-xl hover:border-slate-700 transition-all group"
                    >
                      <div className="space-y-3">
                        {/* Header Badge */}
                        <div className="flex items-center justify-between">
                          <span
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                              c.grade === 'HSG'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            }`}
                          >
                            {c.grade_display || `Khối ${c.grade}`}
                          </span>

                          {/* Class Code */}
                          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-lg text-xs">
                            <span className="text-slate-400 text-[11px]">Mã:</span>
                            <span className="font-mono font-bold text-white tracking-wider">{c.code}</span>
                          </div>
                        </div>

                        {/* Title & Description */}
                        <div>
                          <h4 className="font-bold text-white text-base group-hover:text-emerald-300 transition-colors">
                            {c.name}
                          </h4>
                          <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                            {c.description || 'Chưa có mô tả lớp học.'}
                          </p>
                        </div>

                        {/* Stats Info */}
                        <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-xs text-slate-400">
                          <div>
                            <span className="text-[11px] text-slate-500 block">Sĩ số:</span>
                            <span className="font-semibold text-emerald-400">
                              {c.students_count} học sinh
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-500 block">Năm học:</span>
                            <span className="font-semibold text-slate-300">{c.school_year}</span>
                          </div>
                        </div>

                        {isAdmin && c.teacher_name && (
                          <div className="text-[11px] text-slate-500 pt-1">
                            GV phụ trách: <span className="text-slate-300 font-medium">{c.teacher_name}</span>
                          </div>
                        )}
                      </div>

                      {/* Card Actions */}
                      <div className="pt-4 mt-4 border-t border-slate-800/80 flex items-center justify-between gap-2">
                        <button
                          onClick={() => setManagingClass(c)}
                          className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white px-3 py-2 text-xs font-bold transition-all border border-blue-500/30"
                        >
                          <Users size={14} />
                          <span>Học Sinh ({c.students_count})</span>
                        </button>

                        <button
                          onClick={() => {
                            setClassToEdit(c);
                            setShowCreateClassModal(true);
                          }}
                          title="Chỉnh sửa lớp học"
                          className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white hover:border-slate-700 transition-all"
                        >
                          <Edit3 size={15} />
                        </button>

                        <button
                          onClick={() => handleDeleteClass(c.id, c.name)}
                          title="Xóa lớp học"
                          className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-red-400 hover:border-red-500/30 transition-all"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </section>
        )}


        {/* TAB: QUESTION BANK */}
        {activeTab === 'BANK' && (
          <BankTab
            bankQuestions={bankQuestions}
            bankCategories={bankCategories}
            bankSearch={bankSearch}
            setBankSearch={setBankSearch}
            selectedBankCategoryId={selectedBankCategoryId}
            setSelectedBankCategoryId={setSelectedBankCategoryId}
            bankPartFilter={bankPartFilter}
            setBankPartFilter={setBankPartFilter}
            bankBranchFilter={bankBranchFilter}
            setBankBranchFilter={setBankBranchFilter}
            bankDifficultyFilter={bankDifficultyFilter}
            setBankDifficultyFilter={setBankDifficultyFilter}
            bankSortBy={bankSortBy}
            setBankSortBy={setBankSortBy}
            bankPage={bankPage}
            setBankPage={setBankPage}
            BANK_PER_PAGE={BANK_PER_PAGE}
            setCategoryToEdit={setCategoryToEdit}
            setShowCategoryModal={setShowCategoryModal}
            setBankQuestionToEdit={setBankQuestionToEdit}
            setShowBankQuestionModal={setShowBankQuestionModal}
            setConfirmConfig={setConfirmConfig}
            fetchData={fetchData}
          />
        )}

        {/* TAB: QUESTION FEEDBACKS & DISPUTES */}
        {activeTab === 'FEEDBACKS' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Flag className="h-5 w-5 text-red-400" />
                <h3 className="text-lg font-bold text-white">DANH SÁCH PHẢN ÁNH CÂU HỎI TỪ HỌC SINH</h3>
              </div>

              {/* Filter */}
              <div className="flex items-center gap-2">
                {(['ALL', 'PENDING', 'ACCEPTED', 'REJECTED'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setFeedbackFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                      feedbackFilter === st
                        ? 'bg-red-600 border-red-500 text-white shadow-sm'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st === 'ALL'
                      ? `Tất cả (${feedbacks.length})`
                      : st === 'PENDING'
                      ? `Chờ xử lý (${feedbacks.filter((f) => f.status === 'PENDING').length})`
                      : st === 'ACCEPTED'
                      ? `Đã sửa & chấm lại (${feedbacks.filter((f) => f.status === 'ACCEPTED').length})`
                      : `Từ chối (${feedbacks.filter((f) => f.status === 'REJECTED').length})`}
                  </button>
                ))}
              </div>
            </div>

            {feedbacks.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-12 text-center text-slate-400 space-y-2">
                <Flag className="mx-auto h-8 w-8 text-slate-600" />
                <p className="font-semibold text-slate-300">Hiện chưa có phản ánh câu hỏi nào từ học sinh.</p>
                <p className="text-xs text-slate-500">
                  Khi học sinh phát hiện sai sót về đáp án hoặc đề bài và gửi phản ánh, thông tin sẽ xuất hiện tại đây để Thầy/Cô duyệt và tự động chấm lại điểm.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {feedbacks
                  .filter((f) => feedbackFilter === 'ALL' || f.status === feedbackFilter)
                  .map((fb) => (
                    <div
                      key={fb.id}
                      className={`rounded-2xl border bg-slate-950/70 p-5 space-y-4 transition-all ${
                        fb.status === 'PENDING'
                          ? 'border-amber-500/40 bg-amber-950/10'
                          : fb.status === 'ACCEPTED'
                          ? 'border-emerald-500/40 bg-emerald-950/10'
                          : 'border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                fb.status === 'PENDING'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : fb.status === 'ACCEPTED'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-red-500/20 text-red-300 border border-red-500/30'
                              }`}
                            >
                              {fb.status_display}
                            </span>
                            <span className="font-bold text-white text-sm">
                              {fb.exam_title} • Câu {fb.question_order_index} ({fb.question_part === 'PART_I' ? 'Phần I' : `Phần II ${fb.question_branch}`})
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">
                            Thí sinh: <strong className="text-slate-200">{fb.student_name}</strong> ({fb.student_class || 'Học sinh'}) • Gửi lúc: {new Date(fb.created_at).toLocaleString('vi-VN')}
                          </p>
                        </div>

                        <span className="rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-300">
                          Loại lỗi: <strong className="text-blue-400">{fb.feedback_type_display}</strong>
                        </span>
                      </div>

                      {/* Question content */}
                      <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-xs text-slate-300">
                        <span className="font-bold text-slate-400">Nội dung câu hỏi: </span>
                        {fb.question_content}
                      </div>

                      {/* Student argument & suggestion */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div className="md:col-span-2 p-3 rounded-xl bg-red-950/20 border border-red-900/40 text-red-200 space-y-1">
                          <span className="font-bold text-red-400">Học sinh phản ánh & giải thích:</span>
                          <p className="leading-relaxed">{fb.student_note}</p>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 space-y-1">
                          <span className="font-bold text-amber-400">Đáp án HS đề xuất:</span>
                          <p className="font-mono font-bold text-white text-sm">{fb.suggested_option || 'Không ghi rõ'}</p>
                        </div>
                      </div>

                      {/* Teacher Reply if any */}
                      {fb.teacher_reply && (
                        <div className="p-3 rounded-xl bg-indigo-950/20 border border-indigo-900/40 text-indigo-200 text-xs space-y-1">
                          <span className="font-bold text-indigo-400">Phản hồi của Giáo viên ({fb.reviewer_name || 'Giáo viên'}):</span>
                          <p className="leading-relaxed">{fb.teacher_reply}</p>
                        </div>
                      )}

                      {/* Action buttons */}
                      {fb.status === 'PENDING' && (
                        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-end gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingFeedback(fb);
                              setRejectReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20 transition-all cursor-pointer"
                          >
                            <XCircle className="h-4 w-4" />
                            <span>Từ chối</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setReviewingFeedback(fb)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 shadow-md shadow-emerald-600/30 transition-all"
                          >
                            <CheckCircle className="h-4 w-4" />
                            <span>Chấp Thuận & Sửa Đáp Án + Tự Động Chấm Lại</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: SUPER ADMIN - USER MANAGEMENT */}
        {isAdmin && activeTab === 'USERS' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-blue-400" />
                <h3 className="text-lg font-bold text-white">QUẢN LÝ NGƯỜI DÙNG TOÀN TRƯỜNG</h3>
              </div>
              <button
                onClick={() => setShowBulkImportModal(true)}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 transition-all shadow-md shadow-blue-600/30"
              >
                <UserPlus className="h-4 w-4" />
                <span>Nhập hàng loạt tài khoản</span>
              </button>
            </div>

            {/* Filter & Search */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-slate-800 bg-slate-950/60">
              <div className="relative flex-1 min-w-[220px]">
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Tìm theo tên, username, SBD, lớp..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 pl-9 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              </div>

              <div className="flex items-center gap-2 text-xs">
                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
                >
                  <option value="ALL">Tất cả vai trò</option>
                  <option value="STUDENT">Học sinh</option>
                  <option value="TEACHER">Giáo viên</option>
                  <option value="ADMIN">Super Admin</option>
                </select>

                <button
                  onClick={fetchData}
                  className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  Làm mới
                </button>
              </div>
            </div>

            {/* Users Table */}
            <div className="overflow-x-auto overflow-y-hidden rounded-2xl border border-slate-800 bg-slate-950/60 shadow-xl">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="border-b border-slate-800 bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5">Họ và tên</th>
                    <th className="px-4 py-3.5">Username / SBD</th>
                    <th className="px-4 py-3.5">Vai trò</th>
                    <th className="px-4 py-3.5">Lớp / Đội tuyển</th>
                    <th className="px-4 py-3.5">Trạng thái</th>
                    <th className="px-5 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {usersList
                    .filter((u) => {
                      const matchesSearch =
                        u.full_name.toLowerCase().includes(userSearch.toLowerCase()) ||
                        u.username.toLowerCase().includes(userSearch.toLowerCase()) ||
                        (u.student_id && u.student_id.toLowerCase().includes(userSearch.toLowerCase())) ||
                        (u.class_name && u.class_name.toLowerCase().includes(userSearch.toLowerCase()));
                      const matchesRole = userRoleFilter === 'ALL' || u.role === userRoleFilter;
                      return matchesSearch && matchesRole;
                    })
                    .map((u) => (
                      <tr key={u.id} className="hover:bg-slate-900/50">
                        <td className="px-5 py-4 font-semibold text-white">{u.full_name || u.username}</td>
                        <td className="px-4 py-4 font-mono text-slate-300">{u.username} {u.student_id ? `(${u.student_id})` : ''}</td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              u.role === 'ADMIN'
                                ? 'bg-amber-500/20 text-amber-300'
                                : u.role === 'TEACHER'
                                ? 'bg-blue-500/20 text-blue-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-slate-400">{u.class_name || '-'}</td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              u.status === 'ACTIVE'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : u.status === 'REJECTED'
                                ? 'bg-red-500/20 text-red-400'
                                : 'bg-amber-500/20 text-amber-400'
                            }`}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right space-x-2">
                          {u.role === 'STUDENT' && (
                            <button
                              onClick={() => setTrackingStudent({ id: u.id, name: u.full_name || u.username })}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-all"
                              title="Tra cứu các bài đã làm và chưa làm của học sinh"
                            >
                              <BarChart3 className="h-3 w-3" /> Tiến độ
                            </button>
                          )}

                          <button
                            onClick={() => setEditUserTarget(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-600/40 bg-blue-500/10 px-2.5 py-1.5 text-xs font-semibold text-blue-300 hover:bg-blue-500/20 transition-all"
                            title="Chỉnh sửa lớp học, họ tên, SBD"
                          >
                            <Edit3 className="h-3 w-3" /> Sửa thông tin
                          </button>

                          <button
                            onClick={() => setResetPasswordTargetUser(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-amber-300"
                            title="Đặt lại mật khẩu cho tài khoản này"
                          >
                            <KeyRound className="h-3 w-3" /> Đổi MK
                          </button>

                          {u.status !== 'ACTIVE' ? (
                            <button
                              onClick={() => handleToggleUserStatus(u, 'ACTIVE')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/80 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-600"
                            >
                              Kích hoạt
                            </button>
                          ) : (
                            <button
                              onClick={() => handleToggleUserStatus(u, 'REJECTED')}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/20"
                            >
                              Khóa
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 4: SUPER ADMIN - TEACHER APPROVAL */}
        {isAdmin && activeTab === 'TEACHERS' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-amber-400" />
                <h3 className="text-lg font-bold text-white">DUYỆT TÀI KHOẢN GIÁO VIÊN BỘ MÔN</h3>
              </div>
              <span className="text-xs text-amber-400 font-semibold">
                {pendingTeachers.length} tài khoản giáo viên
              </span>
            </div>

            {pendingTeachers.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-12 text-center text-xs text-slate-500">
                Không có tài khoản Giáo viên nào đang chờ phê duyệt.
              </div>
            ) : (
              <div className="overflow-x-auto overflow-y-hidden rounded-2xl border border-slate-800 bg-slate-950/60 shadow-xl">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="border-b border-slate-800 bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-5 py-3.5">Họ và tên</th>
                      <th className="px-4 py-3.5">Username / Email</th>
                      <th className="px-4 py-3.5">Số điện thoại</th>
                      <th className="px-4 py-3.5">Trạng thái</th>
                      <th className="px-5 py-3.5 text-right">Thao tác duyệt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {pendingTeachers.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-900/50">
                        <td className="px-5 py-4 font-semibold text-white">{t.full_name || t.username}</td>
                        <td className="px-4 py-4">{t.username} • {t.email || 'Không có email'}</td>
                        <td className="px-4 py-4 font-mono">{t.phone_number || '-'}</td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${
                              t.status === 'ACTIVE'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : t.status === 'REJECTED'
                                ? 'bg-red-500/20 text-red-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {t.status === 'ACTIVE' ? 'Đã duyệt' : t.status === 'REJECTED' ? 'Đã từ chối' : 'Chờ duyệt'}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right space-x-2">
                          <button
                            onClick={() => handleApproveTeacher(t.id, 'ACTIVE')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                          >
                            <CheckCircle className="h-3.5 w-3.5" /> Duyệt
                          </button>
                          <button
                            onClick={() => handleApproveTeacher(t.id, 'REJECTED')}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600/80 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Từ chối
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TAB 5: SUPER ADMIN - SYSTEM STATS & KPI */}
        {isAdmin && activeTab === 'STATS' && (
          <SystemStatsTab systemStats={systemStats} />
        )}
      <React.Suspense fallback={null}>
        {/* Docx Import Modal */}
        <DocxImportModal
          isOpen={showImportModal}
          onClose={() => setShowImportModal(false)}
          onSuccess={fetchData}
          initialFolderId={selectedFolderId || undefined}
        />

        {/* Create / Edit Exam Folder Modal */}
        <CreateFolderModal
          isOpen={showCreateFolderModal}
          onClose={() => {
            setShowCreateFolderModal(false);
            setFolderToEdit(null);
            setParentFolderIdForCreate(null);
          }}
          onSuccess={() => {
            fetchData();
            setShowCreateFolderModal(false);
            setFolderToEdit(null);
            setParentFolderIdForCreate(null);
          }}
          folderToEdit={folderToEdit}
          parentFolderId={parentFolderIdForCreate}
          existingFolders={folders}
        />

        {/* Move Exam to Folder Modal */}
        {movingExam && (
          <MoveExamModal
            isOpen={!!movingExam}
            onClose={() => setMovingExam(null)}
            onSuccess={() => {
              fetchData();
              setMovingExam(null);
            }}
            exam={movingExam}
            folders={folders}
          />
        )}

        {/* Assign Exam Modal */}
        {assigningExam && (
          <AssignExamModal
            exam={assigningExam}
            isOpen={!!assigningExam}
            onClose={() => setAssigningExam(null)}
            onAssigned={fetchData}
          />
        )}

        {/* Share Exam Modal */}
        {sharingExam && (
          <ShareExamModal
            exam={sharingExam}
            isOpen={!!sharingExam}
            onClose={() => setSharingExam(null)}
            onSuccess={fetchData}
          />
        )}

        {/* AI Settings Modal */}
        <AISettingsModal
          isOpen={showAISettingsModal}
          onClose={() => setShowAISettingsModal(false)}
        />

        {/* Two-Factor Authentication Modal */}
        <TwoFactorModal
          isOpen={showTwoFactorModal}
          onClose={() => setShowTwoFactorModal(false)}
          onSuccess={fetchData}
        />

        {/* Live Proctor Modal */}
        {liveProctorExamId !== null && (
          <LiveProctorModal
            examId={liveProctorExamId}
            onClose={() => {
              setLiveProctorExamId(null);
              fetchLiveActiveSessions(false);
            }}
          />
        )}


        {/* Bulk User Import Modal */}
        {showBulkImportModal && (
          <BulkUserImportModal
            onClose={() => setShowBulkImportModal(false)}
            onSuccess={fetchData}
            classRooms={classRooms}
            isAdmin={isAdmin}
            defaultSchool={user?.school || 'THPT Quất Lâm'}
            defaultProvince={user?.province || 'Tỉnh Ninh Bình'}
          />
        )}

        {/* Reset Password Modal */}
        {resetPasswordTargetUser && (
          <ResetPasswordModal
            targetUser={resetPasswordTargetUser}
            onClose={() => setResetPasswordTargetUser(null)}
            onSuccess={fetchData}
          />
        )}

        {/* Edit User Modal */}
        {editUserTarget && (
          <EditUserModal
            targetUser={editUserTarget}
            onClose={() => setEditUserTarget(null)}
            onSuccess={fetchData}
          />
        )}

        {/* Student Exam Tracking Modal */}
        {trackingStudent && (
          <React.Suspense fallback={null}>
            <StudentExamTrackingModal
              studentId={trackingStudent.id}
              studentNameHint={trackingStudent.name}
              onClose={() => setTrackingStudent(null)}
            />
          </React.Suspense>
        )}

        {/* Review Feedback & Auto-Regrade Modal */}
        {reviewingFeedback && (
          <ReviewFeedbackModal
            feedback={reviewingFeedback}
            onClose={() => setReviewingFeedback(null)}
            onSuccess={() => {
              setActionMsg(`Đã duyệt phản ánh câu ${reviewingFeedback.question_order_index}, cập nhật đáp án chuẩn và tự động tính lại điểm cho toàn bộ thí sinh!`);
              fetchData();
            }}
          />
        )}

        {/* Create / Edit Class Modal */}
        <CreateClassModal
          isOpen={showCreateClassModal}
          onClose={() => {
            setShowCreateClassModal(false);
            setClassToEdit(null);
          }}
          onSuccess={() => {
            fetchData();
            setShowCreateClassModal(false);
            setClassToEdit(null);
          }}
          classToEdit={classToEdit}
        />

        {/* Class Detail & Student Roster Management Modal */}
        {managingClass && (
          <ClassManagementModal
            classRoom={managingClass}
            isOpen={!!managingClass}
            onClose={() => setManagingClass(null)}
            onClassUpdated={fetchData}
          />
        )}
        
        {/* Question Bank Modals */}
        <CreateCategoryModal
          isOpen={showCategoryModal}
          categoryToEdit={categoryToEdit}
          onClose={() => {
            setShowCategoryModal(false);
            setCategoryToEdit(null);
          }}
          onSuccess={() => {
            fetchData();
            setShowCategoryModal(false);
            setCategoryToEdit(null);
          }}
        />

        <CreateBankQuestionModal
          isOpen={showBankQuestionModal}
          questionToEdit={bankQuestionToEdit}
          categories={bankCategories}
          onClose={() => {
            setShowBankQuestionModal(false);
            setBankQuestionToEdit(null);
          }}
          onSuccess={() => {
            fetchData();
            setShowBankQuestionModal(false);
            setBankQuestionToEdit(null);
          }}
        />

        {/* CA THI MODALS */}
        <CreateSittingModal
          isOpen={isCreateSittingModalOpen}
          onClose={() => {
            setIsCreateSittingModalOpen(false);
            setSittingToEdit(null);
          }}
          onCreated={() => {
            fetchData();
            setSittingToEdit(null);
          }}
          availableExams={exams}
          availableClasses={classRooms.map(c => c.name)}
          sittingToEdit={sittingToEdit}
        />

        {selectedSittingForResults && (
          <SittingResultsModal
            sitting={selectedSittingForResults}
            isOpen={true}
            onClose={() => setSelectedSittingForResults(null)}
          />
        )}

        <ConfirmModal 
          {...confirmConfig} 
          onCancel={() => setConfirmConfig(prev => ({...prev, isOpen: false}))} 
        />

        {rejectingFeedback && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-feedback-title"
          >
            <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 id="reject-feedback-title" className="text-sm font-bold text-white flex items-center gap-2">
                  <XCircle className="h-4 w-4 text-red-400" aria-hidden="true" />
                  Từ chối phản ánh của {rejectingFeedback.student_name}
                </h3>
                <button
                  type="button"
                  onClick={() => setRejectingFeedback(null)}
                  aria-label="Đóng"
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-1.5 text-xs">
                <label htmlFor="reject-reason-input" className="block font-semibold text-slate-300">
                  Lý do từ chối / Giải thích gửi học sinh (không bắt buộc):
                </label>
                <textarea
                  id="reject-reason-input"
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Ví dụ: Đáp án chính xác theo chuẩn thuật toán Python..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-slate-200 placeholder-slate-500 resize-none focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectingFeedback(null)}
                  disabled={isRejectingFeedback}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isRejectingFeedback}
                  onClick={handleConfirmRejectFeedback}
                  className="rounded-xl bg-red-600 hover:bg-red-500 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  {isRejectingFeedback ? 'Đang xử lý...' : 'Xác nhận từ chối'}
                </button>
              </div>
            </div>
          </div>
        )}
      </React.Suspense>
    </AppShell>
  );
};

// Inner component: Review Feedback Modal
interface ReviewFeedbackModalProps {
  feedback: QuestionFeedback;
  onClose: () => void;
  onSuccess: () => void;
}

const ReviewFeedbackModal: React.FC<ReviewFeedbackModalProps> = ({ feedback, onClose, onSuccess }) => {
  const [teacherReply, setTeacherReply] = useState<string>(
    feedback.suggested_option
      ? `Ghi nhận phản ánh chính xác từ học sinh. Đã điều chỉnh đáp án chuẩn thành: ${feedback.suggested_option}.`
      : 'Ghi nhận phản ánh chính xác từ học sinh. Đã điều chỉnh đáp án chuẩn và tự động tính lại điểm.'
  );
  const [selectedOptLabel, setSelectedOptLabel] = useState<string>(
    feedback.suggested_option?.toUpperCase().trim() || 'A'
  );
  const [part2Keys, setPart2Keys] = useState<Record<string, boolean>>({
    a: true,
    b: false,
    c: true,
    d: false,
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const handleApprove = async () => {
    setIsSubmitting(true);
    setErrorMsg('');

    try {
      // Find option ID if Part 1
      let payload: any = {
        status: 'ACCEPTED',
        teacher_reply: teacherReply,
        auto_regrade: true,
      };

      if (feedback.question_part === 'PART_I') {
        // Will send suggested_option label to backend review or target option
        payload.target_option_label = selectedOptLabel;
      } else {
        payload.part2_correct_keys = part2Keys;
      }

      await examsApi.reviewQuestionFeedback(feedback.id, payload);
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Có lỗi xảy ra khi phê duyệt phản ánh.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="w-full max-w-lg rounded-3xl border border-slate-700 bg-slate-900 p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30">
              <CheckCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">
                Duyệt Phản Ánh & Sửa Đáp Án
              </h3>
              <p className="text-xs text-slate-400">
                Câu {feedback.question_order_index} ({feedback.question_part}) • {feedback.exam_title}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-950/60 border border-red-800 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-300 space-y-1">
          <p><strong className="text-slate-400">Học sinh phản ánh:</strong> {feedback.student_name} ({feedback.student_class})</p>
          <p><strong className="text-slate-400">Lý do/Phân tích:</strong> {feedback.student_note}</p>
          {feedback.suggested_option && (
            <p><strong className="text-amber-400">Đáp án HS đề xuất:</strong> <span className="font-bold text-white font-mono">{feedback.suggested_option}</span></p>
          )}
        </div>

        <div className="space-y-3.5 text-xs">
          {feedback.question_part === 'PART_I' ? (
            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">
                Chọn đáp án đúng CHÍNH XÁC (Sau khi sửa):
              </label>
              <div className="grid grid-cols-4 gap-2">
                {['A', 'B', 'C', 'D'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSelectedOptLabel(opt)}
                    className={`py-2 rounded-xl font-bold font-mono text-sm border transition-all ${
                      selectedOptLabel === opt
                        ? 'border-emerald-500 bg-emerald-600/30 text-emerald-300 shadow-sm'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Phương án {opt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">
                Cập nhật đáp án Đúng / Sai cho 4 ý a, b, c, d:
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['a', 'b', 'c', 'd'] as const).map((key) => (
                  <div key={key} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                    <span className="font-bold font-mono uppercase text-slate-300">Ý {key}:</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPart2Keys((prev) => ({ ...prev, [key]: true }))}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                          part2Keys[key]
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-900 text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        Đúng
                      </button>
                      <button
                        type="button"
                        onClick={() => setPart2Keys((prev) => ({ ...prev, [key]: false }))}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                          !part2Keys[key]
                            ? 'bg-red-600 text-white'
                            : 'bg-slate-900 text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        Sai
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Lời nhắn gửi học sinh / Ghi chú của giáo viên:
            </label>
            <textarea
              rows={3}
              value={teacherReply}
              onChange={(e) => setTeacherReply(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none resize-none leading-relaxed"
            />
          </div>

          <div className="p-3 rounded-xl bg-blue-950/30 border border-blue-800/40 text-blue-300 text-xs leading-relaxed flex items-start gap-2">
            <Info className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Cơ chế tự động:</strong> Khi bấm duyệt, hệ thống sẽ sửa đáp án câu hỏi trong đề, tự động quét lại toàn bộ bài thi đã nộp của tất cả học sinh, tính lại điểm theo ma trận Bộ GD&amp;ĐT và cập nhật ngay lập tức.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleApprove}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-500 shadow-lg shadow-emerald-600/30 transition-all disabled:opacity-50"
            >
              <CheckCircle className="h-4 w-4" />
              <span>{isSubmitting ? 'Đang chấm lại điểm...' : 'Xác Nhận Sửa & Chấm Lại'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};


