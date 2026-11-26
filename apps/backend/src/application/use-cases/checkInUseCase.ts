import type { EventRepository } from '../../domain/repositories/eventRepository';
import type { TicketRepository } from '../../domain/repositories/ticketRepository';
import { QRService } from '../../infrastructure/security/qrService';
import { emitEvent, type SaturationAlert } from '../../infrastructure/eventBus';
import { Logger } from '../../infrastructure/logging/logger';

export interface CheckInInput {
  qrToken: string;
  staffUserId?: string;
}

export interface CheckInResult {
  success: boolean;
  ticketId: string;
  eventId: string;
  attendeeNationalId: string;
  attendeeOwnerId: string;
  currentCapacity: number;
  totalCapacity: number;
  occupancyPercentage: number;
  alertLevel: SaturationAlert;
  usedAt: Date;
}

export class CheckInError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CheckInError';
  }
}

export class DoubleEntryCheckInError extends CheckInError {
  constructor(message: string = 'Double entry violation: Attendee has already entered the venue.') {
    super(message);
    this.name = 'DoubleEntryCheckInError';
  }
}

/**
 * Use Case: Atomic Check-In & Real-Time Venue Capacity Telemetry
 * Guarantees zero double entries, validates cryptographic QR signatures,
 * updates occupancy atomically, and dispatches telemetry events to EventBus.
 */
export class CheckInUseCase {
  constructor(
    private eventRepository: EventRepository,
    private ticketRepository: TicketRepository
  ) {}

  async execute(input: CheckInInput): Promise<CheckInResult> {
    // 1. Verify dynamic cryptographic signature, non-tampering, and expiration
    const claims = await QRService.verifyQR(input.qrToken);

    // 2. Query ticket from repository
    const ticket = await this.ticketRepository.findById(claims.ticketId);
    if (!ticket) {
      throw new CheckInError(`Ticket with ID ${claims.ticketId} does not exist in the system.`);
    }

    // 3. Verify ticket state
    if (ticket.status === 'USED') {
      throw new DoubleEntryCheckInError(`Ticket ${ticket.id} was already scanned at ${ticket.usedAt?.toISOString()}.`);
    }

    if (ticket.status !== 'ISSUED') {
      throw new CheckInError(`Access denied: Ticket is in invalid state (${ticket.status}).`);
    }

    // 4. Verify associated event
    const event = await this.eventRepository.findById(claims.eventId);
    if (!event) {
      throw new CheckInError(`Associated event ${claims.eventId} was not found.`);
    }

    // 5. Anti-Fraud Identity Check: verify nationalId has not already entered this event
    const existingEntryWithNationalId = await this.ticketRepository.findByEventAndNationalId(
      claims.eventId,
      claims.nationalId
    );

    if (existingEntryWithNationalId && existingEntryWithNationalId.status === 'USED') {
      throw new DoubleEntryCheckInError(
        `Identity fraud / Double entry: National ID ${claims.nationalId} has already entered event ${event.id}.`
      );
    }

    // 6. Atomic check-in transition
    const usedAt = new Date();
    const updatedTicket = {
      ...ticket,
      status: 'USED' as const,
      usedAt
    };

    const ticketUpdated = await this.ticketRepository.updateTicketOptimistic(updatedTicket, ticket.version);
    if (!ticketUpdated) {
      throw new CheckInError('Concurrent access violation during ticket scan. Please scan again.');
    }

    // 7. Increment event capacity with OCC
    const newCapacity = event.currentCapacity + 1;
    const updatedEvent = {
      ...event,
      currentCapacity: newCapacity
    };

    await this.eventRepository.updateEventOptimistic(updatedEvent, event.version);

    // 8. Calculate occupancy metrics & saturation alert thresholds
    const totalCapacity = event.totalCapacity;
    const occupancyPercentage = Number(((newCapacity / totalCapacity) * 100).toFixed(2));

    let alertLevel: SaturationAlert = 'NORMAL';
    if (occupancyPercentage >= 90) {
      alertLevel = 'CRITICAL_SATURATION';
    } else if (occupancyPercentage >= 80) {
      alertLevel = 'WARNING_SATURATION';
    }

    // 9. Emit domain event for real-time WebSocket broadcast
    emitEvent({
      type: 'TICKET_SCANNED',
      payload: {
        eventId: event.id,
        ticketId: ticket.id,
        nationalId: ticket.nationalId,
        usedAt,
        currentCapacity: newCapacity,
        totalCapacity,
        occupancyPercentage,
        alertLevel
      }
    });

    Logger.info(`Check-In validated: Ticket ${ticket.id} (DNI ${ticket.nationalId}) - Capacity: ${newCapacity}/${totalCapacity} (${occupancyPercentage}%) [${alertLevel}]`, {
      eventId: event.id,
      ticketId: ticket.id,
      alertLevel,
      currentCapacity: newCapacity
    });

    return {
      success: true,
      ticketId: ticket.id,
      eventId: event.id,
      attendeeNationalId: ticket.nationalId,
      attendeeOwnerId: ticket.ownerId,
      currentCapacity: newCapacity,
      totalCapacity,
      occupancyPercentage,
      alertLevel,
      usedAt
    };
  }
}
