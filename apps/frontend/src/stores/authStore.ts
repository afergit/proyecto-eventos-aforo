import { create } from 'zustand';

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
  loginWithGoogleSSO: (googleToken?: string) => Promise<void>;
  loginAsPreset: (role: UserRole) => void;
  logout: () => void;
}

const PRESET_USERS: Record<UserRole, AuthUser> = {
  ATTENDEE: {
    id: 'usr_att_001',
    name: 'Carlos Mendoza (Asistente)',
    email: 'carlos.mendoza@usil.pe',
    role: 'ATTENDEE',
    dni: '72849102',
    avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80',
  },
  STAFF: {
    id: 'usr_stf_001',
    name: 'Lucía Paredes (Control Puerta 1)',
    email: 'lucia.staff@eventos.com',
    role: 'STAFF',
    dni: '45910234',
    avatarUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=120&q=80',
  },
  ORGANIZER: {
    id: 'usr_org_001',
    name: 'Martín Cenzano (Director de Aforo)',
    email: 'director@eventos-uai.com',
    role: 'ORGANIZER',
    dni: '10293847',
    avatarUrl: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=120&q=80',
  },
  ADMIN: {
    id: 'usr_adm_001',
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
    // ignore
  }
  return {
    user: PRESET_USERS.ATTENDEE,
    token: 'jwt_mock_initial_session_token',
  };
};

const initial = getInitialUser();

export const useAuthStore = create<AuthState>((set) => ({
  user: initial.user,
  token: initial.token,
  isAuthenticated: true,

  loginWithGoogleSSO: async (googleToken = 'mock_g_token_9921') => {
    const mockUser: AuthUser = {
      id: `usr_sso_${Date.now()}`,
      name: 'Usuario SSO Google',
      email: 'usuario.sso@usil.pe',
      role: 'ATTENDEE',
      dni: '78291034',
    };
    const token = `jwt_sso_${googleToken}_${Date.now()}`;
    try {
      localStorage.setItem('eventos_auth_user', JSON.stringify(mockUser));
      localStorage.setItem('eventos_auth_token', token);
    } catch {
      // ignore
    }
    set({ user: mockUser, token, isAuthenticated: true });
  },

  loginAsPreset: (role: UserRole) => {
    const preset = PRESET_USERS[role];
    const token = `jwt_session_${role.toLowerCase()}_token`;
    try {
      localStorage.setItem('eventos_auth_user', JSON.stringify(preset));
      localStorage.setItem('eventos_auth_token', token);
    } catch {
      // ignore
    }
    set({ user: preset, token, isAuthenticated: true });
  },

  logout: () => {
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
