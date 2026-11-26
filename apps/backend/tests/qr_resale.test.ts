import { describe, expect, it, beforeEach } from 'bun:test';
import { InMemoryEventRepository } from '../src/infrastructure/database/inMemoryEventRepository';
import { InMemoryTicketRepository } from '../src/infrastructure/database/inMemoryTicketRepository';
import { PurchaseTicketUseCase } from '../src/application/use-cases/purchaseTicketUseCase';
import { ResellTicketUseCase, InvalidResaleOperationError } from '../src/application/use-cases/resellTicketUseCase';
import { RedeemVoucherUseCase, VoucherRedemptionError } from '../src/application/use-cases/redeemVoucherUseCase';
import { QRService } from '../src/infrastructure/security/qrService';

describe('Phase 4: Cryptographic Dynamic QR, Identity Linkage & Atomic Resale', () => {
  let eventRepo: InMemoryEventRepository;
  let ticketRepo: InMemoryTicketRepository;
  let purchaseUseCase: PurchaseTicketUseCase;
  let resellUseCase: ResellTicketUseCase;
  let redeemVoucherUseCase: RedeemVoucherUseCase;

  const testEvent = {
    id: 'evt_phase4_test',
    organizerId: 'org_001',
    title: 'Summit Innovación 2026',
    totalCapacity: 100,
    currentCapacity: 0,
    availableTickets: 20,
    ticketPrice: 150.0,
    version: 1,
    status: 'PUBLISHED' as const
  };

  beforeEach(async () => {
    eventRepo = new InMemoryEventRepository();
    ticketRepo = new InMemoryTicketRepository();
    await eventRepo.seed(testEvent);
    purchaseUseCase = new PurchaseTicketUseCase(eventRepo, ticketRepo);
    resellUseCase = new ResellTicketUseCase(ticketRepo);
    redeemVoucherUseCase = new RedeemVoucherUseCase(ticketRepo);
  });

  describe('Dynamic Cryptographic QR Service', () => {
    it('Should generate signed ephemeral QR token with nationalId and nonce', async () => {
      // Arrange
      const ticketId = 'tkt_qr_001';
      const nationalId = '72839102';
      const ownerId = 'usr_owner_01';

      // Act
      const qrToken = await QRService.generateQR({
        ticketId,
        eventId: testEvent.id,
        ownerId,
        nationalId,
        expiresInSeconds: 300
      });

      const claims = await QRService.verifyQR(qrToken);

      // Assert
      expect(qrToken).toBeDefined();
      expect(claims.ticketId).toBe(ticketId);
      expect(claims.eventId).toBe(testEvent.id);
      expect(claims.nationalId).toBe(nationalId);
      expect(claims.nonce).toBeDefined();
      expect(claims.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
    });

    it('Should reject tampered or forged QR tokens', async () => {
      // Arrange
      const forgedToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.fake_signature';

      // Act & Assert
      expect(QRService.verifyQR(forgedToken)).rejects.toThrow();
    });
  });

  describe('Ticket Purchase with Identity and Internal Voucher Issuance', () => {
    it('Should link nationalId, ticketTier and emit associated internal voucher', async () => {
      // Arrange
      const buyerId = 'usr_vip_buyer';
      const nationalId = '44556677';

      // Act
      const result = await purchaseUseCase.execute({
        eventId: testEvent.id,
        buyerId,
        nationalId,
        ticketTier: 'VIP'
      });

      // Assert
      expect(result.ticket.ownerId).toBe(buyerId);
      expect(result.ticket.nationalId).toBe(nationalId);
      expect(result.ticket.ticketTier).toBe('VIP');
      expect(result.ticket.status).toBe('ISSUED');
      expect(result.voucher).toBeDefined();
      expect(result.voucher?.status).toBe('ISSUED');
      expect(result.voucher?.type).toBe('MERCH_DISCOUNT');

      // Verify persistence in ticket repository
      const savedTicket = await ticketRepo.findById(result.ticket.id);
      expect(savedTicket).toBeDefined();
      expect(savedTicket?.nationalId).toBe(nationalId);
    });

    it('Should allow single-use voucher redemption and block duplicate redemption', async () => {
      // Arrange
      const purchase = await purchaseUseCase.execute({
        eventId: testEvent.id,
        buyerId: 'usr_buyer_voucher',
        nationalId: '11223344',
        ticketTier: 'GENERAL'
      });

      const voucherId = purchase.voucher!.id;

      // Act: First redemption
      const redeemed = await redeemVoucherUseCase.execute({ voucherId });
      expect(redeemed.status).toBe('REDEEMED');
      expect(redeemed.redeemedAt).toBeDefined();

      // Act & Assert: Second redemption must fail
      expect(redeemVoucherUseCase.execute({ voucherId })).rejects.toThrow(VoucherRedemptionError);
    });
  });

  describe('Atomic Resale & Anti-Fraud Transfer', () => {
    it('Should atomically transfer ticket, revoke seller ticket, and issue fresh ticket with new nonce', async () => {
      // Arrange: Purchase primary ticket
      const purchase = await purchaseUseCase.execute({
        eventId: testEvent.id,
        buyerId: 'usr_seller_1',
        nationalId: '99887766',
        ticketTier: 'GENERAL'
      });
      const originalTicketId = purchase.ticket.id;

      // Act: Resell ticket to new buyer
      const resale = await resellUseCase.execute({
        ticketId: originalTicketId,
        sellerId: 'usr_seller_1',
        newOwnerId: 'usr_new_buyer_2',
        newNationalId: '88776655',
        resalePrice: 160.0
      });

      // Assert seller ticket revoked
      expect(resale.revokedTicket.status).toBe('TRANSFERRED');
      expect(resale.revokedTicket.version).toBe(2);

      // Assert new buyer ticket issued
      expect(resale.newTicket.id).not.toBe(originalTicketId);
      expect(resale.newTicket.ownerId).toBe('usr_new_buyer_2');
      expect(resale.newTicket.nationalId).toBe('88776655');
      expect(resale.newTicket.status).toBe('ISSUED');
      expect(resale.newTicket.version).toBe(1);

      // Verify state in repository
      const oldTicketInRepo = await ticketRepo.findById(originalTicketId);
      expect(oldTicketInRepo?.status).toBe('TRANSFERRED');

      const newTicketInRepo = await ticketRepo.findById(resale.newTicket.id);
      expect(newTicketInRepo?.status).toBe('ISSUED');
    });

    it('Should reject resale attempt by non-owner or if ticket was already transferred', async () => {
      // Arrange
      const purchase = await purchaseUseCase.execute({
        eventId: testEvent.id,
        buyerId: 'usr_legit_owner',
        nationalId: '12345678'
      });

      // Act & Assert: Impostor attempts to resell
      expect(
        resellUseCase.execute({
          ticketId: purchase.ticket.id,
          sellerId: 'usr_impostor',
          newOwnerId: 'usr_buyer_3',
          newNationalId: '87654321'
        })
      ).rejects.toThrow(InvalidResaleOperationError);

      // Resell legitimately once
      await resellUseCase.execute({
        ticketId: purchase.ticket.id,
        sellerId: 'usr_legit_owner',
        newOwnerId: 'usr_buyer_3',
        newNationalId: '87654321'
      });

      // Act & Assert: Try to resell again with already TRANSFERRED ticket
      expect(
        resellUseCase.execute({
          ticketId: purchase.ticket.id,
          sellerId: 'usr_legit_owner',
          newOwnerId: 'usr_buyer_4',
          newNationalId: '55667788'
        })
      ).rejects.toThrow('inactive (TRANSFERRED)');
    });

    it('Should reject resale of already USED tickets (anti-fraud double use protection)', async () => {
      // Arrange
      const purchase = await purchaseUseCase.execute({
        eventId: testEvent.id,
        buyerId: 'usr_attendee_used',
        nationalId: '33445566'
      });

      // Simulate ticket scanned at venue door
      const ticket = await ticketRepo.findById(purchase.ticket.id);
      ticket!.status = 'USED';
      await ticketRepo.save(ticket!);

      // Act & Assert: Attempt resale of used ticket
      expect(
        resellUseCase.execute({
          ticketId: purchase.ticket.id,
          sellerId: 'usr_attendee_used',
          newOwnerId: 'usr_naive_buyer',
          newNationalId: '99001122'
        })
      ).rejects.toThrow('cannot resell a ticket that has already been scanned/used');
    });
  });
});
