import { describe, it, expect } from 'bun:test';
import { useEventStore } from '../src/stores/eventStore';
import { ApiClient } from '../src/lib/api/client';

describe('Event, Dynamic QR, Voucher, Resale & Gate Check-in Logic', () => {
  it('purchases tickets and reduces available capacity optimistically', async () => {
    const store = useEventStore.getState();
    const initialGeneral = store.ticketsAvailable.General;
    const initialTicketCount = store.userTickets.length;

    const result = await store.purchaseTickets('General', 2, 'Valeria Gomez', '71829304');

    expect(result.success).toBe(true);
    expect(result.ticketIds.length).toBe(2);

    const updated = useEventStore.getState();
    expect(updated.ticketsAvailable.General).toBe(initialGeneral - 2);
    expect(updated.userTickets.length).toBe(initialTicketCount + 2);
  });

  it('rotates dynamic QR token and resets countdown timer (300s)', async () => {
    const store = useEventStore.getState();
    const targetTicket = store.userTickets[0];
    const initialToken = targetTicket.qrToken;

    await store.rotateQrToken(targetTicket.id);

    const updatedTicket = useEventStore.getState().userTickets.find((t) => t.id === targetTicket.id);
    expect(updatedTicket?.qrToken).not.toBe(initialToken);
    expect(updatedTicket?.expiresInSeconds).toBe(300);
  });

  it('transfers ticket via atomic resale and marks it as TRANSFERRED', async () => {
    const store = useEventStore.getState();
    const targetTicket = store.userTickets.find((t) => t.status === 'VALID');
    expect(targetTicket).toBeDefined();

    const result = await store.resellTicket(targetTicket!.id, 'usr_buyer_99', '88776655', 60);
    expect(result.success).toBe(true);
    expect(result.transactionId).toBeDefined();

    const updatedTicket = useEventStore.getState().userTickets.find((t) => t.id === targetTicket!.id);
    expect(updatedTicket?.status).toBe('TRANSFERRED');
  });

  it('redeems ISSUED voucher attached to a ticket', async () => {
    const store = useEventStore.getState();
    const ticketWithVoucher = store.userTickets.find((t) => t.voucher?.status === 'ISSUED');
    expect(ticketWithVoucher?.voucher).toBeDefined();

    const result = await store.redeemVoucher(ticketWithVoucher!.id, ticketWithVoucher!.voucher!.id);
    expect(result.success).toBe(true);

    const updated = useEventStore.getState().userTickets.find((t) => t.id === ticketWithVoucher!.id);
    expect(updated?.voucher?.status).toBe('REDEEMED');
  });

  it('validates gate check-in and detects duplicate, transferred, and invalid attempts in mock mode', async () => {
    const store = useEventStore.getState();

    // Invalid/short code
    const invalidLog = await store.validateGateAccess('abc');
    expect(invalidLog.status).toBe('INVALID_CODE');
    expect(invalidLog.reason).toContain('DENIED');

    // Duplicate simulation token
    const duplicateLog = await store.validateGateAccess('tck_duplicate');
    expect(duplicateLog.status).toBe('USED');
    expect(duplicateLog.reason).toContain('DOUBLE_ENTRY_VIOLATION');

    // Transferred/Revoked simulation token
    const transferredLog = await store.validateGateAccess('tck_resold_transferred');
    expect(transferredLog.status).toBe('TRANSFERRED');
    expect(transferredLog.reason).toContain('DENIED');

    // Valid-looking JWT token
    const validLog = await store.validateGateAccess('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0Y2tfdGVzdCJ9.test_signature_long_enough');
    expect(validLog.status).toBe('VALID');
    expect(validLog.reason).toContain('GRANTED');
  });

  it('updates live crowd capacity when simulating entry/exit', () => {
    const store = useEventStore.getState();
    const initialCapacity = store.currentCapacity;

    store.simulateBurstEntry(5);
    expect(useEventStore.getState().currentCapacity).toBe(initialCapacity + 5);

    store.simulateExit(3);
    expect(useEventStore.getState().currentCapacity).toBe(initialCapacity + 2);
  });

  it('handles AI assistant intents and natural queries gracefully', async () => {
    const listEventsRes = await ApiClient.askAssistant('list_events');
    expect(listEventsRes.success).toBe(true);
    expect(listEventsRes.data?.reply.length).toBeGreaterThan(10);

    const occupancyRes = await ApiClient.askAssistant('occupancy_status');
    expect(occupancyRes.success).toBe(true);
    expect(occupancyRes.data?.intent).toBe('occupancy_status');
  });
});
