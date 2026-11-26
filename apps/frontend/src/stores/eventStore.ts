import { create } from 'zustand';
import { ApiClient, telemetryWs, type ServerTicketDto, type ServerEventDto } from '../lib/api/client';

export type TicketTier = 'General' | 'VIP' | 'Backstage';
export type TicketState = 'VALID' | 'USED' | 'TRANSFERRED' | 'EXPIRED';

export interface VoucherItem {
  id: string;
  type: 'MERCH_DISCOUNT' | 'DRINK_PASS' | 'SNACK_PASS';
  status: 'ISSUED' | 'REDEEMED' | 'CANCELLED';
  redeemedAt?: string;
}

export interface TicketItem {
  id: string;
  eventId: string;
  eventTitle: string;
  ownerId: string;
  tier: TicketTier;
  price: number;
  buyerName: string;
  buyerDni: string;
  status: TicketState;
  qrToken: string;
  issuedAt: string;
  expiresInSeconds: number;
  transactionId?: string;
  voucher?: VoucherItem;
}

export interface GateLogEntry {
  id: string;
  ticketId: string;
  attendeeName: string;
  tier: string;
  gate: string;
  timestamp: string;
  status: 'VALID' | 'USED' | 'TRANSFERRED' | 'EXPIRED' | 'INVALID_CODE' | 'EGRESS';
  reason: string;
  nationalId?: string;
  currentCapacity?: number;
  totalCapacity?: number;
  occupancyPercentage?: number;
  alertLevel?: string;
}

export interface VisionCheckOutRecord {
  exitedCount: number;
  previousCapacity: number;
  currentCapacity: number;
  totalCapacity: number;
  occupancyPercentage: number;
  alertLevel: string;
  timestamp: string;
  source: 'live' | 'mock';
}

export interface EventState {
  events: ServerEventDto[];
  eventId: string;
  eventTitle: string;
  venueName: string;
  eventDate: string;
  ticketPrice: number;
  totalCapacity: number;
  currentCapacity: number;
  alertLevel: 'NORMAL' | 'WARNING_SATURATION' | 'CRITICAL_SATURATION';
  ticketsAvailable: {
    General: number;
    VIP: number;
    Backstage: number;
  };
  userTickets: TicketItem[];
  gateLogs: GateLogEntry[];
  lastScanResult: GateLogEntry | null;
  lastVisionCheckOut: VisionCheckOutRecord | null;
  isHydrating: boolean;
  hasHydratedLive: boolean;

  // Actions
  hydrateFromBackend: () => Promise<{ isLive: boolean; unauthorized?: boolean }>;
  purchaseTickets: (
    tier: TicketTier,
    quantity: number,
    buyerName: string,
    buyerDni: string
  ) => Promise<{ success: boolean; ticketIds: string[]; transactionId?: string; error?: string; source?: 'live' | 'mock' }>;
  rotateQrToken: (ticketId: string) => Promise<{ success: boolean; error?: string }>;
  resellTicket: (
    ticketId: string,
    newOwnerId: string,
    newNationalId: string,
    resalePrice: number
  ) => Promise<{ success: boolean; transactionId?: string; newTicketId?: string; error?: string }>;
  redeemVoucher: (ticketId: string, voucherId: string) => Promise<{ success: boolean; error?: string }>;
  validateGateAccess: (qrToken: string) => Promise<GateLogEntry>;
  triggerVisionCheckOut: (count?: number) => Promise<VisionCheckOutRecord>;
  syncTelemetryFromBackend: () => Promise<boolean>;
  simulateBurstEntry: (count?: number) => void;
  simulateExit: (count?: number) => void;
  resetCapacity: () => void;
  clearLastScanResult: () => void;
}

const computeAlertLevel = (currentCapacity: number, totalCapacity: number): EventState['alertLevel'] => {
  if (totalCapacity <= 0) return 'NORMAL';
  const pct = (currentCapacity / totalCapacity) * 100;
  if (pct >= 90) return 'CRITICAL_SATURATION';
  if (pct >= 80) return 'WARNING_SATURATION';
  return 'NORMAL';
};

const normalizeTierFromServer = (serverTier: ServerTicketDto['ticketTier']): TicketTier => {
  if (serverTier === 'VIP') return 'VIP';
  if (serverTier === 'BACKSTAGE') return 'Backstage';
  return 'General';
};

