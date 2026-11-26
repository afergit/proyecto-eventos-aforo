import { describe, it, expect, beforeEach } from 'bun:test';
import { useAuthStore } from '../src/stores/authStore';

describe('Auth & SSO Store (Demo Evaluation Flows)', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
  });

  it('allows logging in via traditional credentials with fallback support', async () => {
    const result = await useAuthStore.getState().loginWithCredentials('staff@eventos.com', 'Admin123*');
    expect(result.success).toBe(true);

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.user.role).toBe('STAFF');
    expect(state.token.length).toBeGreaterThan(10);
  });

  it('allows logging in via Google SSO simulation and sets JWT token', async () => {
    expect(useAuthStore.getState().isAuthenticated).toBe(false);

    await useAuthStore.getState().loginWithGoogleSSO('google_mock_oauth_9921');

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.user.role).toBe('ATTENDEE');
    expect(state.token).toContain('jwt_sso_google_mock_oauth_9921');
  });

  it('allows quick switching between evaluation demo roles', () => {
    const store = useAuthStore.getState();

    store.loginAsPreset('STAFF');
    expect(useAuthStore.getState().user.role).toBe('STAFF');
    expect(useAuthStore.getState().user.name).toContain('Lucía');

    store.loginAsPreset('ORGANIZER');
    expect(useAuthStore.getState().user.role).toBe('ORGANIZER');
    expect(useAuthStore.getState().user.name).toContain('Martín');

    store.loginAsPreset('ATTENDEE');
    expect(useAuthStore.getState().user.role).toBe('ATTENDEE');
    expect(useAuthStore.getState().user.name).toContain('Carlos');
  });

  it('clears credentials when logging out', () => {
    useAuthStore.getState().loginAsPreset('ADMIN');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);

    useAuthStore.getState().logout();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().token).toBe('');
  });
});
