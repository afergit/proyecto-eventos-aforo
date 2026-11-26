import type { TicketEntity, VoucherEntity } from './eventRepository';

export interface ResaleResult {
  revokedTicket: TicketEntity;
  newTicket: TicketEntity;
  transactionId: string;
}

export interface TicketRepository {
  findById(id: string): Promise<TicketEntity | null>;
  findAll(filter?: { ownerId?: string; nationalId?: string }): Promise<TicketEntity[]>;
  findByQrHash(qrHash: string): Promise<TicketEntity | null>;
  findByEventAndNationalId(eventId: string, nationalId: string): Promise<TicketEntity | null>;
  save(ticket: TicketEntity): Promise<void>;
  updateTicketOptimistic(ticket: TicketEntity, expectedVersion: number): Promise<boolean>;
  transferTicketAtomic(sellerTicketId: string, newTicket: TicketEntity): Promise<ResaleResult>;
  findVoucherById(voucherId: string): Promise<VoucherEntity | null>;
  saveVoucher(voucher: VoucherEntity): Promise<void>;
  redeemVoucher(voucherId: string): Promise<VoucherEntity>;
}
