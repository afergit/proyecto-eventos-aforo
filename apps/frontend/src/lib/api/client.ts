/**
 * Centralized API & Resilient WebSocket Client Layer
 * Synchronizes state with the EventPulse backend (Bun + Hono at http://localhost:4000)
 * and falls back gracefully to deterministic local sandbox emulation when offline.
 */

const getApiBaseUrl = (): string => {
  if (typeof window !== 'undefined' && (window as any).__EVENTOS_API_URL__) {
    return (window as any).__EVENTOS_API_URL__;
  }
  const viteUrl = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_URL : undefined;
  return viteUrl || 'http://localhost:4000';
};

export const API_BASE_URL = getApiBaseUrl();
export const DEFAULT_EVENT_ID = 'evt_demo_fest_2026';

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  statusCode?: number;
  source: 'live' | 'mock';
}

export interface AuthResponseData {
  token: string;
  expiresIn?: number;
  tokenType?: string;
  user?: {
    id: string;
    email: string;
    name: string;
    role: 'ADMIN' | 'ORGANIZER' | 'ATTENDEE' | 'STAFF';
    provider?: string;
  };
}

export interface ServerEventDto {
  id: string;
  organizerId: string;
  title: string;
  totalCapacity: number;
  currentCapacity: number;
  availableTickets: number;
  ticketPrice: number;
  version: number;
  status: string;
}

export interface ServerTicketDto {
  id: string;
  eventId: string;
  ownerId: string;
  nationalId: string;
  ticketTier: 'GENERAL' | 'VIP' | 'BACKSTAGE' | 'EARLY_BIRD';
  status: 'ISSUED' | 'USED' | 'TRANSFERRED' | 'REVOKED';
  qrHash: string;
  version: number;
  issuedAt: string;
  usedAt?: string | null;
  voucher?: {
    id: string;
    ticketId?: string;
    type: 'MERCH_DISCOUNT' | 'DRINK_PASS' | 'SNACK_PASS';
    status: 'ISSUED' | 'REDEEMED' | 'CANCELLED';
    issuedAt?: string;
    redeemedAt?: string | null;
  } | null;
}

export interface PurchaseResponseData {
  ticket: ServerTicketDto;
  event: { id: string; availableTickets: number; version: number };
  voucher?: { id: string; type: string; status: string };
  transactionId: string;
}

export interface QrTokenResponseData {
  ticketId: string;
  eventId: string;
  nationalId: string;
  qrToken: string;
  expiresIn: number;
}

export interface CheckInResponseData {
  ticketId: string;
  attendeeNationalId: string;
  currentCapacity: number;
  totalCapacity: number;
  occupancyPercentage: number;
  alertLevel: string;
}

export interface VisionCheckOutResponseData {
  eventId: string;
  exitedCount: number;
  previousCapacity: number;
  currentCapacity: number;
  totalCapacity: number;
  occupancyPercentage: number;
  alertLevel: string;
  timestamp: string;
}

export interface ResaleResponseData {
  transactionId: string;
  revokedTicket: { id: string; status: string };
  newTicket: { id: string; ownerId: string; nationalId: string; status: string };
}

export interface VoucherRedeemResponseData {
  voucher: { id: string; type: string; status: string; redeemedAt: string };
  message: string;
}

export interface TelemetryResponseData {
  eventId: string;
  title?: string;
  totalCapacity: number;
  currentCapacity: number;
  availableTickets: number;
  occupancyPercentage: number;
  alertLevel: string;
  timestamp: string;
}

export interface AssistantResponseData {
  reply: string;
  intent: string;
  data?: any;
}

export class ApiClient {
  private static token: string | null = null;

  static setToken(token: string | null) {
    this.token = token;
  }

  static getToken(): string | null {
    return this.token;
  }

