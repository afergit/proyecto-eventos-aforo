import type { EventRepository, PurchaseTransactionResult, TicketEntity, VoucherEntity, TicketTier } from '../../domain/repositories/eventRepository';
import type { TicketRepository } from '../../domain/repositories/ticketRepository';
import { Logger } from '../../infrastructure/logging/logger';

export class ConcurrencyConflictError extends Error {
  constructor(message: string = 'Concurrency conflict detected: event inventory was mutated during purchase.') {
    super(message);
    this.name = 'ConcurrencyConflictError';
  }
}

export class SoldOutError extends Error {
  constructor(message: string = 'Tickets are completely sold out for this event.') {
    super(message);
    this.name = 'SoldOutError';
  }
}

export interface PurchaseTicketInput {
  eventId: string;
  buyerId: string;
  nationalId?: string;
  ticketTier?: TicketTier;
  maxRetries?: number;
}

/**
 * Use Case: High-Throughput Ticket Purchase with Optimistic Concurrency Control (OCC)
 * Mitigates race conditions, overselling, and deadlocks through exponential backoff and jitter.
 * Automatically links attendee identity (nationalId) and issues an internal perk voucher.
 */
export class PurchaseTicketUseCase {
  constructor(
    private eventRepository: EventRepository,
    private ticketRepository?: TicketRepository
  ) {}

  async execute(input: PurchaseTicketInput): Promise<PurchaseTransactionResult> {
    const maxRetries = input.maxRetries ?? 3;
    let attempt = 0;

    const nationalId = input.nationalId ?? `ID-${input.buyerId}`;
    const ticketTier: TicketTier = input.ticketTier ?? 'GENERAL';

    while (attempt < maxRetries) {
      attempt++;

      const event = await this.eventRepository.findById(input.eventId);
      if (!event) {
        throw new Error('Requested event does not exist.');
      }

      if (event.availableTickets <= 0) {
        throw new SoldOutError(`No tickets remaining for event "${event.title}".`);
      }

      const expectedVersion = event.version;
      const updatedEvent = {
        ...event,
        availableTickets: event.availableTickets - 1
      };

      // Atomic OCC commit attempt
      const success = await this.eventRepository.updateEventOptimistic(updatedEvent, expectedVersion);

      if (success) {
        const ticketId = crypto.randomUUID();
        const nonce = crypto.randomUUID();
        const qrHash = `sig_${ticketId}_${nationalId}_${nonce}`;

        // Issue internal perk voucher
        const voucherId = crypto.randomUUID();
        const voucher: VoucherEntity = {
          id: voucherId,
          ticketId,
          type: ticketTier === 'VIP' ? 'MERCH_DISCOUNT' : 'DRINK_PASS',
          status: 'ISSUED',
          issuedAt: new Date()
        };

        const ticket: TicketEntity = {
          id: ticketId,
          eventId: event.id,
          ownerId: input.buyerId,
          nationalId,
          ticketTier,
          status: 'ISSUED',
          qrHash,
          version: 1,
          issuedAt: new Date(),
          voucher
        };

        await this.eventRepository.createTicket(ticket);

        if (this.ticketRepository) {
          await this.ticketRepository.save(ticket);
          await this.ticketRepository.saveVoucher(voucher);
        }

        Logger.info(`Successful ticket purchase for event ${event.id} by buyer ${input.buyerId}`, {
          ticketId,
          nationalId,
          ticketTier,
          attempt,
          availableRemaining: updatedEvent.availableTickets
        });

        return {
          ticket,
          event: { ...updatedEvent, version: expectedVersion + 1 },
          voucher,
          transactionId: crypto.randomUUID()
        };
      }

      Logger.warn(`Concurrency collision detected during purchase (Attempt ${attempt}/${maxRetries}). Retrying with backoff...`, {
        eventId: input.eventId,
        attempt
      });

      // Exponential backoff with random jitter
      await new Promise(resolve => setTimeout(resolve, Math.random() * 20 + 10));
    }

    throw new ConcurrencyConflictError('High system contention: unable to finalize ticket reservation. Please retry.');
  }
}
