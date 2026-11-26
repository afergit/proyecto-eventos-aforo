import { describe, it, expect, beforeEach } from 'bun:test';
import { useAuthStore } from '../src/stores/authStore';

describe('Auth & Federated SSO Store', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
  });

  it('authenticates via corporate credentials with fallback support', async () => {
    const result = await useAuthStore.getState().loginWithCredentials('staff@eventpulse.io', 'Admin123*');
    expect(result.success).toBe(true);

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.user.role).toBe('STAFF');
    expect(state.user.email).toBe('staff@eventpulse.io');
    expect(state.token.length).toBeGreaterThan(10);
  });

  it('authenticates via federated Google SSO and issues a JWT session token', async () => {
    expect(useAuthStore.getState().isAuthenticated).toBe(false);

    await useAuthStore.getState().loginWithGoogleSSO('google_oauth_verified_token');

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.user.role).toBe('ATTENDEE');
    expect(state.user.email).toBe('alex.rivera@eventpulse.io');
    expect(state.token).toContain('jwt_sso_google_oauth_verified_token');
  });

  it('switches cleanly between corporate operational roles', () => {
    const store = useAuthStore.getState();

    store.loginAsPreset('STAFF');
    expect(useAuthStore.getState().user.role).toBe('STAFF');
    expect(useAuthStore.getState().user.name).toBe('Marcus Vance');

    store.loginAsPreset('ORGANIZER');
    expect(useAuthStore.getState().user.role).toBe('ORGANIZER');
    expect(useAuthStore.getState().user.name).toBe('Elena Rostova');

    store.loginAsPreset('ATTENDEE');
    expect(useAuthStore.getState().user.role).toBe('ATTENDEE');
    expect(useAuthStore.getState().user.name).toBe('Alex Rivera');
  });

  it('clears credentials when signing out', () => {
    useAuthStore.getState().loginAsPreset('ADMIN');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);

    useAuthStore.getState().logout();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().token).toBe('');
  });
});
