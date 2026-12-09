import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  History,
  Activity,
  BookOpen,
  User,
  Menu,
  X,
  Bell,
  LogOut,
  ChevronRight,
  ChevronLeft,
  Palette,
  Sun,
  Moon,
} from 'lucide-react';
import { UserAccount } from '../../types';
import { ToastMessage } from '../teacher/TeacherLayout';
import { DesignStudioWidget } from '../ui/DesignStudioWidget';
import { LearnovaMark } from '../common/LearnovaLogo';
import { AppFooter } from '../ui/AppFooter';
import { Avatar } from '../ui/Avatar';
import { useTheme } from '../../context/ThemeContext';

export type AdminNavigationPage =
  | 'dashboard'
  | 'users'
  | 'user_details'
  | 'roles'
  | 'audit'
  | 'health'
  | 'oversight'
  | 'profile'
  | 'access_denied';

interface BreadcrumbItem {
  label: string;
  page?: AdminNavigationPage;
  params?: Record<string, string>;
}

interface AdminLayoutProps {
  currentPage: AdminNavigationPage;
  onNavigate: (page: AdminNavigationPage, params?: Record<string, string>) => void;
  currentAdmin: UserAccount;
  toasts: ToastMessage[];
  onDismissToast: (id: string) => void;
  onSwitchPortal?: (portal: 'student' | 'teacher') => void;
  onSignOut: () => void;
  breadcrumbs?: BreadcrumbItem[];
  children?: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  currentPage,
  onNavigate,
  currentAdmin,
  toasts = [],
  onDismissToast,
  onSignOut,
  breadcrumbs = [],
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [designStudioOpen, setDesignStudioOpen] = useState(false);
  const { actualTheme, setTheme } = useTheme();
  const isDark = actualTheme === 'dark';

  const toggleTheme = () => {
    setTheme(isDark ? 'light' : 'dark');
  };

  const navItems = [
    {
      id: 'dashboard' as AdminNavigationPage,
      label: 'Dashboard',
      icon: LayoutDashboard,
      activeMatches: ['dashboard'],
    },
    {
      id: 'users' as AdminNavigationPage,
      label: 'User Management',
      icon: Users,
      activeMatches: ['users', 'user_details'],
    },
    {
      id: 'roles' as AdminNavigationPage,
      label: 'Roles & Access',
      icon: ShieldCheck,
      activeMatches: ['roles'],
    },
    {
      id: 'audit' as AdminNavigationPage,
      label: 'Security Audit Log',
      icon: History,
      activeMatches: ['audit'],
    },
    {
      id: 'health' as AdminNavigationPage,
      label: 'System Health',
      icon: Activity,
      activeMatches: ['health'],
    },
    {
      id: 'oversight' as AdminNavigationPage,
      label: 'Course Oversight',
      icon: BookOpen,
      activeMatches: ['oversight'],
      badge: 'Read-only',
    },
    {
      id: 'profile' as AdminNavigationPage,
      label: 'Profile',
      icon: User,
      activeMatches: ['profile'],
    },
  ];

