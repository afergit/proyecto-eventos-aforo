import type { TicketEntity } from '../../domain/repositories/eventRepository';
import type { TicketRepository, ResaleResult } from '../../domain/repositories/ticketRepository';
import { Logger } from '../../infrastructure/logging/logger';

export interface ResellTicketInput {
  ticketId: string;
  sellerId: string;
  newOwnerId: string;
  newNationalId: string;
  resalePrice?: number;
}

export class InvalidResaleOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidResaleOperationError';
  }
}

/**
 * Use Case: Atomic Resale & Anti-Fraud Ownership Transfer
 * Guarantees that:
 * 1. Only the current valid owner can initiate a resale.
 * 2. Already USED, REVOKED, or TRANSFERRED tickets cannot be resold.
 * 3. The original seller ticket is permanently invalidated/transferred.
 * 4. A fresh, distinct cryptographic ticket is minted for the buyer with a new nonce.
 */
export class ResellTicketUseCase {
  constructor(private ticketRepository: TicketRepository) {}

  async execute(input: ResellTicketInput): Promise<ResaleResult> {
    const sellerTicket = await this.ticketRepository.findById(input.ticketId);

    if (!sellerTicket) {
      throw new InvalidResaleOperationError(`Ticket ${input.ticketId} does not exist.`);
    }

    if (sellerTicket.ownerId !== input.sellerId) {
      throw new InvalidResaleOperationError('Unauthorized: caller is not the legitimate owner of this ticket.');
    }

    if (sellerTicket.status === 'USED') {
      throw new InvalidResaleOperationError('Anti-fraud violation: cannot resell a ticket that has already been scanned/used.');
    }

    if (sellerTicket.status === 'TRANSFERRED' || sellerTicket.status === 'REVOKED') {
      throw new InvalidResaleOperationError(`Anti-fraud violation: ticket is inactive (${sellerTicket.status}) and cannot be transferred.`);
    }

    const newTicketId = crypto.randomUUID();
    const newNonce = crypto.randomUUID();
    const newQrHash = `resale_${newTicketId}_${input.newNationalId}_${newNonce}`;

    const newTicket: TicketEntity = {
      id: newTicketId,
      eventId: sellerTicket.eventId,
      ownerId: input.newOwnerId,
      nationalId: input.newNationalId,
      ticketTier: sellerTicket.ticketTier,
      status: 'ISSUED',
      qrHash: newQrHash,
      version: 1,
      issuedAt: new Date(),
      voucher: sellerTicket.voucher
        ? {
            id: crypto.randomUUID(),
            ticketId: newTicketId,
            type: sellerTicket.voucher.type,
            status: 'ISSUED',
            issuedAt: new Date()
          }
        : undefined
    };

    const result = await this.ticketRepository.transferTicketAtomic(sellerTicket.id, newTicket);

    Logger.info(`Atomic ticket resale completed: ${sellerTicket.id} transferred to ${newTicket.id}`, {
      sellerId: input.sellerId,
      buyerId: input.newOwnerId,
      newNationalId: input.newNationalId,
      transactionId: result.transactionId
    });

    return result;
  }
}
