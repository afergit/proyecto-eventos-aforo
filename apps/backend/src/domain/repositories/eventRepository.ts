export type TicketTier = 'GENERAL' | 'VIP' | 'BACKSTAGE' | 'EARLY_BIRD';
export type TicketStatus = 'ISSUED' | 'USED' | 'TRANSFERRED' | 'REVOKED';

export interface VoucherEntity {
  id: string;
  ticketId: string;
  type: 'DRINK_PASS' | 'SNACK_PASS' | 'MERCH_DISCOUNT';
  status: 'ISSUED' | 'REDEEMED' | 'CANCELLED';
  issuedAt: Date;
  redeemedAt?: Date | null;
}

export interface EventEntity {
  id: string;
  organizerId: string;
  title: string;
  totalCapacity: number;
  currentCapacity: number;
  availableTickets: number;
  ticketPrice: number;
  version: number; // Optimistic concurrency control (OCC)
  status: 'DRAFT' | 'PUBLISHED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
}

export interface TicketEntity {
  id: string;
  eventId: string;
  ownerId: string;
  nationalId: string; // National ID document (DNI / Passport)
  ticketTier: TicketTier;
  status: TicketStatus;
  qrHash: string;
  version: number;
  issuedAt: Date;
  usedAt?: Date | null;
  voucher?: VoucherEntity | null;
}

export interface PurchaseTransactionResult {
  ticket: TicketEntity;
  event: EventEntity;
  voucher?: VoucherEntity;
  transactionId: string;
}

export interface EventRepository {
  findById(id: string): Promise<EventEntity | null>;
  findAll(): Promise<EventEntity[]>;
  save(event: EventEntity): Promise<void>;
  createTicket(ticket: TicketEntity): Promise<void>;
  updateEventOptimistic(event: EventEntity, expectedVersion: number): Promise<boolean>;
  getTicketsByEvent?(eventId: string): Promise<TicketEntity[]>;
}
