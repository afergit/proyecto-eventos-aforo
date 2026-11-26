import { describe, expect, it, beforeEach } from 'bun:test';
import { InMemoryEventRepository } from '../src/infrastructure/database/inMemoryEventRepository';
import { InMemoryTicketRepository } from '../src/infrastructure/database/inMemoryTicketRepository';
import { CheckInUseCase, DoubleEntryCheckInError, CheckInError } from '../src/application/use-cases/checkInUseCase';
import { QRService } from '../src/infrastructure/security/qrService';
import { onEvent } from '../src/infrastructure/eventBus';
import { app } from '../src/index';

describe('Phase 5: Atomic Check-In, EventBus & Real-Time Venue Telemetry', () => {
  let eventRepo: InMemoryEventRepository;
  let ticketRepo: InMemoryTicketRepository;
  let checkInUseCase: CheckInUseCase;

  const testEvent = {
    id: 'evt_telemetry_venue',
    organizerId: 'org_arena_01',
    title: 'Arena Stadium Fest 2026',
    totalCapacity: 10, // Small capacity to easily test 80% and 90% saturation
    currentCapacity: 0,
    availableTickets: 10,
    ticketPrice: 90.0,
    version: 1,
    status: 'PUBLISHED' as const
  };

  beforeEach(async () => {
    eventRepo = new InMemoryEventRepository();
    ticketRepo = new InMemoryTicketRepository();
    await eventRepo.seed(testEvent);
    checkInUseCase = new CheckInUseCase(eventRepo, ticketRepo);
  });

  describe('Atomic Check-In & Anti-Replay Validation', () => {
    it('Should successfully check in attendee, mark ticket as USED, increment capacity and calculate telemetry', async () => {
      // Arrange
      const ticketId = 'tkt_valid_001';
      const nationalId = '71928301';
      const ownerId = 'usr_attendee_01';

      await ticketRepo.save({
        id: ticketId,
        eventId: testEvent.id,
        ownerId,
        nationalId,
        ticketTier: 'GENERAL',
        status: 'ISSUED',
        qrHash: 'qr_hash_001',
        version: 1,
        issuedAt: new Date()
      });

      const qrToken = await QRService.generateQR({
        ticketId,
        eventId: testEvent.id,
        ownerId,
        nationalId,
        expiresInSeconds: 300
      });

      // Act
      const result = await checkInUseCase.execute({ qrToken });

      // Assert
      expect(result.success).toBe(true);
      expect(result.ticketId).toBe(ticketId);
      expect(result.currentCapacity).toBe(1);
      expect(result.totalCapacity).toBe(10);
      expect(result.occupancyPercentage).toBe(10);
      expect(result.alertLevel).toBe('NORMAL');

      // Verify repository status
      const updatedTicket = await ticketRepo.findById(ticketId);
      expect(updatedTicket?.status).toBe('USED');
      expect(updatedTicket?.usedAt).toBeDefined();

      const updatedEvent = await eventRepo.findById(testEvent.id);
      expect(updatedEvent?.currentCapacity).toBe(1);
    });

    it('Should block duplicate check-in with the exact same ticket (Anti-Replay / Double Entry)', async () => {
      // Arrange
      const ticketId = 'tkt_double_entry_01';
      const nationalId = '82736451';
      const ownerId = 'usr_attendee_02';

      await ticketRepo.save({
        id: ticketId,
        eventId: testEvent.id,
        ownerId,
        nationalId,
        ticketTier: 'GENERAL',
        status: 'ISSUED',
        qrHash: 'qr_hash_002',
        version: 1,
        issuedAt: new Date()
      });

      const qrToken = await QRService.generateQR({
        ticketId,
        eventId: testEvent.id,
        ownerId,
        nationalId
      });

      // Act: First scan (success)
      await checkInUseCase.execute({ qrToken });

      // Act & Assert: Second scan with same ticket must be rejected
      expect(checkInUseCase.execute({ qrToken })).rejects.toThrow(DoubleEntryCheckInError);
    });

    it('Should prevent identity fraud when someone tries entering twice using the same nationalId on different tickets', async () => {
      // Arrange: Attendee owns two tickets under the same nationalId
      const nationalId = '99112233';

      const ticket1 = {
        id: 'tkt_first_entry',
        eventId: testEvent.id,
        ownerId: 'usr_fraudster',
        nationalId,
        ticketTier: 'GENERAL' as const,
        status: 'ISSUED' as const,
        qrHash: 'qr_1',
        version: 1,
        issuedAt: new Date()
      };

      const ticket2 = {
        id: 'tkt_second_entry',
        eventId: testEvent.id,
        ownerId: 'usr_fraudster',
        nationalId,
        ticketTier: 'GENERAL' as const,
        status: 'ISSUED' as const,
        qrHash: 'qr_2',
        version: 1,
        issuedAt: new Date()
      };

      await ticketRepo.save(ticket1);
      await ticketRepo.save(ticket2);

      const qrToken1 = await QRService.generateQR({
        ticketId: ticket1.id,
        eventId: testEvent.id,
        ownerId: ticket1.ownerId,
        nationalId
      });

      const qrToken2 = await QRService.generateQR({
        ticketId: ticket2.id,
        eventId: testEvent.id,
        ownerId: ticket2.ownerId,
        nationalId
      });

      // First entry succeeds
      await checkInUseCase.execute({ qrToken: qrToken1 });

      // Second entry with same nationalId must fail even with a different ticket ID
      expect(checkInUseCase.execute({ qrToken: qrToken2 })).rejects.toThrow('has already entered');
    });
  });

  describe('Capacity Saturation Thresholds & Warning Alerts', () => {
    it('Should raise WARNING_SATURATION at >= 80% occupancy and CRITICAL_SATURATION at >= 90%', async () => {
      // Arrange: Seed event with 7 people already inside (70%)
      await eventRepo.seed({
        ...testEvent,
        currentCapacity: 7
      });

      // 8th person enters (8 / 10 = 80%)
      const ticket8 = {
        id: 'tkt_person_8',
        eventId: testEvent.id,
        ownerId: 'usr_8',
        nationalId: '88888888',
        ticketTier: 'GENERAL' as const,
        status: 'ISSUED' as const,
        qrHash: 'qr_8',
        version: 1,
        issuedAt: new Date()
      };
      await ticketRepo.save(ticket8);

      const qr8 = await QRService.generateQR({
        ticketId: ticket8.id,
        eventId: testEvent.id,
        ownerId: ticket8.ownerId,
        nationalId: ticket8.nationalId
      });

      const res8 = await checkInUseCase.execute({ qrToken: qr8 });
      expect(res8.occupancyPercentage).toBe(80);
      expect(res8.alertLevel).toBe('WARNING_SATURATION');

      // 9th person enters (9 / 10 = 90%)
      const ticket9 = {
        id: 'tkt_person_9',
        eventId: testEvent.id,
        ownerId: 'usr_9',
        nationalId: '99999999',
        ticketTier: 'GENERAL' as const,
        status: 'ISSUED' as const,
        qrHash: 'qr_9',
        version: 1,
        issuedAt: new Date()
      };
      await ticketRepo.save(ticket9);

      const qr9 = await QRService.generateQR({
        ticketId: ticket9.id,
        eventId: testEvent.id,
        ownerId: ticket9.ownerId,
        nationalId: ticket9.nationalId
      });

      const res9 = await checkInUseCase.execute({ qrToken: qr9 });
      expect(res9.occupancyPercentage).toBe(90);
      expect(res9.alertLevel).toBe('CRITICAL_SATURATION');
    });
  });

  describe('EventBus Real-Time Telemetry Dispatch & HTTP Snapshot', () => {
    it('Should emit TICKET_SCANNED domain event on EventBus upon validated check-in', async () => {
      // Arrange
      let capturedEvent: any = null;
      onEvent('TICKET_SCANNED', (payload) => {
        if (payload.ticketId === 'tkt_bus_test') {
          capturedEvent = payload;
        }
      });

      const ticket = {
        id: 'tkt_bus_test',
        eventId: testEvent.id,
        ownerId: 'usr_bus',
        nationalId: '10203040',
        ticketTier: 'GENERAL' as const,
        status: 'ISSUED' as const,
        qrHash: 'qr_bus',
        version: 1,
        issuedAt: new Date()
      };
      await ticketRepo.save(ticket);

      const qrToken = await QRService.generateQR({
        ticketId: ticket.id,
        eventId: testEvent.id,
        ownerId: ticket.ownerId,
        nationalId: ticket.nationalId
      });

      // Act
      await checkInUseCase.execute({ qrToken });

      // Assert
      expect(capturedEvent).not.toBeNull();
      expect(capturedEvent.ticketId).toBe('tkt_bus_test');
      expect(capturedEvent.nationalId).toBe('10203040');
      expect(capturedEvent.currentCapacity).toBe(1);
      expect(capturedEvent.totalCapacity).toBe(10);
      expect(capturedEvent.alertLevel).toBe('NORMAL');
    });

    it('Should serve real-time telemetry snapshot via HTTP fallback endpoint', async () => {
      // Arrange
      const req = new Request('http://localhost/api/v1/events/evt_demo_fest_2026/telemetry');

      // Act
      const res = await app.fetch(req);
      const body = await res.json();

      // Assert
      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data.eventId).toBe('evt_demo_fest_2026');
      expect(body.data.totalCapacity).toBe(100);
      expect(body.data.alertLevel).toBe('NORMAL');
      expect(body.data.occupancyPercentage).toBeDefined();
    });
  });
});
