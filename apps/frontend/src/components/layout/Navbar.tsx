import React, { useState } from 'react';
import {
  Ticket,
  QrCode,
  BarChart3,
  Globe,
  Radio,
  User,
  LogOut,
  ChevronDown,
  Menu,
  X,
} from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useAuthStore, type UserRole } from '../../stores/authStore';

export type ActiveTab = 'attendee' | 'gate' | 'organizer';

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenLoginModal: () => void;
  isLiveBackend: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  onOpenLoginModal,
  isLiveBackend,
}) => {
  const { t, locale, toggleLocale } = useI18nStore();
  const { user, isAuthenticated, logout, loginAsPreset } = useAuthStore();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const navItems = [
    {
      id: 'attendee' as ActiveTab,
      label: t.nav.catalog,
      icon: Ticket,
      badge: t.nav.badgeQr,
    },
    {
      id: 'gate' as ActiveTab,
      label: t.nav.gateCheckIn,
      icon: QrCode,
      badge: t.nav.badgeStaff,
    },
    {
      id: 'organizer' as ActiveTab,
      label: t.nav.organizerDashboard,
      icon: BarChart3,
      badge: t.nav.badgeLive,
    },
  ];

  const handleRoleQuickSelect = (role: UserRole) => {
    loginAsPreset(role);
    setIsUserMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-800 bg-slate-950/85 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Academic Badge */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-100 tracking-tight text-base sm:text-lg">
                  EventPass<span className="text-emerald-400">.io</span>
                </span>
                <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  {t.common.courseBadge}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                {t.common.subtitle}
              </p>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden lg:flex items-center space-x-1 bg-slate-900/80 p-1.5 rounded-xl border border-slate-800">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Backend Indicator, Language, Profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Live Backend Indicator Badge */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-medium border ${
                isLiveBackend
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
              }`}
              title={isLiveBackend ? t.common.liveBackendTooltip : t.common.demoModeTooltip}
            >
              <Radio className={`w-3 h-3 ${isLiveBackend ? 'animate-pulse text-emerald-400' : 'text-amber-400'}`} />
              <span>{isLiveBackend ? t.common.liveBackend : t.common.demoMode}</span>
            </div>

            {/* Custom Multilingual Switcher (ES / EN - Zero External APIs) */}
            <button
              onClick={toggleLocale}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs font-semibold text-slate-200 transition-colors"
              title={t.common.switchLanguage}
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>{locale === 'es' ? 'ES' : 'EN'}</span>
            </button>

            {/* User Session / Quick Demo Roles */}
            {isAuthenticated ? (
              <div className="relative">
                <button
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                  className="flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition-all"
                >
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      className="w-6 h-6 rounded-full object-cover border border-emerald-500/40"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-emerald-700 flex items-center justify-center text-white text-[10px]">
                      {user.name[0]}
                    </div>
                  )}
                  <div className="text-left hidden md:block">
                    <p className="font-semibold text-[11px] leading-tight truncate max-w-[110px]">
                      {user.name}
                    </p>
                    <span className="text-[10px] text-emerald-400 font-mono">
                      {t.common.roles[user.role]}
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {isUserMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="p-2 border-b border-slate-800 mb-1.5">
                      <p className="text-xs font-semibold text-white">{user.name}</p>
                      <p className="text-[11px] text-slate-400">{user.email}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-400">
                        {t.common.roles[user.role]}
                      </span>
                    </div>

                    <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      {t.auth.quickProfilesTitle}
                    </div>

                    <div className="space-y-1">
                      <button
                        onClick={() => handleRoleQuickSelect('ATTENDEE')}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                          user.role === 'ATTENDEE' ? 'bg-emerald-600/20 text-emerald-400 font-semibold' : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <span>{t.common.roles.ATTENDEE}</span>
                        <span className="text-[10px] text-slate-500 font-mono">Carlos</span>
                      </button>
                      <button
                        onClick={() => handleRoleQuickSelect('STAFF')}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                          user.role === 'STAFF' ? 'bg-emerald-600/20 text-emerald-400 font-semibold' : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <span>{t.common.roles.STAFF}</span>
                        <span className="text-[10px] text-slate-500 font-mono">Lucía</span>
                      </button>
                      <button
                        onClick={() => handleRoleQuickSelect('ORGANIZER')}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                          user.role === 'ORGANIZER' ? 'bg-emerald-600/20 text-emerald-400 font-semibold' : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <span>{t.common.roles.ORGANIZER}</span>
                        <span className="text-[10px] text-slate-500 font-mono">Martín</span>
                      </button>
                    </div>

                    <div className="border-t border-slate-800 mt-2 pt-1.5 space-y-1">
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenLoginModal();
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-emerald-400 hover:bg-emerald-500/10 flex items-center gap-2"
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>{t.common.login} / SSO</span>
                      </button>
                      <button
                        onClick={() => {
                          logout();
                          setIsUserMenuOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-rose-400 hover:bg-rose-500/10 flex items-center gap-2"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{t.common.logout}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={onOpenLoginModal}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-md shadow-emerald-600/20 transition-all"
              >
                <User className="w-3.5 h-3.5" />
                <span>{t.common.login}</span>
              </button>
            )}

            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {isMobileMenuOpen && (
          <div className="lg:hidden py-3 border-t border-slate-800 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onTabChange(item.id);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium ${
                    isActive
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-800/80 text-slate-300">
                    {item.badge}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
};
