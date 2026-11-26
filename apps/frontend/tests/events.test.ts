import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { useEventStore } from '../src/stores/eventStore';
import { useToastStore } from '../src/stores/toastStore';
import { ApiClient } from '../src/lib/api/client';

describe('Ticketing, Dynamic QR, Voucher, Hydration, Vision Check-Out & Gate Controls', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    useToastStore.setState({ toasts: [] });
  });

  it('purchases tickets and updates available inventory optimistically', async () => {
    const store = useEventStore.getState();
    const initialGeneral = store.ticketsAvailable.General;
    const initialTicketCount = store.userTickets.length;

    const result = await store.purchaseTickets('General', 2, 'Alex Rivera', '71829304');

    expect(result.success).toBe(true);
    expect(result.ticketIds.length).toBe(2);

    const updated = useEventStore.getState();
    expect(updated.ticketsAvailable.General).toBe(initialGeneral - 2);
    expect(updated.userTickets.length).toBe(initialTicketCount + 2);
  });

  it('rotates dynamic QR token and resets countdown timer to 300s', async () => {
    const store = useEventStore.getState();
    const targetTicket = store.userTickets[0];
    const initialToken = targetTicket.qrToken;

    const res = await store.rotateQrToken(targetTicket.id);
    expect(res.success).toBe(true);

    const updatedTicket = useEventStore.getState().userTickets.find((t) => t.id === targetTicket.id);
    expect(updatedTicket?.qrToken).not.toBe(initialToken);
    expect(updatedTicket?.expiresInSeconds).toBe(300);
  });

  it('transfers ticket via atomic resale and revokes source pass as TRANSFERRED', async () => {
    const store = useEventStore.getState();
    const targetTicket = store.userTickets.find((t) => t.status === 'VALID');
    expect(targetTicket).toBeDefined();

    const result = await store.resellTicket(targetTicket!.id, 'usr_buyer_99', '88776655', 60);
    expect(result.success).toBe(true);
    expect(result.transactionId).toBeDefined();

    const updatedTicket = useEventStore.getState().userTickets.find((t) => t.id === targetTicket!.id);
    expect(updatedTicket?.status).toBe('TRANSFERRED');
  });

  it('redeems ISSUED internal voucher once', async () => {
    const store = useEventStore.getState();
    const ticketWithVoucher = store.userTickets.find((t) => t.voucher?.status === 'ISSUED');
    expect(ticketWithVoucher?.voucher).toBeDefined();

    const result = await store.redeemVoucher(ticketWithVoucher!.id, ticketWithVoucher!.voucher!.id);
    expect(result.success).toBe(true);

    const updated = useEventStore.getState().userTickets.find((t) => t.id === ticketWithVoucher!.id);
    expect(updated?.voucher?.status).toBe('REDEEMED');
  });

  it('validates gate check-in and detects duplicate, transferred, and malformed tokens in offline mode', async () => {
    const store = useEventStore.getState();

    const invalidLog = await store.validateGateAccess('abc');
    expect(invalidLog.status).toBe('INVALID_CODE');
    expect(invalidLog.reason).toContain('DENIED');

    const duplicateLog = await store.validateGateAccess('tck_duplicate');
    expect(duplicateLog.status).toBe('USED');
    expect(duplicateLog.reason).toContain('DOUBLE_ENTRY_VIOLATION');

    const transferredLog = await store.validateGateAccess('tck_resold_transferred');
    expect(transferredLog.status).toBe('TRANSFERRED');
    expect(transferredLog.reason).toContain('DENIED');

    const validLog = await store.validateGateAccess('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0Y2tfdGVzdCJ9.valid_signature_token');
    expect(validLog.status).toBe('VALID');
    expect(validLog.reason).toContain('GRANTED');
  });

  it('hydrates events, passes, vouchers, and live capacity directly from backend APIs', async () => {
    ApiClient.setToken('live_jwt_token_for_hydration');

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/v1/events')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [
              {
                id: 'evt_demo_fest_2026',
                organizerId: 'usr_org_001',
                title: 'Global Innovation & Music Summit 2026',
                totalCapacity: 100,
                currentCapacity: 82,
                availableTickets: 18,
                ticketPrice: 95,
                version: 4,
                status: 'PUBLISHED',
              },
            ],
          }),
          { status: 200 }
        );
      }

      if (url.endsWith('/api/v1/tickets')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [
              {
                id: 'tck_live_hydrated_01',
                eventId: 'evt_demo_fest_2026',
                ownerId: 'usr_attendee_001',
                nationalId: '74839201',
                ticketTier: 'VIP',
                status: 'ISSUED',
                qrHash: 'sig_hydrated_01',
                version: 1,
                issuedAt: new Date().toISOString(),
                voucher: {
                  id: 'vch_live_01',
                  type: 'MERCH_DISCOUNT',
                  status: 'ISSUED',
                },
              },
            ],
          }),
          { status: 200 }
        );
      }

      if (url.endsWith('/api/v1/tickets/tck_live_hydrated_01/qr')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              ticketId: 'tck_live_hydrated_01',
              eventId: 'evt_demo_fest_2026',
              nationalId: '74839201',
              qrToken: 'eyJhbGciOiJIUzI1NiJ9.hydrated_payload.sig',
              expiresIn: 300,
            },
          }),
          { status: 200 }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    }) as typeof fetch;

    const result = await useEventStore.getState().hydrateFromBackend();
    expect(result.isLive).toBe(true);
    expect(result.unauthorized).toBe(false);

    const state = useEventStore.getState();
    expect(state.hasHydratedLive).toBe(true);
    expect(state.isHydrating).toBe(false);
    expect(state.eventTitle).toBe('Global Innovation & Music Summit 2026');
    expect(state.totalCapacity).toBe(100);
    expect(state.currentCapacity).toBe(82);
    expect(state.alertLevel).toBe('WARNING_SATURATION');
    expect(state.ticketsAvailable.General).toBe(18);
    expect(state.userTickets.length).toBe(1);
    expect(state.userTickets[0].id).toBe('tck_live_hydrated_01');
    expect(state.userTickets[0].qrToken).toBe('eyJhbGciOiJIUzI1NiJ9.hydrated_payload.sig');
    expect(state.userTickets[0].voucher?.status).toBe('ISSUED');
  });

  it('records Vision Check-Out egress via API and updates occupancy and gate logs', async () => {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/v1/vision/check-out')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              eventId: 'evt_demo_fest_2026',
              exitedCount: 5,
              previousCapacity: 92,
              currentCapacity: 87,
              totalCapacity: 100,
              occupancyPercentage: 87,
              alertLevel: 'WARNING_SATURATION',
              timestamp: new Date().toISOString(),
            },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ success: false }), { status: 404 });
    }) as typeof fetch;

    const res = await useEventStore.getState().triggerVisionCheckOut(5);
    expect(res.source).toBe('live');
    expect(res.exitedCount).toBe(5);
    expect(res.currentCapacity).toBe(87);
    expect(res.alertLevel).toBe('WARNING_SATURATION');

    const state = useEventStore.getState();
    expect(state.currentCapacity).toBe(87);
    expect(state.gateLogs[0].status).toBe('EGRESS');
    expect(state.gateLogs[0].attendeeName).toBe('CAMERA_VISION_EXIT');
  });

  it('handles Vision Check-Out safely in offline fallback mode and clamps capacity at 0', async () => {
    useEventStore.setState({ currentCapacity: 2, totalCapacity: 100, alertLevel: 'NORMAL' });

    const record = await useEventStore.getState().triggerVisionCheckOut(10);
    expect(record.source).toBe('mock');
    expect(record.currentCapacity).toBe(0);
    expect(record.alertLevel).toBe('NORMAL');
    expect(useEventStore.getState().currentCapacity).toBe(0);
  });

  it('manages non-intrusive toast notifications', () => {
    const id = useToastStore.getState().addToast({
      variant: 'success',
      title: 'Check-In Approved',
      description: 'Capacity synced',
    });

    expect(useToastStore.getState().toasts.length).toBe(1);
    expect(useToastStore.getState().toasts[0].id).toBe(id);

    useToastStore.getState().removeToast(id);
    expect(useToastStore.getState().toasts.length).toBe(0);
  });

  it('handles AI assistant intents and natural language queries', async () => {
    const listEventsRes = await ApiClient.askAssistant('list_events');
    expect(listEventsRes.success).toBe(true);
    expect(listEventsRes.data?.reply.length).toBeGreaterThan(10);

    const occupancyRes = await ApiClient.askAssistant('occupancy_status');
    expect(occupancyRes.success).toBe(true);
    expect(occupancyRes.data?.intent).toBe('occupancy_status');
  });
});
