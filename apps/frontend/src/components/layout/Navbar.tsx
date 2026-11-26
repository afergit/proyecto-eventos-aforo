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
  RefreshCw,
} from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useAuthStore, type UserRole } from '../../stores/authStore';
import { useEventStore } from '../../stores/eventStore';
import { notifyToast } from '../../stores/toastStore';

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
  const { isHydrating, hydrateFromBackend } = useEventStore();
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
    notifyToast({
      variant: 'info',
      title: `${t.common.role}: ${t.common.roles[role]}`,
    });
  };

  const handleManualSync = async () => {
    const res = await hydrateFromBackend();
    notifyToast({
      variant: res.isLive ? 'success' : 'warning',
      title: res.isLive ? t.common.liveBackend : t.common.demoMode,
    });
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-zinc-950/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Brand Crest */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-300 flex items-center justify-center text-zinc-950 shadow-md shrink-0">
              <Ticket className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-white tracking-tight text-base truncate">
                  {t.common.appName}<span className="text-emerald-400">.io</span>
                </span>
                <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-medium bg-white/5 text-zinc-400 border border-white/10">
                  {t.common.platformBadge}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 hidden sm:block truncate max-w-xs">
                {t.common.appTagline}
              </p>
            </div>
          </div>

          {/* Desktop Navigation Switcher */}
          <nav className="hidden lg:flex items-center space-x-1 bg-white/[0.03] p-1 rounded-xl border border-white/10">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all duration-150 ${
                    isActive
                      ? 'bg-zinc-100 text-zinc-950 shadow-sm'
                      : 'text-zinc-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2">
            {/* API Connection Indicator */}
            <button
              type="button"
              onClick={handleManualSync}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-mono font-medium border transition-colors ${
                isLiveBackend
                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-300 border-amber-500/25 hover:bg-amber-500/20'
              }`}
              title={isLiveBackend ? t.common.liveBackendTooltip : t.common.demoModeTooltip}
            >
              {isHydrating ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                <Radio className={`w-3 h-3 ${isLiveBackend ? 'animate-pulse text-emerald-400' : 'text-amber-400'}`} />
              )}
              <span>{isLiveBackend ? t.common.liveBackend : t.common.demoMode}</span>
            </button>

            {/* Zero-API Language Switcher */}
            <button
              type="button"
              onClick={toggleLocale}
              className="min-h-[40px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/10 hover:border-white/25 text-xs font-semibold text-zinc-200 transition-colors"
              title={t.common.switchLanguage}
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>{locale === 'es' ? 'ES' : 'EN'}</span>
            </button>

            {/* User Session / Role Menu */}
            {isAuthenticated ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                  className="min-h-[40px] flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-xs text-zinc-200 transition-all"
                >
                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-300 text-[11px] font-bold">
                    {user.name[0]}
                  </div>
                  <div className="text-left hidden md:block">
                    <p className="font-semibold text-[11px] leading-tight truncate max-w-[110px] text-zinc-100">
                      {user.name}
                    </p>
                    <span className="text-[10px] text-emerald-400 font-mono">
                      {t.common.roles[user.role]}
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                </button>

                {isUserMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-zinc-950 border border-white/15 shadow-2xl p-2 z-50">
                    <div className="p-2.5 border-b border-white/10 mb-1.5">
                      <p className="text-xs font-semibold text-white">{user.name}</p>
                      <p className="text-[11px] text-zinc-400 font-mono truncate">{user.email}</p>
                      <span className="inline-block mt-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                        {t.common.roles[user.role]}
                      </span>
                    </div>

                    <div className="px-2 py-1 text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">
                      {t.auth.quickProfilesTitle}
                    </div>

                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() => handleRoleQuickSelect('ATTENDEE')}
                        className={`w-full min-h-[38px] text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                          user.role === 'ATTENDEE' ? 'bg-emerald-500/15 text-emerald-300 font-semibold' : 'text-zinc-300 hover:bg-white/5'
                        }`}
                      >
                        <span>{t.common.roles.ATTENDEE}</span>
                        <span className="text-[10px] text-zinc-500 font-mono">Alex</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRoleQuickSelect('STAFF')}
                        className={`w-full min-h-[38px] text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                          user.role === 'STAFF' ? 'bg-emerald-500/15 text-emerald-300 font-semibold' : 'text-zinc-300 hover:bg-white/5'
                        }`}
                      >
                        <span>{t.common.roles.STAFF}</span>
                        <span className="text-[10px] text-zinc-500 font-mono">Marcus</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRoleQuickSelect('ORGANIZER')}
                        className={`w-full min-h-[38px] text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                          user.role === 'ORGANIZER' ? 'bg-emerald-500/15 text-emerald-300 font-semibold' : 'text-zinc-300 hover:bg-white/5'
                        }`}
                      >
                        <span>{t.common.roles.ORGANIZER}</span>
                        <span className="text-[10px] text-zinc-500 font-mono">Elena</span>
                      </button>
                    </div>

                    <div className="border-t border-white/10 mt-2 pt-1.5 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenLoginModal();
                        }}
                        className="w-full min-h-[38px] text-left px-2.5 py-1.5 rounded-lg text-xs text-emerald-300 hover:bg-emerald-500/10 flex items-center gap-2"
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>{t.common.login} / SSO</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          logout();
                          setIsUserMenuOpen(false);
                        }}
                        className="w-full min-h-[38px] text-left px-2.5 py-1.5 rounded-lg text-xs text-rose-400 hover:bg-rose-500/10 flex items-center gap-2"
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
                type="button"
                onClick={onOpenLoginModal}
                className="min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold transition-all"
              >
                <User className="w-3.5 h-3.5" />
                <span>{t.common.login}</span>
              </button>
            )}

            {/* Mobile Hamburger Toggle */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Toggle navigation menu"
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.03] border border-white/10 text-zinc-300 hover:text-white"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Thumb-Friendly Tab Bar & Drawer */}
        {isMobileMenuOpen && (
          <div className="lg:hidden py-3 border-t border-white/10 space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => {
                    onTabChange(item.id);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                    isActive
                      ? 'bg-zinc-100 text-zinc-950 font-semibold'
                      : 'text-zinc-300 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-md ${
                      isActive ? 'bg-zinc-950 text-emerald-400' : 'bg-white/5 text-zinc-400'
                    }`}
                  >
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
