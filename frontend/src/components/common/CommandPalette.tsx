import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command } from 'cmdk';
import {
  Search,
  Home,
  FileText,
  KeyRound,
  User,
  Terminal,
  PlusCircle,
  Database,
  Sun,
  Moon,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

export const CommandPalette: React.FC = () => {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();

  // Toggle the menu when ⌘K / Ctrl+K is pressed or triggered via header button
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const handleOpenEvent = () => setOpen(true);

    document.addEventListener('keydown', down);
    window.addEventListener('open-command-palette', handleOpenEvent);
    return () => {
      document.removeEventListener('keydown', down);
      window.removeEventListener('open-command-palette', handleOpenEvent);
    };
  }, []);

  if (!open) return null;

  const isTeacherOrAdmin = user?.role === 'TEACHER' || user?.role === 'ADMIN';
  const itemClass =
    'flex items-center gap-2.5 px-3 py-2.5 rounded-xl cursor-pointer text-slate-300 hover:bg-slate-800 hover:text-white data-[selected=true]:bg-blue-600/20 data-[selected=true]:text-blue-300 transition-colors text-sm';

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bảng điều hướng nhanh"
    >
      <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <Command label="Global Command Menu" shouldFilter={true}>
          <div className="flex items-center border-b border-slate-800 px-3">
            <Search className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
            <Command.Input
              autoFocus
              placeholder="Tìm trang, công cụ hoặc thao tác nhanh..."
              className="flex-1 bg-transparent text-slate-200 px-3 py-4 outline-none placeholder:text-slate-500 text-sm"
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setOpen(false);
                }
              }}
            />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng bảng lệnh"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <Command.List className="max-h-[340px] overflow-y-auto p-2 custom-scrollbar">
            <Command.Empty className="py-6 text-center text-sm text-slate-500">
              Không tìm thấy kết quả phù hợp.
            </Command.Empty>

            <Command.Group
              heading="Điều hướng"
              className="px-2 py-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider"
            >
              <Command.Item
                onSelect={() => {
                  setOpen(false);
                  navigate('/');
                }}
                className={`${itemClass} mt-1`}
              >
                <Home className="w-4 h-4 shrink-0" aria-hidden="true" /> Trang chủ
              </Command.Item>

              {isTeacherOrAdmin ? (
                <>
                  <Command.Item
                    onSelect={() => {
                      setOpen(false);
                      navigate('/teacher');
                    }}
                    className={itemClass}
                  >
                    <FileText className="w-4 h-4 shrink-0" aria-hidden="true" /> Bảng điều khiển Giáo viên
                  </Command.Item>
                  <Command.Item
                    onSelect={() => {
                      setOpen(false);
                      navigate('/teacher/create-exam');
                    }}
                    className={itemClass}
                  >
                    <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" /> Tạo &amp; Xuất bản đề thi
                  </Command.Item>
                  <Command.Item
                    onSelect={() => {
                      setOpen(false);
                      navigate('/teacher/question-bank');
                    }}
                    className={itemClass}
                  >
                    <Database className="w-4 h-4 shrink-0" aria-hidden="true" /> Ngân hàng câu hỏi
                  </Command.Item>
                </>
              ) : (
                <Command.Item
                  onSelect={() => {
                    setOpen(false);
                    navigate('/dashboard');
                  }}
                  className={itemClass}
                >
                  <FileText className="w-4 h-4 shrink-0" aria-hidden="true" /> Bảng điều khiển Học sinh
                </Command.Item>
              )}

              <Command.Item
                onSelect={() => {
                  setOpen(false);
                  navigate('/playground');
                }}
                className={itemClass}
              >
                <Terminal className="w-4 h-4 shrink-0" aria-hidden="true" /> Phòng Thực hành Code &amp; SQL
              </Command.Item>
            </Command.Group>

            <Command.Group
              heading="Tài khoản &amp; Giao diện"
              className="px-2 py-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider mt-2"
            >
              {user && (
                <>
                  <Command.Item
                    onSelect={() => {
                      setOpen(false);
                      navigate('/profile');
                    }}
                    className={`${itemClass} mt-1`}
                  >
                    <User className="w-4 h-4 shrink-0" aria-hidden="true" /> Hồ sơ &amp; Bảo mật 2FA
                  </Command.Item>
                  <Command.Item
                    onSelect={() => {
                      setOpen(false);
                      navigate('/change-password');
                    }}
                    className={itemClass}
                  >
                    <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" /> Đổi mật khẩu
                  </Command.Item>
                </>
              )}
              <Command.Item
                onSelect={() => {
                  toggleTheme();
                  setOpen(false);
                }}
                className={itemClass}
              >
                {isDarkMode ? (
                  <>
                    <Sun className="w-4 h-4 shrink-0 text-amber-400" aria-hidden="true" />
                    Chuyển sang Giao diện Sáng (Light Mode)
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 shrink-0 text-blue-400" aria-hidden="true" />
                    Chuyển sang Giao diện Tối (Dark Mode)
                  </>
                )}
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
      <div className="absolute inset-0 z-[-1]" onClick={() => setOpen(false)} />
    </div>
  );
};
