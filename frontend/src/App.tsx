import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { Toaster } from 'sonner';
import { Clock, ShieldBan } from 'lucide-react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { CommandPalette } from './components/common/CommandPalette';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazyWithRetry } from './utils/lazyWithRetry';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 60 * 1000,
      retry: 1,
    },
  },
});

// Lazy load all pages for optimal code splitting & lightning-fast initial load
const Home = lazyWithRetry(() => import('./pages/Home').then(m => ({ default: m.Home })));
const Login = lazyWithRetry(() => import('./pages/Login').then(m => ({ default: m.Login })));
const Register = lazyWithRetry(() => import('./pages/Register').then(m => ({ default: m.Register })));
const StudentDashboard = lazyWithRetry(() => import('./pages/StudentDashboard').then(m => ({ default: m.StudentDashboard })));
const ExamRoom = lazyWithRetry(() => import('./pages/ExamRoom').then(m => ({ default: m.ExamRoom })));
const ExamResult = lazyWithRetry(() => import('./pages/ExamResult').then(m => ({ default: m.ExamResult })));
const ExamReport = lazyWithRetry(() => import('./pages/ExamReport').then(m => ({ default: m.ExamReport })));
const TeacherDashboard = lazyWithRetry(() => import('./pages/TeacherDashboard').then(m => ({ default: m.TeacherDashboard })));
const ExamCreator = lazyWithRetry(() => import('./pages/ExamCreator').then(m => ({ default: m.ExamCreator })));
const CodePlayground = lazyWithRetry(() => import('./pages/CodePlayground').then(m => ({ default: m.CodePlayground })));
const ChangePassword = lazyWithRetry(() => import('./pages/ChangePassword').then(m => ({ default: m.ChangePassword })));
const QuestionBank = lazyWithRetry(() => import('./pages/QuestionBank').then(m => ({ default: m.QuestionBank })));
const AutoExamGenerator = lazyWithRetry(() => import('./pages/AutoExamGenerator').then(m => ({ default: m.AutoExamGenerator })));
const Forbidden = lazyWithRetry(() => import('./pages/Forbidden').then(m => ({ default: m.Forbidden })));
const NotFound = lazyWithRetry(() => import('./pages/NotFound').then(m => ({ default: m.NotFound })));

const PageLoadingSpinner: React.FC = () => (
  <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-slate-300">
    <div className="inline-block h-10 w-10 animate-spin rounded-full border-4 border-solid border-blue-500 border-r-transparent mb-4"></div>
    <p className="text-sm text-slate-400 font-medium">Đang tải trang...</p>
  </div>
);

const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  allowedRoles?: Array<'ADMIN' | 'TEACHER' | 'STUDENT'>;
}> = ({ children, allowedRoles }) => {
  const { user, isLoading, logout } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-300">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-blue-500 border-r-transparent"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  {/* F2: Kiểm tra trạng thái tài khoản PENDING/REJECTED */}
  if (user.status === 'PENDING') {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-center p-8">
        <div className="bg-slate-800 rounded-2xl p-8 max-w-md border border-amber-500/30">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Clock className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-amber-400 mb-3">Tài khoản đang chờ phê duyệt</h2>
          <p className="text-slate-300 mb-6">
            Tài khoản Giáo viên của bạn đang chờ Super Admin phê duyệt. Vui lòng thử lại sau.
          </p>
          <button
            onClick={() => { logout(); window.location.href = '/login'; }}
            className="px-6 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-medium transition-all"
          >
            Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  if (user.status === 'REJECTED') {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-center p-8">
        <div className="bg-slate-800 rounded-2xl p-8 max-w-md border border-red-500/30">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
            <ShieldBan className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-red-400 mb-3">Tài khoản bị từ chối</h2>
          <p className="text-slate-300 mb-6">
            Tài khoản của bạn đã bị từ chối truy cập. Vui lòng liên hệ Admin để biết thêm chi tiết.
          </p>
          <button
            onClick={() => { logout(); window.location.href = '/login'; }}
            className="px-6 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-medium transition-all"
          >
            Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={user.role === 'STUDENT' ? '/dashboard' : '/teacher'} replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
        <BrowserRouter>
          <CommandPalette />
          <ErrorBoundary>
            <Suspense fallback={<PageLoadingSpinner />}>
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />

                {/* Code Playground - Only for logged-in Users (Student, Teacher, Admin) */}
                <Route
                  path="/playground"
                  element={
                    <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN', 'TEACHER']}>
                      <CodePlayground />
                    </ProtectedRoute>
                  }
                />

                {/* Account Settings / Change Password / Profile */}
                <Route
                  path="/change-password"
                  element={
                    <ProtectedRoute>
                      <ChangePassword />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ChangePassword />
                    </ProtectedRoute>
                  }
                />

                {/* Student Dashboard */}
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN', 'TEACHER']}>
                      <StudentDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/exam/:examId"
                  element={
                    <ProtectedRoute>
                      <ExamRoom />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/result/:sessionId"
                  element={
                    <ProtectedRoute>
                      <ExamResult />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/report-exam/:examId"
                  element={
                    <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                      <ExamReport />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/playground"
                  element={
                    <ProtectedRoute>
                      <CodePlayground />
                    </ProtectedRoute>
                  }
                />

                {/* 403 Forbidden */}
                <Route path="/forbidden" element={<Forbidden />} />

                {/* Teacher / Admin Routes */}
                <Route
                  path="/teacher"
                  element={
                    <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                      <TeacherDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/teacher/question-bank"
                  element={
                    <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                      <QuestionBank />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/teacher/auto-generate"
                  element={
                    <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                      <AutoExamGenerator />
                    </ProtectedRoute>
                  }
                />

                {/* Exam Creator */}
                <Route
                  path="/teacher/create-exam"
                  element={
                    <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                      <ExamCreator />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/exam-creator"
                  element={
                    <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                      <ExamCreator />
                    </ProtectedRoute>
                  }
                />

                {/* 404 — Trang không tồn tại */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </BrowserRouter>
        </AuthProvider>
        <ThemedToaster />
      </ThemeProvider>
    </QueryClientProvider>
  );
};

const ThemedToaster: React.FC = () => {
  const { isDarkMode } = useTheme();
  return <Toaster position="top-right" richColors theme={isDarkMode ? 'dark' : 'light'} />;
};

export default App;