  const handleNavClick = (page: AdminNavigationPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const adminInitials = currentAdmin.name
    ? currentAdmin.name.slice(0, 2).toUpperCase()
    : 'AD';

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0F1218] text-[#1F2937] dark:text-[#F3F4F6] flex">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Desktop & Mobile Sidebar (Unified with Student Portal design) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 bg-white dark:bg-[#181C24] border-r border-[#D9DEE7] dark:border-[#2D3545] flex flex-col justify-between transition-all duration-300 ease-in-out lg:translate-x-0 w-64 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } ${sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64'}`}
      >
        {/* Desktop Collapse Toggle Straddling Right Border */}
        <button
          type="button"
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="hidden lg:flex absolute -right-3 top-5 z-50 w-6 h-6 items-center justify-center rounded-full bg-white dark:bg-[#181C24] border border-[#D9DEE7] dark:border-[#2D3545] text-gray-500 hover:text-indigo-600 dark:text-gray-400 dark:hover:text-indigo-300 hover:border-indigo-300 dark:hover:border-indigo-700 shadow-xs hover:shadow-sm transition cursor-pointer"
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5" />
          )}
        </button>

        <div className="overflow-y-auto">
          {/* Brand Header */}
          <div
            className={`h-16 border-b border-[#D9DEE7] dark:border-[#2D3545] flex items-center transition-all duration-200 ${
              sidebarCollapsed ? 'justify-between px-4 lg:justify-center lg:px-0' : 'justify-between px-4'
            }`}
          >
            <div
              onClick={() => onNavigate('dashboard')}
              className="flex items-center gap-2.5 overflow-hidden cursor-pointer group"
              title="Learnova Admin Portal"
            >
              <div
                className={`flex items-center justify-center rounded-xl shrink-0 bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100/80 dark:border-indigo-900/50 transition-all ${
                  sidebarCollapsed ? 'w-10 h-10' : 'w-9 h-9'
                }`}
              >
                <LearnovaMark
                  variant="auto"
                  className="w-7 h-7 transition-transform group-hover:scale-105"
                />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <span className="font-bold text-base text-gray-900 dark:text-white tracking-tight block truncate">
                    Learnova
                  </span>
                  <span className="block text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                    Admin Portal
                  </span>
                </div>
              )}
            </div>

            {/* Mobile Close Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded"
              aria-label="Close sidebar menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1" aria-label="Administrator primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.activeMatches.includes(currentPage);

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`w-full group relative flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-[#E8EEFF] dark:bg-indigo-950/40 text-[#2646B8] dark:text-indigo-300 font-semibold shadow-2xs'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:translate-x-0.5'
                  } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                >
                  {isActive && <span className="nav-indicator-pill" aria-hidden="true" />}
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isActive
                          ? 'text-[#2646B8] dark:text-indigo-400'
                          : 'text-gray-500 dark:text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white'
                      }`}
                    />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </div>
                  {!sidebarCollapsed && item.badge && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 ml-1 shrink-0">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Live System Health Badge (Visible when expanded) */}
          {!sidebarCollapsed && (
            <div className="mx-3 my-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/40 flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                100% Operational
              </span>
            </div>
          )}
        </div>

        {/* Sidebar Footer: Profile Quick Menu */}
        <div className="p-3 border-t border-[#D9DEE7] dark:border-[#2D3545] space-y-2">
          <div
            className={`p-2.5 rounded-xl bg-gray-50/70 dark:bg-[#1C212B] border border-gray-200 dark:border-gray-800 flex items-center justify-between ${
              sidebarCollapsed ? 'justify-center p-1.5' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => handleNavClick('profile')}
              className={`flex items-center gap-2.5 min-w-0 text-left hover:opacity-80 transition cursor-pointer ${
                sidebarCollapsed ? 'justify-center' : ''
              }`}
              title="View profile and security settings"
            >
              <div className="relative">
                <Avatar
                  src={currentAdmin.avatar}
                  name={currentAdmin.name}
                  fallbackText={adminInitials}
                  className="w-8 h-8 rounded-full bg-indigo-600 text-white font-bold text-xs shrink-0 shadow-xs"
                />
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#181C24]" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                    {currentAdmin.name}
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                    {currentAdmin.department || 'System Admin'}
                  </p>
                </div>
              )}
            </button>

            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={onSignOut}
                className="p-1 text-gray-400 hover:text-rose-600 dark:hover:text-rose-400 rounded transition cursor-pointer"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={`flex-1 min-w-0 transition-all duration-300 ease-in-out flex flex-col min-h-screen ${
          sidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-64'
        }`}
      >
        {/* Global Admin Header (Unified with Student Portal design) */}
        <header className="sticky top-0 z-30 h-16 frosted-header px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-gray-600 dark:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
              aria-label="Open sidebar navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Breadcrumb Path */}
            <nav className="flex items-center text-xs sm:text-sm text-gray-500 dark:text-gray-400 truncate" aria-label="Breadcrumb">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="hover:text-indigo-600 dark:hover:text-indigo-400 font-medium"
              >
                Governance
              </button>
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={idx}>
                  <ChevronRight className="w-3.5 h-3.5 mx-1 text-gray-400 shrink-0" />
                  {crumb.page ? (
                    <button
                      type="button"
                      onClick={() => onNavigate(crumb.page!, crumb.params)}
                      className="hover:text-indigo-600 dark:hover:text-indigo-400 truncate"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span className="font-semibold text-gray-800 dark:text-gray-200 truncate">
                      {crumb.label}
                    </span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          {/* Right: Consolidated Command Dock (Health Pill, Notifications, Theme, Design Studio, Profile) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Live Operational Health Status Dot */}
            <button
              type="button"
              onClick={() => onNavigate('health')}
              className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition cursor-pointer"
              title="View system telemetry"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Operational</span>
            </button>

            {/* Utility Capsule Dock */}
            <div className="command-dock">
              {/* Notifications Popover Toggle */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifications(!showNotifications);
                    setShowProfileMenu(false);
                  }}
                  className="p-1.5 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white rounded-full hover:bg-white dark:hover:bg-gray-800 relative transition cursor-pointer"
                  aria-label="Notifications"
                  aria-expanded={showNotifications}
                >
                  <Bell className="w-4 h-4" />
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-indigo-600 ring-2 ring-white dark:ring-[#181C24]" />
                </button>

                {showNotifications && (
                  <div className="absolute right-0 mt-2 w-72 bg-white dark:bg-[#181C24] border border-[#D9DEE7] dark:border-[#2D3545] rounded-2xl shadow-xl p-3 z-50 text-xs">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-gray-100 dark:border-gray-800 font-bold text-gray-900 dark:text-white">
                      <span>Notifications</span>
                      <span className="text-[10px] text-indigo-600 font-medium">2 active</span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50">
                        <p className="font-semibold text-emerald-900 dark:text-emerald-200">Services Healthy</p>
                        <p className="text-[11px] text-gray-600 dark:text-gray-300">FastAPI, DB & Outbox 100% operational</p>
                      </div>
                      <div className="p-2 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-700">
                        <p className="font-semibold text-gray-800 dark:text-gray-200">Security Audit Stream</p>
                        <p className="text-[11px] text-gray-600 dark:text-gray-300">RBAC and session events synchronized</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Dark/Light Theme Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                className="p-1.5 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white rounded-full hover:bg-white dark:hover:bg-gray-800 transition cursor-pointer"
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                title="Toggle appearance mode"
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Design Studio Trigger */}
              <button
                type="button"
                data-design-studio-trigger="true"
                onClick={() => setDesignStudioOpen((prev) => !prev)}
                className={`p-1.5 rounded-full transition cursor-pointer ${
                  designStudioOpen
                    ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-white dark:hover:bg-gray-800'
                }`}
                aria-label="Toggle Design Studio"
                aria-expanded={designStudioOpen}
                aria-controls="design-studio-dialog"
                title="Design Studio (Palettes & Fonts)"
              >
                <Palette className="w-4 h-4 text-indigo-600 dark:text-indigo-400 pointer-events-none" />
              </button>

              <div className="w-px h-4 bg-gray-200 dark:bg-gray-700 mx-0.5" />

              {/* Profile Avatar Menu (Top-Right Section matching Student Portal) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(!showProfileMenu);
                    setShowNotifications(false);
                  }}
                  className="w-7 h-7 rounded-full flex items-center justify-center ring-1 ring-transparent hover:ring-indigo-400 transition cursor-pointer"
                  aria-label="User menu"
                >
                  <Avatar
                    src={currentAdmin.avatar}
                    name={currentAdmin.name}
                    fallbackText={adminInitials}
                    className="w-8 h-8 rounded-full bg-indigo-600 text-white font-bold text-xs"
                  />
                </button>

                {showProfileMenu && (
                  <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-[#181C24] border border-[#D9DEE7] dark:border-[#2D3545] rounded-xl shadow-xl py-1 z-50 text-xs">
                    <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-800">
                      <p className="font-bold text-gray-900 dark:text-white truncate">{currentAdmin.name}</p>
                      <p className="text-gray-500 truncate">{currentAdmin.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        onNavigate('profile');
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-2 cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5 text-gray-500" />
                      <span>Profile & Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        onNavigate('audit');
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-2 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Security Audit Log</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        onSignOut();
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 flex items-center gap-2 border-t border-gray-100 dark:border-gray-800 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 text-rose-500" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Global Toast Alerts */}
        {toasts.length > 0 && (
          <div className="fixed bottom-5 right-5 z-50 space-y-2 max-w-sm w-full pointer-events-none">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                role="status"
                className={`p-3.5 rounded-xl shadow-lg border text-sm font-medium flex items-center justify-between gap-3 pointer-events-auto transition-all ${
                  toast.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
                    : toast.type === 'error'
                    ? 'bg-rose-50 dark:bg-rose-950/90 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
                    : 'bg-blue-50 dark:bg-blue-950/90 border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-100'
                }`}
              >
                <span>{toast.message}</span>
                <button
                  type="button"
                  onClick={() => onDismissToast(toast.id)}
                  className="opacity-60 hover:opacity-100 cursor-pointer"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Page Content Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          <div className="view-enter-animation min-w-0">
            {children}
          </div>
        </main>

        {/* Quiet Studio-Grade Utility Footer */}
        <AppFooter onOpenDesignStudio={() => setDesignStudioOpen(true)} />
      </div>

      {/* Design Studio Customizer Widget */}
      <DesignStudioWidget
        isOpen={designStudioOpen}
        onClose={() => setDesignStudioOpen(false)}
        onToggle={() => setDesignStudioOpen((prev) => !prev)}
      />
    </div>
  );
};
