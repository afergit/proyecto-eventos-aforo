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
  loginWithGoogleSSO: (googleToken?: string) => Promise<void>;
  loginAsPreset: (role: UserRole) => void;
  syncSessionWithBackend: () => Promise<void>;
  logout: () => void;
}

export const PRESET_USERS: Record<UserRole, AuthUser> = {
  ATTENDEE: {
    id: 'usr_attendee_001',
    name: 'Carlos Mendoza (Asistente)',
    email: 'user@eventos.com',
    role: 'ATTENDEE',
    dni: '72849102',
    avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80',
  },
  STAFF: {
    id: 'usr_staff_001',
    name: 'Lucía Paredes (Control Puerta 1)',
    email: 'staff@eventos.com',
    role: 'STAFF',
    dni: '45910234',
    avatarUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=120&q=80',
  },
  ORGANIZER: {
    id: 'usr_org_001',
    name: 'Martín Cenzano (Director de Aforo)',
    email: 'organizer@eventos.com',
    role: 'ORGANIZER',
    dni: '10293847',
    avatarUrl: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=120&q=80',
  },
  ADMIN: {
    id: 'usr_admin_001',
    name: 'Admin Global TICS316',
    email: 'admin@eventos.com',
    role: 'ADMIN',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80',
  },
};

const getInitialUser = (): { user: AuthUser; token: string } => {
  try {
    const saved = localStorage.getItem('eventos_auth_user');
    const token = localStorage.getItem('eventos_auth_token');
    if (saved && token) {
      return { user: JSON.parse(saved), token };
    }
  } catch {
    // ignore in non-browser/test environments
  }
  return {
    user: PRESET_USERS.ATTENDEE,
    token: 'jwt_mock_initial_session_token',
  };
};

const persistSession = (user: AuthUser, token: string) => {
  ApiClient.setToken(token);
  try {
    localStorage.setItem('eventos_auth_user', JSON.stringify(user));
    localStorage.setItem('eventos_auth_token', token);
  } catch {
    // ignore in non-browser/test environments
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
        email: backendUser?.email || email,
        role,
        dni: matchingPreset?.dni || '72849102',
        avatarUrl: matchingPreset?.avatarUrl,
      };
      const nextToken = response.data.token;
      persistSession(nextUser, nextToken);
      set({ user: nextUser, token: nextToken, isAuthenticated: true, isLoading: false });
      return { success: true };
    }

    set({ isLoading: false });
    return { success: false, error: response.error || 'Authentication failed' };
  },

  loginWithGoogleSSO: async (googleToken = 'mock_g_token_9921') => {
    set({ isLoading: true });
    const response = await ApiClient.ssoLogin({
      provider: 'google',
      email: 'usuario.sso@usil.pe',
      name: 'Usuario SSO Google',
      role: 'ATTENDEE',
      mockTokenHint: googleToken,
    });

    const backendUser = response.data?.user;
    const ssoUser: AuthUser = {
      id: backendUser?.id || `usr_sso_${Date.now()}`,
      name: backendUser?.name || 'Usuario SSO Google',
      email: backendUser?.email || 'usuario.sso@usil.pe',
      role: (backendUser?.role as UserRole) || 'ATTENDEE',
      dni: '78291034',
    };
    const token = response.data?.token || `jwt_sso_${googleToken}_${Date.now()}`;
    persistSession(ssoUser, token);
    set({ user: ssoUser, token, isAuthenticated: true, isLoading: false });
  },

  loginAsPreset: (role: UserRole) => {
    const preset = PRESET_USERS[role];
    const optimisticToken = `jwt_session_${role.toLowerCase()}_token`;
    persistSession(preset, optimisticToken);
    set({ user: preset, token: optimisticToken, isAuthenticated: true });

    // Upgrade seamlessly to real signed JWT when live backend is running
    void ApiClient.login(preset.email, 'Admin123*').then((res) => {
      if (res.success && res.source === 'live' && res.data?.token && get().user.email === preset.email) {
        const realUser: AuthUser = {
          ...preset,
          id: res.data.user?.id || preset.id,
        };
        persistSession(realUser, res.data.token);
        set({ user: realUser, token: res.data.token, isAuthenticated: true });
      }
    });
  },

  syncSessionWithBackend: async () => {
    const state = get();
    if (!state.isAuthenticated) return;
    // Upgrade mock initial/preset tokens once backend comes online
    if (state.token.startsWith('jwt_mock_') || state.token.startsWith('jwt_session_')) {
      const preset = PRESET_USERS[state.user.role];
      if (preset) {
        const res = await ApiClient.login(preset.email, 'Admin123*');
        if (res.success && res.source === 'live' && res.data?.token && get().user.role === state.user.role) {
          const syncedUser: AuthUser = { ...state.user, id: res.data.user?.id || state.user.id };
          persistSession(syncedUser, res.data.token);
          set({ user: syncedUser, token: res.data.token });
        }
      }
    }
  },

  logout: () => {
    ApiClient.setToken(null);
    try {
      localStorage.removeItem('eventos_auth_user');
      localStorage.removeItem('eventos_auth_token');
    } catch {
      // ignore
    }
    set({
      user: {
        id: 'guest',
        name: 'Invitado',
        email: 'guest@eventos.com',
        role: 'ATTENDEE',
      },
      token: '',
      isAuthenticated: false,
    });
  },
}));
