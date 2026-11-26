import { create } from 'zustand';
import { ApiClient, telemetryWs } from '../lib/api/client';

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
  status: 'VALID' | 'USED' | 'TRANSFERRED' | 'EXPIRED' | 'INVALID_CODE';
  reason: string;
  nationalId?: string;
  currentCapacity?: number;
  totalCapacity?: number;
  occupancyPercentage?: number;
  alertLevel?: string;
}

export interface EventState {
  eventId: string;
  eventTitle: string;
  venueName: string;
  eventDate: string;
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

  // Actions
  purchaseTickets: (
    tier: TicketTier,
    quantity: number,
    buyerName: string,
    buyerDni: string
  ) => Promise<{ success: boolean; ticketIds: string[]; error?: string }>;
  rotateQrToken: (ticketId: string) => Promise<void>;
  resellTicket: (
    ticketId: string,
    newOwnerId: string,
    newNationalId: string,
    resalePrice: number
  ) => Promise<{ success: boolean; transactionId?: string; newTicketId?: string; error?: string }>;
  redeemVoucher: (ticketId: string, voucherId: string) => Promise<{ success: boolean; error?: string }>;
  validateGateAccess: (qrToken: string) => Promise<GateLogEntry>;
  syncTelemetryFromBackend: () => Promise<boolean>;
  simulateBurstEntry: (count?: number) => void;
  simulateExit: (count?: number) => void;
  resetCapacity: () => void;
  clearLastScanResult: () => void;
}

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
  const signature = Array.from(nonce).map((c) => c.charCodeAt(0).toString(16)).join('').slice(0, 16);
  return `eyJhbGciOiJIUzI1NiJ9.${encoded}.${signature}`;
};

