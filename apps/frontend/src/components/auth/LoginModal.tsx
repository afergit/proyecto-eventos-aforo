import React, { useState } from 'react';
import { X, ShieldCheck, UserCheck, Sparkles, KeyRound, Mail, Lock, AlertCircle, Loader2 } from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useAuthStore, type UserRole } from '../../stores/authStore';
import { notifyToast } from '../../stores/toastStore';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose }) => {
  const { t } = useI18nStore();
  const { loginWithCredentials, loginWithGoogleSSO, loginAsPreset, isLoading } = useAuthStore();

  const [email, setEmail] = useState<string>('alex.rivera@eventpulse.io');
  const [password, setPassword] = useState<string>('Admin123*');
  const [loginError, setLoginError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleTraditionalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const result = await loginWithCredentials(email, password);
    if (result.success) {
      notifyToast({
        variant: 'success',
        title: t.common.success,
        description: email.trim(),
      });
      onClose();
    } else {
      setLoginError(result.error || 'Authentication failed');
    }
  };

  const handleGoogleSSO = async () => {
    setLoginError(null);
    await loginWithGoogleSSO();
    notifyToast({
      variant: 'success',
      title: 'SSO Authenticated',
      description: 'alex.rivera@eventpulse.io',
    });
    onClose();
  };

  const handleSelectRole = (role: UserRole) => {
    setLoginError(null);
    loginAsPreset(role);
    notifyToast({
      variant: 'info',
      title: `${t.common.role}: ${t.common.roles[role]}`,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-md bg-zinc-950 border border-white/15 rounded-2xl p-6 shadow-2xl my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          className="absolute top-4 right-4 p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-5">
          <div className="w-11 h-11 mx-auto mb-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
            <KeyRound className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-bold text-white tracking-tight">
            {t.auth.modalTitle}
          </h3>
          <p className="text-xs text-zinc-400 mt-1">
            {t.auth.modalSubtitle}
          </p>
        </div>

        {/* Federated SSO Button */}
        <button
          type="button"
          onClick={handleGoogleSSO}
          disabled={isLoading}
          className="w-full min-h-[44px] flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl bg-white text-zinc-950 hover:bg-zinc-100 font-semibold text-sm transition-all shadow-md active:scale-[0.98] disabled:opacity-50"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>{t.auth.ssoButton}</span>
        </button>

        {/* Corporate Credential Form */}
        <form onSubmit={handleTraditionalSubmit} className="mt-4 p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">
          <p className="text-[11px] font-semibold text-zinc-300">
            {t.auth.traditionalLoginTitle}
          </p>

          <div className="space-y-2">
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-3.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-label={t.auth.emailLabel}
                placeholder={t.auth.emailLabel}
                className="w-full min-h-[42px] bg-black/50 border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-3.5" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-label={t.auth.passwordLabel}
                placeholder={t.auth.passwordLabel}
                className="w-full min-h-[42px] bg-black/50 border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {loginError && (
            <div className="flex items-center gap-1.5 text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full min-h-[44px] py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isLoading ? t.common.loading : t.auth.signInButton}</span>
          </button>

          <p className="text-[10px] text-zinc-500 font-mono leading-snug">
            {t.auth.credentialsHint}
          </p>
        </form>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-white/10" />
          </div>
          <div className="relative flex justify-center text-[11px]">
            <span className="bg-zinc-950 px-3 text-zinc-500 uppercase tracking-wider font-semibold">
              {t.auth.quickProfilesTitle}
            </span>
          </div>
        </div>

        {/* Operational Role Switcher */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => handleSelectRole('ATTENDEE')}
            className="w-full min-h-[44px] flex items-start gap-3 p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/10 text-left transition-all group"
          >
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 mt-0.5">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">{t.auth.attendeeProfile}</p>
              <p className="text-[11px] text-zinc-400 leading-snug">{t.auth.attendeeDesc}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectRole('STAFF')}
            className="w-full min-h-[44px] flex items-start gap-3 p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/10 text-left transition-all group"
          >
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 mt-0.5">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">{t.auth.staffProfile}</p>
              <p className="text-[11px] text-zinc-400 leading-snug">{t.auth.staffDesc}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectRole('ORGANIZER')}
            className="w-full min-h-[44px] flex items-start gap-3 p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/10 text-left transition-all group"
          >
            <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400 mt-0.5">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">{t.auth.organizerProfile}</p>
              <p className="text-[11px] text-zinc-400 leading-snug">{t.auth.organizerDesc}</p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