const normalizeStatusFromServer = (serverStatus: ServerTicketDto['status']): TicketState => {
  if (serverStatus === 'USED') return 'USED';
  if (serverStatus === 'TRANSFERRED') return 'TRANSFERRED';
  if (serverStatus === 'REVOKED') return 'EXPIRED';
  return 'VALID';
};

const generateMockQrToken = (ticketId: string, tier: string, dni: string): string => {
  const nonce = Math.random().toString(36).substring(2, 10).toUpperCase();
  const payload = {
    sub: ticketId,
    aud: 'evt_demo_fest_2026',
    tier,
    dni,
    nonce,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 300,
  };
  const encoded = btoa(JSON.stringify(payload));
  const signature = Array.from(nonce)
    .map((c) => c.charCodeAt(0).toString(16))
    .join('')
    .slice(0, 16);
  return `eyJhbGciOiJIUzI1NiJ9.${encoded}.${signature}`;
};

const SANDBOX_TICKETS: TicketItem[] = [
  {
    id: 'tck_vip_pass_001',
    eventId: 'evt_demo_fest_2026',
    eventTitle: 'EventPulse Global Summit 2026',
    ownerId: 'usr_attendee_001',
    tier: 'VIP',
    price: 120,
    buyerName: 'Alex Rivera',
    buyerDni: '74839201',
    status: 'VALID',
    qrToken: generateMockQrToken('tck_vip_pass_001', 'VIP', '74839201'),
    issuedAt: new Date(Date.now() - 3600000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    expiresInSeconds: 300,
    transactionId: 'txn_sandbox_001',
    voucher: { id: 'vch_sandbox_001', type: 'MERCH_DISCOUNT', status: 'ISSUED' },
  },
  {
    id: 'tck_gen_pass_002',
    eventId: 'evt_demo_fest_2026',
    eventTitle: 'EventPulse Global Summit 2026',
    ownerId: 'usr_attendee_001',
    tier: 'General',
    price: 50,
    buyerName: 'Alex Rivera',
    buyerDni: '74839201',
    status: 'VALID',
    qrToken: generateMockQrToken('tck_gen_pass_002', 'General', '74839201'),
    issuedAt: new Date(Date.now() - 7200000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    expiresInSeconds: 300,
    transactionId: 'txn_sandbox_002',
    voucher: { id: 'vch_sandbox_002', type: 'DRINK_PASS', status: 'ISSUED' },
  },
];

const INITIAL_LOGS: GateLogEntry[] = [
  {
    id: 'log-001',
    ticketId: 'tck_gate_104',
    attendeeName: 'ID 65432109',
    tier: 'General',
    gate: 'North Gate #1',
    timestamp: '19:42:15',
    status: 'VALID',
    reason: 'Access granted. Cryptographic JWT verified.',
    nationalId: '65432109',
  },
  {
    id: 'log-002',
    ticketId: 'tck_gate_089',
    attendeeName: 'ID 78901234',
    tier: 'VIP',
    gate: 'VIP Fast-Track #2',
    timestamp: '19:43:02',
    status: 'VALID',
    reason: 'Access granted. VIP lounge credential verified.',
    nationalId: '78901234',
  },
];

export const useEventStore = create<EventState>((set, get) => ({
  events: [],
  eventId: 'evt_demo_fest_2026',
  eventTitle: 'EventPulse Global Summit 2026',
  venueName: 'Grand Horizon Arena • Pavilion A',
  eventDate: 'Nov 28, 2026 • 18:00 UTC',
  ticketPrice: 85,
  totalCapacity: 2500,
  currentCapacity: 1845,
  alertLevel: 'NORMAL',
  ticketsAvailable: {
    General: 240,
    VIP: 85,
    Backstage: 15,
  },
  userTickets: SANDBOX_TICKETS,
  gateLogs: INITIAL_LOGS,
  lastScanResult: null,
  lastVisionCheckOut: null,
  isHydrating: false,
  hasHydratedLive: false,

  hydrateFromBackend: async () => {
    set({ isHydrating: true });

    const eventsRes = await ApiClient.fetchEvents();
    if (eventsRes.source !== 'live' || !eventsRes.success || !eventsRes.data) {
      set({ isHydrating: false });
      return { isLive: false };
    }

    const primaryEvent =
      eventsRes.data.find((ev) => ev.id === 'evt_demo_fest_2026') || eventsRes.data[0];

    if (primaryEvent) {
      const avail = primaryEvent.availableTickets;
      set({
        events: eventsRes.data,
        eventId: primaryEvent.id,
        eventTitle: primaryEvent.title,
        ticketPrice: primaryEvent.ticketPrice || 85,
        totalCapacity: primaryEvent.totalCapacity,
        currentCapacity: primaryEvent.currentCapacity,
        alertLevel: computeAlertLevel(primaryEvent.currentCapacity, primaryEvent.totalCapacity),
        ticketsAvailable: {
          General: avail,
          VIP: Math.max(0, Math.min(avail, Math.ceil(avail * 0.6))),
          Backstage: Math.max(0, Math.min(avail, Math.ceil(avail * 0.25))),
        },
      });
    }

    // Hydrate user passes if authenticated
    let unauthorized = false;
    if (ApiClient.getToken()) {
      const ticketsRes = await ApiClient.fetchTickets();
      if (ticketsRes.statusCode === 401) {
        unauthorized = true;
      } else if (ticketsRes.source === 'live' && ticketsRes.success && ticketsRes.data) {
        const currentById = new Map(get().userTickets.map((t) => [t.id, t]));
        const mappedTickets: TicketItem[] = await Promise.all(
          [...ticketsRes.data].reverse().map(async (srv) => {
            const existing = currentById.get(srv.id);
            const normalizedStatus = normalizeStatusFromServer(srv.status);
            const normalizedTier = normalizeTierFromServer(srv.ticketTier);
            const tierPrice = normalizedTier === 'VIP' ? 120 : normalizedTier === 'Backstage' ? 250 : primaryEvent?.ticketPrice || 85;

            let qrToken = existing?.qrToken || srv.qrHash;
            let expiresInSeconds = existing?.expiresInSeconds || 300;

            if (normalizedStatus === 'VALID' && (!existing || !existing.qrToken.includes('.'))) {
              const qrRes = await ApiClient.fetchQrToken(srv.id);
              if (qrRes.success && qrRes.data?.qrToken) {
                qrToken = qrRes.data.qrToken;
                expiresInSeconds = qrRes.data.expiresIn;
              }
            }

            return {
              id: srv.id,
              eventId: srv.eventId,
              eventTitle: primaryEvent?.title || get().eventTitle,
              ownerId: srv.ownerId,
              tier: normalizedTier,
              price: tierPrice,
              buyerName: `ID ${srv.nationalId}`,
              buyerDni: srv.nationalId,
              status: normalizedStatus,
              qrToken,
              issuedAt: new Date(srv.issuedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              expiresInSeconds,
              transactionId: existing?.transactionId,
              voucher: srv.voucher
                ? {
                    id: srv.voucher.id,
                    type: srv.voucher.type,
                    status: srv.voucher.status,
                    redeemedAt: srv.voucher.redeemedAt || undefined,
                  }
                : undefined,
            };
          })
        );

        set({
          userTickets: mappedTickets,
          hasHydratedLive: true,
        });
      }
    }

    set({ isHydrating: false });
    return { isLive: true, unauthorized };
  },

  purchaseTickets: async (tier, quantity, buyerName, buyerDni) => {
    const state = get();
    const available = state.ticketsAvailable[tier];

    if (available < quantity) {
      return { success: false, ticketIds: [], error: 'Insufficient remaining inventory for selected tier.' };
    }

    const basePrice = state.hasHydratedLive ? state.ticketPrice : 50;
    const priceMap: Record<TicketTier, number> = {
      General: basePrice,
      VIP: Math.max(120, Math.round(basePrice * 1.5)),
      Backstage: Math.max(250, Math.round(basePrice * 2.5)),
    };

    const generatedIds: string[] = [];
    const newTickets: TicketItem[] = [];
    let backendAvailableAfter: number | undefined;
    let lastTxId: string | undefined;
    let lastSource: 'live' | 'mock' = 'mock';

    for (let i = 0; i < quantity; i++) {
      const response = await ApiClient.purchaseTicket({
        eventId: state.eventId,
        nationalId: buyerDni,
        ticketTier: tier,
      });

      if (!response.success || !response.data) {
        return {
          success: false,
          ticketIds: generatedIds,
          error: response.error || 'Ticket purchase failed.',
        };
      }

      lastSource = response.source;
      const d = response.data;
      const ticketId = d.ticket.id;
      generatedIds.push(ticketId);
      lastTxId = d.transactionId;

      if (response.source === 'live' && typeof d.event?.availableTickets === 'number') {
        backendAvailableAfter = d.event.availableTickets;
      }

      const qrResponse = await ApiClient.fetchQrToken(ticketId);
      const qrToken = qrResponse.data?.qrToken || generateMockQrToken(ticketId, tier, buyerDni);
      const voucherRaw = d.voucher || d.ticket.voucher;

      newTickets.push({
        id: ticketId,
        eventId: d.ticket.eventId || state.eventId,
        eventTitle: state.eventTitle,
        ownerId: d.ticket.ownerId || 'usr_attendee_001',
        tier,
        price: priceMap[tier],
        buyerName,
        buyerDni,
        status: 'VALID',
        qrToken,
        issuedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        expiresInSeconds: qrResponse.data?.expiresIn || 300,
        transactionId: d.transactionId,
        voucher: voucherRaw
          ? {
              id: voucherRaw.id,
              type: voucherRaw.type as VoucherItem['type'],
              status: (voucherRaw.status || 'ISSUED') as VoucherItem['status'],
            }
          : undefined,
      });
    }

    set((s) => ({
      ticketsAvailable:
        backendAvailableAfter !== undefined
          ? {
              General: backendAvailableAfter,
              VIP: Math.max(0, Math.min(backendAvailableAfter, Math.ceil(backendAvailableAfter * 0.6))),
              Backstage: Math.max(0, Math.min(backendAvailableAfter, Math.ceil(backendAvailableAfter * 0.25))),
            }
          : {
              ...s.ticketsAvailable,
              [tier]: Math.max(0, s.ticketsAvailable[tier] - quantity),
            },
      userTickets: [...newTickets, ...s.userTickets],
    }));

    if (lastSource === 'live') {
      void get().hydrateFromBackend();
    }

    return { success: true, ticketIds: generatedIds, transactionId: lastTxId, source: lastSource };
  },

  rotateQrToken: async (ticketId: string) => {
    const response = await ApiClient.fetchQrToken(ticketId);
    const ticket = get().userTickets.find((t) => t.id === ticketId);

    if (response.source === 'live' && !response.success) {
      return { success: false, error: response.error || 'Could not rotate QR token' };
    }

    const newToken =
      response.data?.qrToken ||
      generateMockQrToken(ticketId, ticket?.tier || 'General', ticket?.buyerDni || '00000000');

    set((state) => ({
      userTickets: state.userTickets.map((t) => {
        if (t.id === ticketId) {
          return {
            ...t,
            qrToken: newToken,
            expiresInSeconds: response.data?.expiresIn || 300,
          };
        }
        return t;
      }),
    }));

    return { success: true };
  },

  resellTicket: async (ticketId, newOwnerId, newNationalId, resalePrice) => {
    const response = await ApiClient.resellTicket(ticketId, {
      newOwnerId,
      newNationalId,
      resalePrice,
    });

    if (response.success && response.data) {
      set((state) => ({
        userTickets: state.userTickets.map((t) => {
          if (t.id === ticketId) {
            return { ...t, status: 'TRANSFERRED' as TicketState };
          }
          return t;
        }),
      }));

      if (response.source === 'live') {
        void get().hydrateFromBackend();
      }

      return {
        success: true,
        transactionId: response.data.transactionId,
        newTicketId: response.data.newTicket?.id,
      };
    }

    return {
      success: false,
      error: response.error || 'Atomic resale transfer rejected.',
    };
  },

  redeemVoucher: async (ticketId, voucherId) => {
    const response = await ApiClient.redeemVoucher(voucherId);

    if (!response.success) {
      return { success: false, error: response.error || 'Voucher redemption failed.' };
    }

    set((state) => ({
      userTickets: state.userTickets.map((t) => {
        if (t.id === ticketId && t.voucher?.id === voucherId) {
          return {
            ...t,
            voucher: {
              ...t.voucher,
              status: 'REDEEMED' as const,
              redeemedAt: response.data?.voucher?.redeemedAt || new Date().toISOString(),
            },
          };
        }
        return t;
      }),
    }));

    return { success: true };
  },

  validateGateAccess: async (qrToken: string) => {
    const nowTime = new Date().toLocaleTimeString();
    const response = await ApiClient.checkIn(qrToken);

    if (response.source === 'live') {
      let logEntry: GateLogEntry;

      if (response.success && response.data) {
        const d = response.data;
        logEntry = {
          id: `log-${Date.now()}`,
          ticketId: d.ticketId,
          attendeeName: `ID ${d.attendeeNationalId}`,
          tier: 'Verified Pass',
          gate: 'Turnstile #1',
          timestamp: nowTime,
          status: 'VALID',
          reason: 'ACCESS GRANTED: Cryptographic JWT verified. Capacity +1.',
          nationalId: d.attendeeNationalId,
          currentCapacity: d.currentCapacity,
          totalCapacity: d.totalCapacity,
          occupancyPercentage: d.occupancyPercentage,
          alertLevel: d.alertLevel,
        };

        set((s) => ({
          currentCapacity: d.currentCapacity,
          totalCapacity: d.totalCapacity,
          alertLevel: (d.alertLevel as EventState['alertLevel']) || 'NORMAL',
          userTickets: s.userTickets.map((t) =>
            t.id === d.ticketId ? { ...t, status: 'USED' as TicketState } : t
          ),
          gateLogs: [logEntry, ...s.gateLogs],
          lastScanResult: logEntry,
        }));

        telemetryWs.notify({
          currentCapacity: d.currentCapacity,
          totalCapacity: d.totalCapacity,
          occupancyPercent: d.occupancyPercentage,
          lastScan: {
            ticketId: d.ticketId,
            attendeeName: `ID ${d.attendeeNationalId}`,
            tier: 'Verified',
            status: 'VALID',
            gate: 'Turnstile #1',
            timestamp: nowTime,
          },
        });

        void get().hydrateFromBackend();
        return logEntry;
      } else {
        const errText = response.error || 'Validation failed';
        const isDuplicate = response.code === 'DOUBLE_ENTRY_VIOLATION';
        const isTransferred = errText.includes('TRANSFERRED') || errText.includes('REVOKED');
        const isExpired = errText.toLowerCase().includes('expir');

        logEntry = {
          id: `log-${Date.now()}`,
          ticketId: 'QR-CHECK',
          attendeeName: isDuplicate ? 'Duplicate Attempt' : 'Blocked Entry',
          tier: 'N/A',
          gate: 'Turnstile #1',
          timestamp: nowTime,
          status: isDuplicate
            ? 'USED'
            : isTransferred
            ? 'TRANSFERRED'
            : isExpired
            ? 'EXPIRED'
            : 'INVALID_CODE',
          reason: `ACCESS DENIED: ${errText}`,
        };

        set((s) => ({
          gateLogs: [logEntry, ...s.gateLogs],
          lastScanResult: logEntry,
        }));

        return logEntry;
      }
    }

    // Offline deterministic sandbox check-in
    const state = get();
    const query = qrToken.trim();
    const upperQuery = query.toUpperCase();

    const matchedTicket = state.userTickets.find(
      (t) => t.id.toLowerCase() === query.toLowerCase() || t.qrToken === query
    );

    let resultStatus: GateLogEntry['status'] = 'VALID';
    let resultReason = 'ACCESS GRANTED: Valid entry verified. Capacity +1.';
    let attendeeName = 'Verified Pass Holder';
    let tier = 'General';
    let ticketId = query.substring(0, 20);

    if (matchedTicket) {
      ticketId = matchedTicket.id;
      attendeeName = matchedTicket.buyerName;
      tier = matchedTicket.tier;

      if (matchedTicket.status === 'USED') {
        resultStatus = 'USED';
        resultReason = 'ACCESS DENIED: Pass already scanned. DOUBLE_ENTRY_VIOLATION.';
      } else if (matchedTicket.status === 'TRANSFERRED') {
        resultStatus = 'TRANSFERRED';
        resultReason = 'ACCESS DENIED: Pass transferred via atomic resale. Credential revoked.';
      } else if (matchedTicket.status === 'EXPIRED') {
        resultStatus = 'EXPIRED';
        resultReason = 'ACCESS DENIED: Dynamic QR expired. Attendee must refresh pass.';
      } else {
        resultStatus = 'VALID';
        resultReason = 'ACCESS GRANTED: Cryptographic code verified. Capacity +1.';

        const nextCap = Math.min(state.totalCapacity, state.currentCapacity + 1);
        set((s) => ({
          userTickets: s.userTickets.map((t) =>
            t.id === ticketId ? { ...t, status: 'USED' as TicketState } : t
          ),
          currentCapacity: nextCap,
          alertLevel: computeAlertLevel(nextCap, s.totalCapacity),
        }));

        telemetryWs.notify({
          currentCapacity: nextCap,
          totalCapacity: state.totalCapacity,
          occupancyPercent: Math.round((nextCap / state.totalCapacity) * 100),
          lastScan: {
            ticketId,
            attendeeName,
            tier,
            status: 'VALID',
            gate: 'Turnstile #1',
            timestamp: nowTime,
          },
        });
      }
    } else if (upperQuery.includes('DUPLICATE') || upperQuery.includes('DUP')) {
      resultStatus = 'USED';
      resultReason = 'ACCESS DENIED: Duplicate pass detected (DOUBLE_ENTRY_VIOLATION).';
      attendeeName = 'Duplicate Attempt';
    } else if (upperQuery.includes('RESOLD') || upperQuery.includes('TRANSFERRED') || upperQuery.includes('REVOKED')) {
      resultStatus = 'TRANSFERRED';
      resultReason = 'ACCESS DENIED: Pass revoked after atomic resale.';
      attendeeName = 'Revoked Credential';
    } else if (upperQuery.includes('EXPIRED')) {
      resultStatus = 'EXPIRED';
      resultReason = 'ACCESS DENIED: Ephemeral JWT QR expired.';
      attendeeName = 'Expired Credential';
    } else if (query.length < 10) {
      resultStatus = 'INVALID_CODE';
      resultReason = 'ACCESS DENIED: Unrecognized token or malformed signature.';
      attendeeName = 'Unknown';
    } else {
      resultStatus = 'VALID';
      resultReason = 'ACCESS GRANTED: Sandbox token verified. Capacity +1.';
      attendeeName = `Token ${query.substring(0, 8)}...`;
      const nextCap = Math.min(state.totalCapacity, state.currentCapacity + 1);
      set((s) => ({
        currentCapacity: nextCap,
        alertLevel: computeAlertLevel(nextCap, s.totalCapacity),
      }));
    }

    const logEntry: GateLogEntry = {
      id: `log-${Date.now()}`,
      ticketId,
      attendeeName,
      tier,
      gate: 'Turnstile #1',
      timestamp: nowTime,
      status: resultStatus,
      reason: resultReason,
      currentCapacity: get().currentCapacity,
      totalCapacity: get().totalCapacity,
      occupancyPercentage: Math.round((get().currentCapacity / Math.max(1, get().totalCapacity)) * 100),
      alertLevel: get().alertLevel,
    };

    set((s) => ({
      gateLogs: [logEntry, ...s.gateLogs],
      lastScanResult: logEntry,
    }));

    return logEntry;
  },

  triggerVisionCheckOut: async (count = 1) => {
    const state = get();
    const egressCount = Math.max(1, count);
    const response = await ApiClient.visionCheckOut({
      eventId: state.eventId,
      count: egressCount,
    });

    const nowTime = new Date().toLocaleTimeString();

    if (response.success && response.source === 'live' && response.data) {
      const d = response.data;
      const record: VisionCheckOutRecord = {
        exitedCount: d.exitedCount,
        previousCapacity: d.previousCapacity,
        currentCapacity: d.currentCapacity,
        totalCapacity: d.totalCapacity,
        occupancyPercentage: d.occupancyPercentage,
        alertLevel: d.alertLevel,
        timestamp: nowTime,
        source: 'live',
      };

      const logEntry: GateLogEntry = {
        id: `log-exit-${Date.now()}`,
        ticketId: `EXIT-${d.exitedCount}`,
        attendeeName: 'CAMERA_VISION_EXIT',
        tier: 'EGRESS',
        gate: 'Perimeter Vision Cam',
        timestamp: nowTime,
        status: 'EGRESS',
        reason: `Vision camera egress recorded (-${d.exitedCount}). Occupancy: ${d.currentCapacity}/${d.totalCapacity}.`,
        currentCapacity: d.currentCapacity,
        totalCapacity: d.totalCapacity,
        occupancyPercentage: d.occupancyPercentage,
        alertLevel: d.alertLevel,
      };

      set((s) => ({
        currentCapacity: d.currentCapacity,
        totalCapacity: d.totalCapacity,
        alertLevel: (d.alertLevel as EventState['alertLevel']) || computeAlertLevel(d.currentCapacity, d.totalCapacity),
        gateLogs: [logEntry, ...s.gateLogs],
        lastVisionCheckOut: record,
      }));

      telemetryWs.notify({
        currentCapacity: d.currentCapacity,
        totalCapacity: d.totalCapacity,
        occupancyPercent: d.occupancyPercentage,
        lastScan: {
          ticketId: `EXIT-${d.exitedCount}`,
          attendeeName: 'Vision Camera Egress',
          tier: 'EXIT',
          status: 'EGRESS',
          gate: 'Perimeter Cam',
          timestamp: nowTime,
        },
      });

      return record;
    }

    // Offline sandbox fallback
    const previousCapacity = state.currentCapacity;
    const newCapacity = Math.max(0, previousCapacity - egressCount);
    const occupancyPercentage = Number(((newCapacity / Math.max(1, state.totalCapacity)) * 100).toFixed(2));
    const alertLevel = computeAlertLevel(newCapacity, state.totalCapacity);

    const fallbackRecord: VisionCheckOutRecord = {
      exitedCount: egressCount,
      previousCapacity,
      currentCapacity: newCapacity,
      totalCapacity: state.totalCapacity,
      occupancyPercentage,
      alertLevel,
      timestamp: nowTime,
      source: 'mock',
    };

    const logEntry: GateLogEntry = {
      id: `log-exit-${Date.now()}`,
      ticketId: `EXIT-${egressCount}`,
      attendeeName: 'CAMERA_VISION_EXIT',
      tier: 'EGRESS',
      gate: 'Perimeter Vision Cam (Sandbox)',
      timestamp: nowTime,
      status: 'EGRESS',
      reason: `Simulated vision egress recorded (-${egressCount}). Occupancy: ${newCapacity}/${state.totalCapacity}.`,
      currentCapacity: newCapacity,
      totalCapacity: state.totalCapacity,
      occupancyPercentage,
      alertLevel,
    };

    set((s) => ({
      currentCapacity: newCapacity,
      alertLevel,
      gateLogs: [logEntry, ...s.gateLogs],
      lastVisionCheckOut: fallbackRecord,
    }));

    telemetryWs.notify({
      currentCapacity: newCapacity,
      totalCapacity: state.totalCapacity,
      occupancyPercent: Math.round(occupancyPercentage),
      lastScan: {
        ticketId: `EXIT-${egressCount}`,
        attendeeName: 'Vision Camera Egress',
        tier: 'EXIT',
        status: 'EGRESS',
        gate: 'Perimeter Cam',
        timestamp: nowTime,
      },
    });

    return fallbackRecord;
  },

  syncTelemetryFromBackend: async () => {
    const response = await ApiClient.fetchTelemetry(get().eventId);
    if (response.success && response.data) {
      const d = response.data;
      set((s) => ({
        eventTitle: d.title || s.eventTitle,
        currentCapacity: d.currentCapacity,
        totalCapacity: d.totalCapacity,
        alertLevel: (d.alertLevel as EventState['alertLevel']) || 'NORMAL',
      }));
      return true;
    }
    return false;
  },

  simulateBurstEntry: (count = 5) => {
    set((s) => {
      const newCap = Math.min(s.totalCapacity + 50, s.currentCapacity + count);
      const nextAlert = computeAlertLevel(newCap, s.totalCapacity);
      telemetryWs.notify({
        currentCapacity: newCap,
        totalCapacity: s.totalCapacity,
        occupancyPercent: Math.round((newCap / Math.max(1, s.totalCapacity)) * 100),
      });
      return { currentCapacity: newCap, alertLevel: nextAlert };
    });
  },

  simulateExit: (count = 3) => {
    set((s) => {
      const newCap = Math.max(0, s.currentCapacity - count);
      const nextAlert = computeAlertLevel(newCap, s.totalCapacity);
      telemetryWs.notify({
        currentCapacity: newCap,
        totalCapacity: s.totalCapacity,
        occupancyPercent: Math.round((newCap / Math.max(1, s.totalCapacity)) * 100),
      });
      return { currentCapacity: newCap, alertLevel: nextAlert };
    });
  },

  resetCapacity: () => {
    set((s) => {
      telemetryWs.notify({
        currentCapacity: 0,
        totalCapacity: s.totalCapacity,
        occupancyPercent: 0,
      });
      return { currentCapacity: 0, alertLevel: 'NORMAL' };
    });
  },

  clearLastScanResult: () => {
    set({ lastScanResult: null });
  },
}));
