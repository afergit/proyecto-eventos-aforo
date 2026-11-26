import { create } from 'zustand';
import { telemetryWs } from '../lib/api/client';

export type TicketTier = 'General' | 'VIP' | 'Backstage';
export type TicketState = 'VALID' | 'USED' | 'RESOLD' | 'EXPIRED';

export interface TicketItem {
  id: string;
  eventId: string;
  eventTitle: string;
  tier: TicketTier;
  price: number;
  buyerName: string;
  buyerDni: string;
  status: TicketState;
  qrHash: string;
  issuedAt: string;
  expiresInSeconds: number;
  nonce: string;
}

export interface GateLogEntry {
  id: string;
  ticketId: string;
  attendeeName: string;
  tier: TicketTier;
  gate: string;
  timestamp: string;
  status: TicketState | 'INVALID_CODE';
  reason: string;
}

export interface EventState {
  eventId: string;
  eventTitle: string;
  venueName: string;
  eventDate: string;
  totalCapacity: number;
  currentCapacity: number;
  ticketsAvailable: {
    General: number;
    VIP: number;
    Backstage: number;
  };
  userTickets: TicketItem[];
  gateLogs: GateLogEntry[];
  lastScanResult: GateLogEntry | null;

  // Actions
  purchaseTickets: (tier: TicketTier, quantity: number, buyerName: string, buyerDni: string, voucher?: string) => Promise<{ success: boolean; ticketIds: string[] }>;
  rotateQrHash: (ticketId: string) => void;
  listTicketForResale: (ticketId: string, resalePrice: number) => void;
  validateGateAccess: (ticketIdOrHash: string) => GateLogEntry;
  simulateBurstEntry: (count?: number) => void;
  simulateExit: (count?: number) => void;
  resetCapacity: () => void;
  clearLastScanResult: () => void;
}

const generateMockQrJwt = (ticketId: string, tier: string, dni: string): { hash: string; nonce: string } => {
  const nonce = Math.random().toString(36).substring(2, 10).toUpperCase();
  const payload = {
    sub: ticketId,
    aud: 'evt-usil-2026',
    tier,
    dni,
    nonce,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 30,
  };
  const encoded = btoa(JSON.stringify(payload));
  const signature = Array.from(nonce).map((c) => c.charCodeAt(0).toString(16)).join('').slice(0, 16);
  return {
    hash: `eyJhbGciOiJIUzI1NiJ9.${encoded}.${signature}`,
    nonce,
  };
};

