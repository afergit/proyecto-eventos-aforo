import { create } from 'zustand';
import { ApiClient } from '../lib/api/client';

export type UserRole = 'ADMIN' | 'ORGANIZER' | 'ATTENDEE' | 'STAFF';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  role: UserRole;
  dni?: string;
}

interface AuthState {
  user: AuthUser;
  token: string;
  isAuthenticated: boolean;
  isLoading: boolean;
  loginWithCredentials: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogleSSO: (ssoToken?: string) => Promise<void>;
  loginAsPreset: (role: UserRole) => void;
  syncSessionWithBackend: (forceRefresh?: boolean) => Promise<void>;
  logout: () => void;
}

export const PRESET_USERS: Record<UserRole, AuthUser> = {
  ATTENDEE: {
    id: 'usr_attendee_001',
    name: 'Alex Rivera',
    email: 'alex.rivera@eventpulse.io',
    role: 'ATTENDEE',
    dni: '74839201',
  },
  STAFF: {
    id: 'usr_staff_001',
    name: 'Marcus Vance',
    email: 'staff@eventpulse.io',
    role: 'STAFF',
    dni: '45910234',
  },
  ORGANIZER: {
    id: 'usr_org_001',
    name: 'Elena Rostova',
    email: 'organizer@eventpulse.io',
    role: 'ORGANIZER',
    dni: '10293847',
  },
  ADMIN: {
    id: 'usr_admin_001',
    name: 'Platform Admin',
    email: 'admin@eventpulse.io',
    role: 'ADMIN',
  },
};

const STORAGE_USER_KEY = 'eventpulse_auth_user';
const STORAGE_TOKEN_KEY = 'eventpulse_auth_token';

const getInitialUser = (): { user: AuthUser; token: string } => {
  try {
    const saved = localStorage.getItem(STORAGE_USER_KEY);
    const token = localStorage.getItem(STORAGE_TOKEN_KEY);
    if (saved && token) {
      return { user: JSON.parse(saved), token };
    }
  } catch {
    // ignore in non-browser/test runtimes
  }
  return {
    user: PRESET_USERS.ATTENDEE,
    token: 'jwt_sandbox_initial_session',
  };
};

const persistSession = (user: AuthUser, token: string) => {
  ApiClient.setToken(token);
  try {
    localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
    localStorage.setItem(STORAGE_TOKEN_KEY, token);
  } catch {
    // ignore in non-browser/test runtimes
  }
};

const initial = getInitialUser();
ApiClient.setToken(initial.token);

export const useAuthStore = create<AuthState>((set, get) => ({
  user: initial.user,
  token: initial.token,
  isAuthenticated: true,
  isLoading: false,

  loginWithCredentials: async (email: string, password: string) => {
    set({ isLoading: true });
    const response = await ApiClient.login(email.trim(), password);

    if (response.success && response.data) {
      const backendUser = response.data.user;
      const role = (backendUser?.role as UserRole) || 'ATTENDEE';
      const matchingPreset = PRESET_USERS[role];
      const nextUser: AuthUser = {
        id: backendUser?.id || matchingPreset?.id || `usr_${Date.now()}`,
        name: backendUser?.name || matchingPreset?.name || email.split('@')[0],
        email: backendUser?.email || email.trim(),
        role,
        dni: matchingPreset?.dni || '74839201',
      };
      const nextToken = response.data.token;
      persistSession(nextUser, nextToken);
      set({ user: nextUser, token: nextToken, isAuthenticated: true, isLoading: false });
      return { success: true };
    }

    set({ isLoading: false });
    return { success: false, error: response.error || 'Authentication failed' };
  },

  loginWithGoogleSSO: async (ssoToken = 'oauth_google_verified') => {
    set({ isLoading: true });
    const response = await ApiClient.ssoLogin({
      provider: 'google',
      email: 'alex.rivera@eventpulse.io',
      name: 'Alex Rivera (SSO)',
      role: 'ATTENDEE',
      mockTokenHint: ssoToken,
    });

    const backendUser = response.data?.user;
    const ssoUser: AuthUser = {
      id: backendUser?.id || `usr_sso_${Date.now()}`,
      name: backendUser?.name || 'Alex Rivera (SSO)',
      email: backendUser?.email || 'alex.rivera@eventpulse.io',
      role: (backendUser?.role as UserRole) || 'ATTENDEE',
      dni: '78291034',
    };
    const token = response.data?.token || `jwt_sso_${ssoToken}_${Date.now()}`;
    persistSession(ssoUser, token);
    set({ user: ssoUser, token, isAuthenticated: true, isLoading: false });
  },

  loginAsPreset: (role: UserRole) => {
    const preset = PRESET_USERS[role];
    const optimisticToken = `jwt_session_${role.toLowerCase()}_token`;
    persistSession(preset, optimisticToken);
    set({ user: preset, token: optimisticToken, isAuthenticated: true });

    void ApiClient.login(preset.email, 'Admin123*').then((res) => {
      if (res.success && res.source === 'live' && res.data?.token && get().user.email === preset.email) {
        const realUser: AuthUser = {
          ...preset,
          id: res.data.user?.id || preset.id,
          name: res.data.user?.name || preset.name,
        };
        persistSession(realUser, res.data.token);
        set({ user: realUser, token: res.data.token, isAuthenticated: true });
      }
    });
  },

  syncSessionWithBackend: async (forceRefresh = false) => {
    const state = get();
    if (!state.isAuthenticated) return;

    const needsUpgrade =
      forceRefresh ||
      state.token.startsWith('jwt_sandbox_') ||
      state.token.startsWith('jwt_session_') ||
      state.token.startsWith('jwt_mock_');

    if (!needsUpgrade) return;

    const preset = PRESET_USERS[state.user.role] || PRESET_USERS.ATTENDEE;
    const res = await ApiClient.login(preset.email, 'Admin123*');
    if (res.success && res.source === 'live' && res.data?.token && get().user.role === state.user.role) {
      const syncedUser: AuthUser = {
        ...state.user,
        id: res.data.user?.id || preset.id,
        email: res.data.user?.email || preset.email,
      };
      persistSession(syncedUser, res.data.token);
      set({ user: syncedUser, token: res.data.token });
    }
  },

  logout: () => {
    ApiClient.setToken(null);
    try {
      localStorage.removeItem(STORAGE_USER_KEY);
      localStorage.removeItem(STORAGE_TOKEN_KEY);
    } catch {
      // ignore
    }
    set({
      user: {
        id: 'guest',
        name: 'Guest',
        email: 'guest@eventpulse.io',
        role: 'ATTENDEE',
      },
      token: '',
      isAuthenticated: false,
    });
  },
}));