const INITIAL_TICKETS: TicketItem[] = [
  {
    id: 'tck_demo_vip_001',
    eventId: 'evt_demo_fest_2026',
    eventTitle: 'USIL Tech & Music Fest 2026',
    tier: 'VIP',
    price: 120,
    buyerName: 'Carlos Mendoza',
    buyerDni: '72849102',
    status: 'VALID',
    qrToken: generateMockQrToken('tck_demo_vip_001', 'VIP', '72849102'),
    issuedAt: new Date(Date.now() - 3600000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    expiresInSeconds: 300,
    transactionId: 'txn_demo_001',
    voucher: { id: 'vch_demo_001', type: 'MERCH_DISCOUNT', status: 'ISSUED' },
  },
  {
    id: 'tck_demo_gen_002',
    eventId: 'evt_demo_fest_2026',
    eventTitle: 'USIL Tech & Music Fest 2026',
    tier: 'General',
    price: 50,
    buyerName: 'Carlos Mendoza',
    buyerDni: '72849102',
    status: 'VALID',
    qrToken: generateMockQrToken('tck_demo_gen_002', 'General', '72849102'),
    issuedAt: new Date(Date.now() - 7200000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    expiresInSeconds: 300,
    transactionId: 'txn_demo_002',
    voucher: { id: 'vch_demo_002', type: 'DRINK_PASS', status: 'ISSUED' },
  },
];

const INITIAL_LOGS: GateLogEntry[] = [
  {
    id: 'log-001',
    ticketId: 'tck_demo_gen_100',
    attendeeName: 'Andrea Rojas',
    tier: 'General',
    gate: 'Turnstile #1 (North Gate)',
    timestamp: '19:42:15',
    status: 'VALID',
    reason: 'Access granted. JWT signature verified.',
    nationalId: '65432109',
  },
  {
    id: 'log-002',
    ticketId: 'tck_demo_vip_045',
    attendeeName: 'Diego Salcedo',
    tier: 'VIP',
    gate: 'Turnstile #2 (VIP Access)',
    timestamp: '19:43:02',
    status: 'VALID',
    reason: 'Access granted. VIP zone enabled.',
    nationalId: '78901234',
  },
];

export const useEventStore = create<EventState>((set, get) => ({
  eventId: 'evt_demo_fest_2026',
  eventTitle: 'USIL Tech & Music Fest 2026',
  venueName: 'Estadio Principal Campus Arona',
  eventDate: 'Sábado 28 Nov 2026 - 18:00 hrs',
  totalCapacity: 2500,
  currentCapacity: 1845,
  alertLevel: 'NORMAL',
  ticketsAvailable: {
    General: 240,
    VIP: 85,
    Backstage: 15,
  },
  userTickets: INITIAL_TICKETS,
  gateLogs: INITIAL_LOGS,
  lastScanResult: null,

  purchaseTickets: async (tier, quantity, buyerName, buyerDni) => {
    const state = get();
    const available = state.ticketsAvailable[tier];

    if (available < quantity) {
      return { success: false, ticketIds: [], error: 'Not enough tickets available' };
    }

    const priceMap: Record<TicketTier, number> = { General: 50, VIP: 120, Backstage: 250 };
    const generatedIds: string[] = [];
    const newTickets: TicketItem[] = [];
    let backendAvailableAfter: number | undefined;

    for (let i = 0; i < quantity; i++) {
      const response = await ApiClient.purchaseTicket({
        nationalId: buyerDni,
        ticketTier: tier,
      });

      if (!response.success || !response.data) {
        return {
          success: false,
          ticketIds: generatedIds,
          error: response.error || 'Ticket purchase failed',
        };
      }

      const d = response.data;
      const ticketId = d.ticket.id;
      generatedIds.push(ticketId);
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

    set({
      ticketsAvailable: {
        ...state.ticketsAvailable,
        [tier]: backendAvailableAfter !== undefined ? backendAvailableAfter : state.ticketsAvailable[tier] - quantity,
      },
      userTickets: [...newTickets, ...state.userTickets],
    });

    return { success: true, ticketIds: generatedIds };
  },

  rotateQrToken: async (ticketId: string) => {
    const response = await ApiClient.fetchQrToken(ticketId);
    const ticket = get().userTickets.find((t) => t.id === ticketId);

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
      return {
        success: true,
        transactionId: response.data.transactionId,
        newTicketId: response.data.newTicket?.id,
      };
    }

    return {
      success: false,
      error: response.error || 'Atomic resale transfer rejected',
    };
  },

  redeemVoucher: async (ticketId, voucherId) => {
    const response = await ApiClient.redeemVoucher(voucherId);

    if (!response.success) {
      return { success: false, error: response.error || 'Voucher redemption failed' };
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
          attendeeName: `DNI ${d.attendeeNationalId}`,
          tier: 'Verified Pass',
          gate: 'Turnstile #1 (Main Gate)',
          timestamp: nowTime,
          status: 'VALID',
          reason: 'ACCESS GRANTED: Cryptographic signature verified. Capacity +1.',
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
            attendeeName: `DNI ${d.attendeeNationalId}`,
            tier: 'Verified',
            status: 'VALID',
            gate: 'Turnstile #1',
            timestamp: nowTime,
          },
        });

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
          gate: 'Turnstile #1 (Main Gate)',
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

    // Mock fallback for offline demo
    const state = get();
    const query = qrToken.trim();
    const upperQuery = query.toUpperCase();

    const matchedTicket = state.userTickets.find(
      (t) => t.id.toLowerCase() === query.toLowerCase() || t.qrToken === query
    );

    let resultStatus: GateLogEntry['status'] = 'VALID';
    let resultReason = 'ACCESS GRANTED: Valid entry. Capacity +1.';
    let attendeeName = 'Registered Attendee';
    let tier = 'General';
    let ticketId = query.substring(0, 20);

    if (matchedTicket) {
      ticketId = matchedTicket.id;
      attendeeName = matchedTicket.buyerName;
      tier = matchedTicket.tier;

      if (matchedTicket.status === 'USED') {
        resultStatus = 'USED';
        resultReason = 'ACCESS DENIED: Ticket already scanned. DOUBLE_ENTRY_VIOLATION.';
      } else if (matchedTicket.status === 'TRANSFERRED') {
        resultStatus = 'TRANSFERRED';
        resultReason = 'ACCESS DENIED: Ticket was transferred/resold. Original revoked.';
      } else if (matchedTicket.status === 'EXPIRED') {
        resultStatus = 'EXPIRED';
        resultReason = 'ACCESS DENIED: QR token expired. Attendee must refresh.';
      } else {
        resultStatus = 'VALID';
        resultReason = 'ACCESS GRANTED: Cryptographic code valid. Capacity +1.';

        set((s) => ({
          userTickets: s.userTickets.map((t) =>
            t.id === ticketId ? { ...t, status: 'USED' as TicketState } : t
          ),
          currentCapacity: Math.min(s.totalCapacity, s.currentCapacity + 1),
        }));

        telemetryWs.notify({
          currentCapacity: state.currentCapacity + 1,
          totalCapacity: state.totalCapacity,
          occupancyPercent: Math.round(((state.currentCapacity + 1) / state.totalCapacity) * 100),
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
      resultReason = 'ACCESS DENIED: Duplicate ticket detected (DOUBLE_ENTRY_VIOLATION).';
      attendeeName = 'Duplicate Attempt';
    } else if (upperQuery.includes('RESOLD') || upperQuery.includes('TRANSFERRED') || upperQuery.includes('REVOKED')) {
      resultStatus = 'TRANSFERRED';
      resultReason = 'ACCESS DENIED: Ticket transferred/revoked via atomic resale.';
      attendeeName = 'Revoked Ticket';
    } else if (upperQuery.includes('EXPIRED')) {
      resultStatus = 'EXPIRED';
      resultReason = 'ACCESS DENIED: QR token expired.';
      attendeeName = 'Expired Token';
    } else if (query.length < 10) {
      resultStatus = 'INVALID_CODE';
      resultReason = 'ACCESS DENIED: Unrecognized code or corrupted hash.';
      attendeeName = 'Unknown';
    } else {
      resultStatus = 'VALID';
      resultReason = 'ACCESS GRANTED: Token verified (mock). Capacity +1.';
      attendeeName = `Token ${query.substring(0, 8)}...`;
      set((s) => ({
        currentCapacity: Math.min(s.totalCapacity, s.currentCapacity + 1),
      }));
    }

    const logEntry: GateLogEntry = {
      id: `log-${Date.now()}`,
      ticketId,
      attendeeName,
      tier,
      gate: 'Turnstile #1 (Main Gate)',
      timestamp: nowTime,
      status: resultStatus,
      reason: resultReason,
    };

    set((s) => ({
      gateLogs: [logEntry, ...s.gateLogs],
      lastScanResult: logEntry,
    }));

    return logEntry;
  },

  syncTelemetryFromBackend: async () => {
    const response = await ApiClient.fetchTelemetry();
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
      telemetryWs.notify({
        currentCapacity: newCap,
        totalCapacity: s.totalCapacity,
        occupancyPercent: Math.round((newCap / s.totalCapacity) * 100),
      });
      return { currentCapacity: newCap };
    });
  },

  simulateExit: (count = 3) => {
    set((s) => {
      const newCap = Math.max(0, s.currentCapacity - count);
      telemetryWs.notify({
        currentCapacity: newCap,
        totalCapacity: s.totalCapacity,
        occupancyPercent: Math.round((newCap / s.totalCapacity) * 100),
      });
      return { currentCapacity: newCap };
    });
  },

  resetCapacity: () => {
    set((s) => {
      telemetryWs.notify({
        currentCapacity: 0,
        totalCapacity: s.totalCapacity,
        occupancyPercent: 0,
      });
      return { currentCapacity: 0 };
    });
  },

  clearLastScanResult: () => {
    set({ lastScanResult: null });
  },
}));
