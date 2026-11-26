import type { TicketEntity, VoucherEntity } from '../../domain/repositories/eventRepository';
import type { TicketRepository, ResaleResult } from '../../domain/repositories/ticketRepository';

export class InMemoryTicketRepository implements TicketRepository {
  private tickets: Map<string, TicketEntity> = new Map();
  private vouchers: Map<string, VoucherEntity> = new Map();

  constructor(initialTickets?: TicketEntity[], initialVouchers?: VoucherEntity[]) {
    if (initialTickets) {
      initialTickets.forEach(t => this.tickets.set(t.id, { ...t }));
    }
    if (initialVouchers) {
      initialVouchers.forEach(v => this.vouchers.set(v.id, { ...v }));
    }
  }

  async findById(id: string): Promise<TicketEntity | null> {
    const ticket = this.tickets.get(id);
    return ticket ? { ...ticket } : null;
  }

  async findAll(filter?: { ownerId?: string; nationalId?: string }): Promise<TicketEntity[]> {
    let list = Array.from(this.tickets.values()).map(t => ({ ...t }));
    if (filter?.ownerId) {
      list = list.filter(t => t.ownerId === filter.ownerId);
    }
    if (filter?.nationalId) {
      list = list.filter(t => t.nationalId === filter.nationalId);
    }
    return list;
  }

  async findByQrHash(qrHash: string): Promise<TicketEntity | null> {
    const ticket = Array.from(this.tickets.values()).find(t => t.qrHash === qrHash);
    return ticket ? { ...ticket } : null;
  }

  async findByEventAndNationalId(eventId: string, nationalId: string): Promise<TicketEntity | null> {
    const ticket = Array.from(this.tickets.values()).find(
      t => t.eventId === eventId && t.nationalId === nationalId && (t.status === 'ISSUED' || t.status === 'USED')
    );
    return ticket ? { ...ticket } : null;
  }

  async save(ticket: TicketEntity): Promise<void> {
    this.tickets.set(ticket.id, { ...ticket });
  }

  async updateTicketOptimistic(ticket: TicketEntity, expectedVersion: number): Promise<boolean> {
    const current = this.tickets.get(ticket.id);
    if (!current || current.version !== expectedVersion) {
      return false;
    }

    this.tickets.set(ticket.id, {
      ...ticket,
      version: current.version + 1
    });
    return true;
  }

  /**
   * Atomic resale transaction:
   * 1. Revoke seller ticket (status: 'TRANSFERRED', increment version).
   * 2. Issue fresh ticket with new ID, new qrHash, and new owner/nationalId.
   */
  async transferTicketAtomic(sellerTicketId: string, newTicket: TicketEntity): Promise<ResaleResult> {
    const currentSellerTicket = this.tickets.get(sellerTicketId);
    if (!currentSellerTicket) {
      throw new Error(`Seller ticket ${sellerTicketId} not found`);
    }

    if (currentSellerTicket.status !== 'ISSUED') {
      throw new Error(`Cannot transfer ticket in status ${currentSellerTicket.status}`);
    }

    // Invalidate seller ticket
    const revokedTicket: TicketEntity = {
      ...currentSellerTicket,
      status: 'TRANSFERRED',
      version: currentSellerTicket.version + 1
    };
    this.tickets.set(sellerTicketId, revokedTicket);

    // Persist new buyer ticket
    this.tickets.set(newTicket.id, { ...newTicket });

    // Transfer associated voucher if present
    if (newTicket.voucher) {
      this.vouchers.set(newTicket.voucher.id, { ...newTicket.voucher });
    }

    return {
      revokedTicket,
      newTicket: { ...newTicket },
      transactionId: crypto.randomUUID()
    };
  }

  async findVoucherById(voucherId: string): Promise<VoucherEntity | null> {
    const voucher = this.vouchers.get(voucherId);
    return voucher ? { ...voucher } : null;
  }

  async saveVoucher(voucher: VoucherEntity): Promise<void> {
    this.vouchers.set(voucher.id, { ...voucher });
  }

  async redeemVoucher(voucherId: string): Promise<VoucherEntity> {
    const voucher = this.vouchers.get(voucherId);
    if (!voucher) {
      throw new Error(`Voucher ${voucherId} not found`);
    }
    if (voucher.status === 'REDEEMED') {
      throw new Error(`Voucher ${voucherId} has already been redeemed`);
    }
    if (voucher.status === 'CANCELLED') {
      throw new Error(`Voucher ${voucherId} is cancelled`);
    }

    const redeemed: VoucherEntity = {
      ...voucher,
      status: 'REDEEMED',
      redeemedAt: new Date()
    };
    this.vouchers.set(voucherId, redeemed);
    return redeemed;
  }

  // Helper for test assertions and cross-repo access
  getAllTickets(): TicketEntity[] {
    return Array.from(this.tickets.values()).map(t => ({ ...t }));
  }

  seedTicket(ticket: TicketEntity) {
    this.tickets.set(ticket.id, { ...ticket });
  }

  seedVoucher(voucher: VoucherEntity) {
    this.vouchers.set(voucher.id, { ...voucher });
  }
}
