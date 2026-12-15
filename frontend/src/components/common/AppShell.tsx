import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Command, LogOut, Menu, X } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '../../context/AuthContext';

export interface AppShellSidebarItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: string | number;
  active?: boolean;
  onClick: () => void;
  tone?: 'default' | 'indigo' | 'amber' | 'emerald' | 'blue' | 'cyan';
}

export interface AppShellSidebarGroup {
  title: string;
  items: AppShellSidebarItem[];
}

interface AppShellProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  backTo?: string;
  backLabel?: string;
  headerActions?: React.ReactNode;
  sidebarGroups?: AppShellSidebarGroup[];
  sidebarFooter?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const AppShell: React.FC<AppShellProps> = ({
  title,
  subtitle,
  icon,
  backTo = '/',
  backLabel = 'Trang chủ',
  headerActions,
  sidebarGroups,
  sidebarFooter,
  children,
  maxWidthClass = 'max-w-[1440px]',
}) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const hasSidebar = Boolean(sidebarGroups && sidebarGroups.length > 0);

  const openCommandPalette = () => {
    window.dispatchEvent(new CustomEvent('open-command-palette'));
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between gap-4">
      <div className="space-y-5">
        {sidebarGroups?.map((group) => (
          <div key={group.title} className="space-y-1.5">
            <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {group.title}
            </p>
            <nav className="space-y-1" aria-label={group.title}>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.onClick();
                    setMobileMenuOpen(false);
                  }}
                  aria-current={item.active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    item.active
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge !== 0 && item.badge !== '' && (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        item.active
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-800 text-slate-300 border border-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </div>
        ))}
      </div>
      {sidebarFooter && <div className="pt-4 border-t border-slate-800">{sidebarFooter}</div>}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-900/95 backdrop-blur-md">
        <div className={`mx-auto flex ${maxWidthClass} items-center justify-between gap-3 px-4 py-3`}>
          <div className="flex items-center gap-2.5 min-w-0">
            {hasSidebar && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Mở menu điều hướng"
                className="lg:hidden flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 p-2 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate(backTo)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer shrink-0"
              title={`Quay về ${backLabel}`}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{backLabel}</span>
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              {icon && (
                <div className="hidden sm:flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400">
                  {icon}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="font-bold text-sm sm:text-base text-white truncate">{title}</h1>
                {subtitle && (
                  <p className="text-[11px] text-slate-400 truncate hidden sm:block">{subtitle}</p>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {headerActions}

            <button
              type="button"
              onClick={openCommandPalette}
              title="Mở bảng điều hướng nhanh (Ctrl + K)"
              aria-label="Mở bảng điều hướng nhanh (Ctrl + K)"
              className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:border-slate-700 hover:text-white transition-colors cursor-pointer"
            >
              <Command className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono text-[11px]">Ctrl K</span>
            </button>

            <ThemeToggle />

            {user && (
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
                aria-label="Đăng xuất"
                title="Đăng xuất"
                className="flex items-center gap-1.5 rounded-xl border border-red-900/40 bg-red-950/30 px-3 py-2 text-xs font-semibold text-red-400 hover:bg-red-900/40 transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Đăng xuất</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Sidebar Drawer */}
      {hasSidebar && mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/60 backdrop-blur-sm flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng"
        >
          <div className="w-72 max-w-[85vw] bg-slate-900 border-r border-slate-800 p-4 flex flex-col h-full overflow-y-auto">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
              <span className="text-sm font-bold text-white">Điều hướng quản lý</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Đóng menu"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderSidebarContent()}
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Layout */}
      <div className={`flex-1 mx-auto w-full ${maxWidthClass} px-4 py-6 ${hasSidebar ? 'flex gap-6 items-start' : ''}`}>
        {hasSidebar && (
          <aside className="hidden lg:block w-64 shrink-0 sticky top-20 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 shadow-sm max-h-[calc(100vh-6rem)] overflow-y-auto custom-scrollbar">
            {renderSidebarContent()}
          </aside>
        )}
        <main className="flex-1 min-w-0 space-y-6">{children}</main>
      </div>
    </div>
  );
};
