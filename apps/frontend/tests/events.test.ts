import { describe, it, expect } from 'bun:test';
import { useEventStore } from '../src/stores/eventStore';

describe('Event, Dynamic QR & Gate Check-in Logic', () => {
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

  it('rotates dynamic QR hash and resets countdown timer', () => {
    const store = useEventStore.getState();
    const targetTicket = store.userTickets[0];
    const initialHash = targetTicket.qrHash;

    store.rotateQrHash(targetTicket.id);

    const updatedTicket = useEventStore.getState().userTickets.find((t) => t.id === targetTicket.id);
    expect(updatedTicket?.qrHash).not.toBe(initialHash);
    expect(updatedTicket?.expiresInSeconds).toBe(30);
  });

  it('transfers ticket to resale pool and marks it as RESOLD', () => {
    const store = useEventStore.getState();
    const targetTicket = store.userTickets[0];

    store.listTicketForResale(targetTicket.id, 60);

    const updatedTicket = useEventStore.getState().userTickets.find((t) => t.id === targetTicket.id);
    expect(updatedTicket?.status).toBe('RESOLD');
  });

  it('validates gate check-in and detects duplicate and invalid attempts', () => {
    const store = useEventStore.getState();

    // 1. Duplicate detection
    const duplicateLog = store.validateGateAccess('TCK-USIL-GEN-102_DUPLICATE');
    expect(duplicateLog.status).toBe('USED');
    expect(duplicateLog.reason).toContain('DENEGADO');

    // 2. Expired QR detection
    const expiredLog = store.validateGateAccess('TCK-QR-EXPIRED-TOKEN');
    expect(expiredLog.status).toBe('EXPIRED');

    // 3. Invalid/corrupted hash
    const invalidLog = store.validateGateAccess('abc');
    expect(invalidLog.status).toBe('INVALID_CODE');
  });

  it('updates live crowd capacity when a valid ticket is admitted', () => {
    const store = useEventStore.getState();
    const initialCapacity = store.currentCapacity;

    store.simulateBurstEntry(5);
    expect(useEventStore.getState().currentCapacity).toBe(initialCapacity + 5);

    store.simulateExit(3);
    expect(useEventStore.getState().currentCapacity).toBe(initialCapacity + 2);
  });
});