  private static authHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
    };
  }

  static async getHealth(): Promise<{ status: string; isLive: boolean }> {
    try {
      const res = await fetch(`${API_BASE_URL}/health`, {
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        const json = await res.json();
        return { status: json.status || 'ok', isLive: true };
      }
      return { status: 'offline', isLive: false };
    } catch {
      return { status: 'offline', isLive: false };
    }
  }

  static async login(email: string, password: string): Promise<ApiResponse<AuthResponseData>> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(2000),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data?.token) {
        this.setToken(json.data.token);
        return { success: true, data: json.data, statusCode: res.status, source: 'live' };
      }
      return {
        success: false,
        error: json.error || `Login failed (${res.status})`,
        statusCode: res.status,
        source: 'live',
      };
    } catch {
      // Offline sandbox fallback
    }

    const lower = email.toLowerCase();
    const role = lower.includes('admin')
      ? 'ADMIN'
      : lower.includes('staff')
      ? 'STAFF'
      : lower.includes('org')
      ? 'ORGANIZER'
      : 'ATTENDEE';

    const mockToken = `jwt_sandbox_${role.toLowerCase()}_${Date.now()}`;
    this.setToken(mockToken);
    return {
      success: true,
      data: {
        token: mockToken,
        expiresIn: 3600,
        tokenType: 'Bearer',
        user: {
          id: `usr_${role.toLowerCase()}_sandbox`,
          email,
          name: email.split('@')[0],
          role,
        },
      },
      source: 'mock',
    };
  }

  static async ssoLogin(payload: {
    provider: string;
    email: string;
    name?: string;
    role?: 'ADMIN' | 'ORGANIZER' | 'ATTENDEE' | 'STAFF';
    mockTokenHint?: string;
  }): Promise<ApiResponse<AuthResponseData>> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/sso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: payload.provider,
          email: payload.email,
          name: payload.name,
          role: payload.role || 'ATTENDEE',
        }),
        signal: AbortSignal.timeout(2000),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data?.token) {
        this.setToken(json.data.token);
        return { success: true, data: json.data, statusCode: res.status, source: 'live' };
      }
      return {
        success: false,
        error: json.error || 'SSO authentication failed',
        statusCode: res.status,
        source: 'live',
      };
    } catch {
      // Offline sandbox fallback
    }

    const tokenHint = payload.mockTokenHint || 'sso_token';
    const mockToken = `jwt_sso_${tokenHint}_${Date.now()}`;
    this.setToken(mockToken);
    return {
      success: true,
      data: {
        token: mockToken,
        expiresIn: 3600,
        tokenType: 'Bearer',
        user: {
          id: `usr_sso_${Date.now()}`,
          email: payload.email,
          name: payload.name || 'Alex Rivera',
          role: payload.role || 'ATTENDEE',
          provider: payload.provider,
        },
      },
      source: 'mock',
    };
  }

  static async fetchEvents(): Promise<ApiResponse<ServerEventDto[]>> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/events`, {
        method: 'GET',
        signal: AbortSignal.timeout(2000),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && Array.isArray(json.data)) {
        return { success: true, data: json.data, statusCode: res.status, source: 'live' };
      }
      return {
        success: false,
        error: json.error || `Failed to load events (${res.status})`,
        statusCode: res.status,
        source: 'live',
      };
    } catch {
      return { success: false, error: 'Backend unreachable', source: 'mock' };
    }
  }

  static async fetchTickets(): Promise<ApiResponse<ServerTicketDto[]>> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/tickets`, {
        method: 'GET',
        headers: this.authHeaders(),
        signal: AbortSignal.timeout(2000),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && Array.isArray(json.data)) {
        return { success: true, data: json.data, statusCode: res.status, source: 'live' };
      }
      return {
        success: false,
        error: json.error || `Failed to load passes (${res.status})`,
        statusCode: res.status,
        source: 'live',
      };
    } catch {
      return { success: false, error: 'Backend unreachable', source: 'mock' };
    }
  }

  static async purchaseTicket(payload: {
    eventId?: string;
    nationalId: string;
    ticketTier: string;
  }): Promise<ApiResponse<PurchaseResponseData>> {
    const eventId = payload.eventId || DEFAULT_EVENT_ID;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/events/${eventId}/purchase`, {
        method: 'POST',
        headers: this.authHeaders(),
        body: JSON.stringify({
          nationalId: payload.nationalId,
          ticketTier: payload.ticketTier.toUpperCase(),
        }),
        signal: AbortSignal.timeout(3000),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data?.ticket) {
        return { success: true, data: json.data, statusCode: res.status, source: 'live' };
      }
      return {
        success: false,
        error: json.error || `Purchase failed (${res.status})`,
        statusCode: res.status,
        source: 'live',
      };
    } catch {
      // Deterministic offline fallback
    }

    const ticketId = `tck_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
    const voucherId = `vch_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
    const voucherType = payload.ticketTier.toUpperCase() === 'VIP' ? 'MERCH_DISCOUNT' : 'DRINK_PASS';

    return {
      success: true,
      data: {
        ticket: {
          id: ticketId,
          eventId,
          ownerId: 'usr_attendee_001',
          nationalId: payload.nationalId,
          ticketTier: payload.ticketTier.toUpperCase() as ServerTicketDto['ticketTier'],
          status: 'ISSUED',
          qrHash: `sig_${ticketId}_${payload.nationalId}`,
          version: 1,
          issuedAt: new Date().toISOString(),
          voucher: { id: voucherId, type: voucherType, status: 'ISSUED' },
        },
        event: { id: eventId, availableTickets: 49, version: 2 },
        voucher: { id: voucherId, type: voucherType, status: 'ISSUED' },
        transactionId: `txn_${Date.now().toString(36)}`,
      },
      source: 'mock',
    };
  }

  static async fetchQrToken(ticketId: string): Promise<ApiResponse<QrTokenResponseData>> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/tickets/${ticketId}/qr`, {
        method: 'GET',
        headers: this.authHeaders(),
        signal: AbortSignal.timeout(2000),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data?.qrToken) {
        return { success: true, data: json.data, statusCode: res.status, source: 'live' };
      }
      return {
        success: false,
        error: json.error || 'Unable to fetch QR token',
        statusCode: res.status,
        source: 'live',
      };
    } catch {
      // Offline fallback
    }

    const payload = {
      sub: ticketId,
      aud: DEFAULT_EVENT_ID,
      nonce: Math.random().toString(36).substring(2, 10),
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 300,
    };
    const mockQrToken = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${btoa(
      JSON.stringify(payload)
    )}.SIG_${Math.random().toString(36).substring(2, 12)}`;

    return {
      success: true,
      data: {
        ticketId,
        eventId: DEFAULT_EVENT_ID,
        nationalId: '00000000',
        qrToken: mockQrToken,
        expiresIn: 300,
      },
      source: 'mock',
    };
  }

  static async resellTicket(
    ticketId: string,
    payload: { newOwnerId: string; newNationalId: string; resalePrice: number }
  ): Promise<ApiResponse<ResaleResponseData>> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/tickets/${ticketId}/resell`, {
        method: 'POST',
        headers: this.authHeaders(),
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(2500),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data) {
        return { success: true, data: json.data, statusCode: res.status, source: 'live' };
      }
      return {
        success: false,
        error: json.error || `Resale failed (${res.status})`,
        statusCode: res.status,
        source: 'live',
      };
    } catch {
      // Offline fallback
    }

    const newTicketId = `tck_${Date.now().toString(36)}_new`;
    return {
      success: true,
      data: {
        transactionId: `txn_resale_${Date.now().toString(36)}`,
        revokedTicket: { id: ticketId, status: 'TRANSFERRED' },
        newTicket: {
          id: newTicketId,
          ownerId: payload.newOwnerId,
          nationalId: payload.newNationalId,
          status: 'ISSUED',
        },
      },
      source: 'mock',
    };
  }

  static async redeemVoucher(voucherId: string): Promise<ApiResponse<VoucherRedeemResponseData>> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/vouchers/${voucherId}/redeem`, {
        method: 'POST',
        headers: this.authHeaders(),
        signal: AbortSignal.timeout(2000),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data) {
        return { success: true, data: json.data, statusCode: res.status, source: 'live' };
      }
      return {
        success: false,
        error: json.error || `Voucher redemption failed (${res.status})`,
        statusCode: res.status,
        source: 'live',
      };
    } catch {
      // Offline fallback
    }

    return {
      success: true,
      data: {
        voucher: {
          id: voucherId,
          type: 'MERCH_DISCOUNT',
          status: 'REDEEMED',
          redeemedAt: new Date().toISOString(),
        },
        message: 'Voucher redeemed successfully',
      },
      source: 'mock',
    };
  }

  static async checkIn(qrToken: string): Promise<ApiResponse<CheckInResponseData>> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/tickets/check-in`, {
        method: 'POST',
        headers: this.authHeaders(),
        body: JSON.stringify({ qrToken }),
        signal: AbortSignal.timeout(2000),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data) {
        return { success: true, data: json.data, statusCode: res.status, source: 'live' };
      }
      if (res.status === 409) {
        return {
          success: false,
          error: json.error || 'Double entry violation',
          code: json.code || 'DOUBLE_ENTRY_VIOLATION',
          statusCode: res.status,
          source: 'live',
        };
      }
      return {
        success: false,
        error: json.error || 'Check-in failed',
        statusCode: res.status,
        source: 'live',
      };
    } catch {
      return { success: false, error: 'Backend unreachable', source: 'mock' };
    }
  }

  static async visionCheckOut(payload: {
    eventId?: string;
    count?: number;
  }): Promise<ApiResponse<VisionCheckOutResponseData>> {
    const eventId = payload.eventId || DEFAULT_EVENT_ID;
    const count = Math.max(1, payload.count ?? 1);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/vision/check-out`, {
        method: 'POST',
        headers: this.authHeaders(),
        body: JSON.stringify({ eventId, count }),
        signal: AbortSignal.timeout(2500),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        return { success: true, data: json.data, statusCode: res.status, source: 'live' };
      }
      return {
        success: false,
        error: json.error || `Vision check-out failed (${res.status})`,
        statusCode: res.status,
        source: 'live',
      };
    } catch {
      return { success: false, error: 'Backend unreachable', source: 'mock' };
    }
  }

  static async fetchTelemetry(eventId?: string): Promise<ApiResponse<TelemetryResponseData>> {
    const eid = eventId || DEFAULT_EVENT_ID;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/events/${eid}/telemetry`, {
        method: 'GET',
        headers: this.authHeaders(),
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          return { success: true, data: json.data, statusCode: res.status, source: 'live' };
        }
      }
    } catch {
      // Offline fallback
    }
    return { success: false, source: 'mock' };
  }

  static async askAssistant(intentOrQuery: string): Promise<ApiResponse<AssistantResponseData>> {
    const normalized = intentOrQuery.trim();
    const isListEvents = normalized === 'list_events';
    const isCapacityIntent =
      normalized === 'occupancy_status' ||
      normalized === 'check_capacity' ||
      normalized === 'capacity_status';

    const requestBody = isListEvents
      ? { intent: 'list_events' }
      : isCapacityIntent
      ? { intent: 'occupancy_status', parameters: { eventId: DEFAULT_EVENT_ID } }
      : { intent: 'assistant', parameters: { query: normalized, eventId: DEFAULT_EVENT_ID } };

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/assistant`, {
        method: 'POST',
        headers: this.authHeaders(),
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const json = await res.json();
        let reply = '';
        if (Array.isArray(json.events)) {
          reply = json.events
            .map(
              (ev: any, idx: number) =>
                `${idx + 1}. ${ev.title} (${ev.id})\n   Capacity: ${ev.currentCapacity}/${ev.totalCapacity} | Available: ${ev.availableTickets} | $${ev.ticketPrice}`
            )
            .join('\n');
        } else if (json.aiRecommendation !== undefined) {
          reply = `${json.eventTitle || DEFAULT_EVENT_ID}\nOccupancy: ${json.currentCapacity}/${json.totalCapacity} (${json.occupancyPercentage}%)\nAlert: ${json.alertLevel}\nRecommendation: ${json.aiRecommendation}`;
        } else {
          reply = json.response || json.reply || json.error || JSON.stringify(json);
        }

        return {
          success: Boolean(json.success ?? true),
          data: {
            reply,
            intent: requestBody.intent,
            data: json,
          },
          source: 'live',
        };
      }
    } catch {
      // Offline fallback
    }

    const mockReplies: Record<string, string> = {
      list_events:
        'Active Events Inventory:\n1. EventPulse Global Summit 2026 (evt_demo_fest_2026)\n   - Capacity: 2,500 | Tiers: GENERAL ($50), VIP ($120), BACKSTAGE ($250)',
      occupancy_status:
        'Live Occupancy Status:\nReal-time metrics rendered above.\nAlert Thresholds: >=80% Warning | >=90% Critical Saturation',
    };

    return {
      success: true,
      data: {
        reply:
          mockReplies[requestBody.intent] ||
          `AI Operations Assistant ("${normalized}"):\nVenue stream active in offline mode. OCC inventory and anti-replay guards remain ready.`,
        intent: requestBody.intent,
      },
      source: 'mock',
    };
  }
}

export type WebSocketConnectionState = 'CONNECTED' | 'RECONNECTING' | 'SIMULATED';

export type TelemetryCallback = (data: {
  currentCapacity: number;
  totalCapacity: number;
  occupancyPercent: number;
  isLiveWs?: boolean;
  lastScan?: {
    ticketId: string;
    attendeeName: string;
    tier: string;
    status: 'VALID' | 'DUPLICATE' | 'RESOLD' | 'EXPIRED' | 'EGRESS';
    gate: string;
    timestamp: string;
  };
}) => void;

export type WsStatusCallback = (status: WebSocketConnectionState) => void;

export class TelemetryWebSocketClient {
  private ws: WebSocket | null = null;
  private listeners: Set<TelemetryCallback> = new Set();
  private statusListeners: Set<WsStatusCallback> = new Set();
  private mockInterval: any = null;
  private reconnectTimer: any = null;
  private reconnectAttempts: number = 0;
  private status: WebSocketConnectionState = 'SIMULATED';
  private isConnecting: boolean = false;

  constructor() {
    this.connect();
  }

  private setStatus(nextStatus: WebSocketConnectionState) {
    this.status = nextStatus;
    this.statusListeners.forEach((cb) => cb(nextStatus));
  }

  connect() {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    if (this.status === 'CONNECTED' || this.isConnecting) return;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const wsUrl = `${API_BASE_URL.replace(/^http/, 'ws')}/ws/events/${DEFAULT_EVENT_ID}/telemetry`;
    this.isConnecting = true;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.isConnecting = false;
        this.reconnectAttempts = 0;
        this.stopMockSimulation();
        this.setStatus('CONNECTED');
      };

      this.ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'SUBSCRIBED') {
            this.reconnectAttempts = 0;
            this.stopMockSimulation();
            this.setStatus('CONNECTED');
          } else if (payload.type === 'TELEMETRY_UPDATE' || payload.currentCapacity !== undefined) {
            const totalCap = payload.totalCapacity || 100;
            const isVisionExit = payload.nationalId === 'CAMERA_VISION_EXIT';
            this.notify({
              currentCapacity: payload.currentCapacity,
              totalCapacity: totalCap,
              occupancyPercent:
                payload.occupancyPercentage ?? Math.round((payload.currentCapacity / totalCap) * 100),
              isLiveWs: true,
              lastScan: payload.ticketId
                ? {
                    ticketId: payload.ticketId,
                    attendeeName: isVisionExit
                      ? 'Vision Camera Egress'
                      : payload.nationalId
                      ? `ID ${payload.nationalId}`
                      : 'Attendee',
                    tier: isVisionExit ? 'EXIT' : 'VERIFIED',
                    status: isVisionExit ? 'EGRESS' : 'VALID',
                    gate: isVisionExit ? 'Perimeter Cam' : 'Turnstile #1',
                    timestamp: new Date().toLocaleTimeString(),
                  }
                : undefined,
            });
          }
        } catch {
          // ignore malformed frames
        }
      };

      this.ws.onerror = () => {
        this.isConnecting = false;
      };

      this.ws.onclose = () => {
        this.isConnecting = false;
        this.scheduleReconnect();
        this.startOfflineSimulation();
      };
    } catch {
      this.isConnecting = false;
      this.scheduleReconnect();
      this.startOfflineSimulation();
    }
  }

  private scheduleReconnect() {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    if (this.reconnectTimer) return;

    this.setStatus('RECONNECTING');
    const baseDelay = Math.min(15000, 1000 * Math.pow(2, this.reconnectAttempts));
    const jitter = Math.round(Math.random() * 400);
    this.reconnectAttempts = Math.min(this.reconnectAttempts + 1, 5);

    this.reconnectTimer = globalThis.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, baseDelay + jitter);
  }

  reconnectIfDisconnected() {
    if (this.status !== 'CONNECTED' && !this.isConnecting) {
      this.reconnectAttempts = 0;
      this.connect();
    }
  }

  private startOfflineSimulation() {
    if (typeof window === 'undefined') return;
    if (this.mockInterval) return;

    this.mockInterval = globalThis.setInterval(() => {
      if (this.status === 'CONNECTED') return;
      const randomDelta = Math.random() > 0.65 ? (Math.random() > 0.5 ? 1 : -1) : 0;
      if (randomDelta !== 0) {
        this.notify({
          currentCapacity: 1845 + randomDelta,
          totalCapacity: 2500,
          occupancyPercent: Math.round(((1845 + randomDelta) / 2500) * 100),
          isLiveWs: false,
        });
      }
    }, 5000);
  }

  private stopMockSimulation() {
    if (this.mockInterval) {
      clearInterval(this.mockInterval);
      this.mockInterval = null;
    }
  }

  subscribe(cb: TelemetryCallback) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  subscribeStatus(cb: WsStatusCallback) {
    this.statusListeners.add(cb);
    cb(this.status);
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  notify(data: any) {
    this.listeners.forEach((cb) => cb(data));
  }

  send(data: any) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  getIsLive(): boolean {
    return this.status === 'CONNECTED';
  }

  getStatus(): WebSocketConnectionState {
    return this.status;
  }
}

export const telemetryWs = new TelemetryWebSocketClient();