const INITIAL_TICKETS: TicketItem[] = [
  {
    id: 'TCK-USIL-VIP-701',
    eventId: 'evt-usil-2026',
    eventTitle: 'USIL Tech & Music Fest 2026',
    tier: 'VIP',
    price: 120,
    buyerName: 'Carlos Mendoza',
    buyerDni: '72849102',
    status: 'VALID',
    qrHash: generateMockQrJwt('TCK-USIL-VIP-701', 'VIP', '72849102').hash,
    issuedAt: new Date(Date.now() - 3600000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    expiresInSeconds: 30,
    nonce: '7F9A2B1C',
  },
  {
    id: 'TCK-USIL-GEN-304',
    eventId: 'evt-usil-2026',
    eventTitle: 'USIL Tech & Music Fest 2026',
    tier: 'General',
    price: 50,
    buyerName: 'Carlos Mendoza',
    buyerDni: '72849102',
    status: 'VALID',
    qrHash: generateMockQrJwt('TCK-USIL-GEN-304', 'General', '72849102').hash,
    issuedAt: new Date(Date.now() - 7200000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    expiresInSeconds: 30,
    nonce: '3D4E5F6A',
  },
];

const INITIAL_LOGS: GateLogEntry[] = [
  {
    id: 'log-001',
    ticketId: 'TCK-USIL-GEN-102',
    attendeeName: 'Andrea Rojas',
    tier: 'General',
    gate: 'Torniquete 1 (Puerta Norte)',
    timestamp: '19:42:15',
    status: 'VALID',
    reason: 'Acceso autorizado. Firma JWT verificada.',
  },
  {
    id: 'log-002',
    ticketId: 'TCK-USIL-VIP-045',
    attendeeName: 'Diego Salcedo',
    tier: 'VIP',
    gate: 'Torniquete 2 (VIP Access)',
    timestamp: '19:43:02',
    status: 'VALID',
    reason: 'Acceso autorizado. Zona VIP habilitada.',
  },
  {
    id: 'log-003',
    ticketId: 'TCK-USIL-GEN-102',
    attendeeName: 'Intruso / Duplicado',
    tier: 'General',
    gate: 'Torniquete 3 (Puerta Sur)',
    timestamp: '19:44:18',
    status: 'USED',
    reason: '¡Alerta de Fraude! Entrada ya escaneada previamente a las 19:42:15.',
  },
];

export const useEventStore = create<EventState>((set, get) => ({
  eventId: 'evt-usil-2026',
  eventTitle: 'USIL Tech & Music Fest 2026',
  venueName: 'Estadio Principal Campus Arona',
  eventDate: 'Sábado 28 Nov 2026 - 18:00 hrs',
  totalCapacity: 2500,
  currentCapacity: 1845,
  ticketsAvailable: {
    General: 240,
    VIP: 85,
    Backstage: 15,
  },
  userTickets: INITIAL_TICKETS,
  gateLogs: INITIAL_LOGS,
  lastScanResult: null,

  purchaseTickets: async (tier, quantity, buyerName, buyerDni, _voucher) => {
    const state = get();
    const available = state.ticketsAvailable[tier];

    // Optimistic Concurrency Check (OCC rule)
    if (available < quantity) {
      return { success: false, ticketIds: [] };
    }

    const priceMap: Record<TicketTier, number> = { General: 50, VIP: 120, Backstage: 250 };
    const newTickets: TicketItem[] = [];
    const generatedIds: string[] = [];

    for (let i = 0; i < quantity; i++) {
      const id = `TCK-USIL-${tier.substring(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
      const { hash, nonce } = generateMockQrJwt(id, tier, buyerDni);
      generatedIds.push(id);
      newTickets.push({
        id,
        eventId: state.eventId,
        eventTitle: state.eventTitle,
        tier,
        price: priceMap[tier],
        buyerName,
        buyerDni,
        status: 'VALID',
        qrHash: hash,
        issuedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        expiresInSeconds: 30,
        nonce,
      });
    }

    set({
      ticketsAvailable: {
        ...state.ticketsAvailable,
        [tier]: state.ticketsAvailable[tier] - quantity,
      },
      userTickets: [...newTickets, ...state.userTickets],
    });

    return { success: true, ticketIds: generatedIds };
  },

  rotateQrHash: (ticketId: string) => {
    set((state) => ({
      userTickets: state.userTickets.map((t) => {
        if (t.id === ticketId) {
          const { hash, nonce } = generateMockQrJwt(t.id, t.tier, t.buyerDni);
          return {
            ...t,
            qrHash: hash,
            nonce,
            expiresInSeconds: 30,
          };
        }
        return t;
      }),
    }));
  },

  listTicketForResale: (ticketId: string, resalePrice: number) => {
    set((state) => ({
      userTickets: state.userTickets.map((t) => {
        if (t.id === ticketId) {
          return {
            ...t,
            status: 'RESOLD',
            resalePrice,
          };
        }
        return t;
      }),
    }));
  },

  validateGateAccess: (ticketIdOrHash: string) => {
    const state = get();
    const query = ticketIdOrHash.trim();
    const nowTime = new Date().toLocaleTimeString();

    // Look up in tickets
    const matchedTicket = state.userTickets.find(
      (t) => t.id.toLowerCase() === query.toLowerCase() || t.qrHash === query
    );

    let resultStatus: GateLogEntry['status'] = 'VALID';
    let resultReason = 'Acceso concedido. Entrada válida y vigente.';
    let attendeeName = 'Asistente Registrado';
    let tier: TicketTier = 'General';
    let ticketId = query.toUpperCase();

    if (matchedTicket) {
      ticketId = matchedTicket.id;
      attendeeName = matchedTicket.buyerName;
      tier = matchedTicket.tier;

      if (matchedTicket.status === 'USED') {
        resultStatus = 'USED';
        resultReason = 'ACCESO DENEGADO: Entrada ya fue escaneada previamente.';
      } else if (matchedTicket.status === 'RESOLD') {
        resultStatus = 'RESOLD';
        resultReason = 'ACCESO DENEGADO: Entrada transferida o en pool de reventa antifraude.';
      } else if (matchedTicket.status === 'EXPIRED') {
        resultStatus = 'EXPIRED';
        resultReason = 'ACCESO DENEGADO: El código QR expiró (debe refrescar la app).';
      } else {
        // Mark as used and increment live capacity!
        resultStatus = 'VALID';
        resultReason = 'ACCESO PERMITIDO: Código criptográfico válido. Aforo +1.';
        
        // Update ticket to USED
        set((s) => ({
          userTickets: s.userTickets.map((t) => (t.id === ticketId ? { ...t, status: 'USED' } : t)),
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
            gate: 'Torniquete 1',
            timestamp: nowTime,
          },
        });
      }
    } else if (query.includes('DUPLICATE') || query.includes('dup')) {
      resultStatus = 'USED';
      resultReason = 'ACCESO DENEGADO: Ticket duplicado detectado.';
      attendeeName = 'Intento de Copia';
    } else if (query.includes('EXPIRED') || query.includes('exp')) {
      resultStatus = 'EXPIRED';
      resultReason = 'ACCESO DENEGADO: Token QR temporal expirado.';
      attendeeName = 'Token Caducado';
    } else if (query.length < 5) {
      resultStatus = 'INVALID_CODE';
      resultReason = 'ACCESO DENEGADO: Código irreconocible o hash corrupto.';
      attendeeName = 'Desconocido';
    } else {
      // Valid voucher / fast check-in pass
      resultStatus = 'VALID';
      resultReason = 'ACCESO PERMITIDO: Voucher corporativo / convenio verificado.';
      attendeeName = `Voucher ${query.substring(0, 8)}`;
      set((s) => ({
        currentCapacity: Math.min(s.totalCapacity, s.currentCapacity + 1),
      }));
    }

    const logEntry: GateLogEntry = {
      id: `log-${Date.now()}`,
      ticketId,
      attendeeName,
      tier,
      gate: 'Torniquete 1 (Puerta Principal)',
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
