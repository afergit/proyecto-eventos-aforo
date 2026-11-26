import { EventEmitter } from 'node:events';

/**
 * EventBus singleton used across the backend to emit internal domain events.
 * Decouples check-in and core domain transactions from real-time WebSocket transport.
 * In a distributed multi-instance deployment, this adapter is backed by Redis Pub/Sub.
 */
export const EventBus = new EventEmitter();

export type SaturationAlert = 'NORMAL' | 'WARNING_SATURATION' | 'CRITICAL_SATURATION';

export interface TicketScannedPayload {
  eventId: string;
  ticketId: string;
  nationalId: string;
  usedAt: Date;
  currentCapacity: number;
  totalCapacity: number;
  occupancyPercentage: number;
  alertLevel: SaturationAlert;
}

export type BackendEvent =
  | { type: 'TICKET_SCANNED'; payload: TicketScannedPayload };

export const emitEvent = (event: BackendEvent) => {
  EventBus.emit(event.type, event.payload);
};

export const onEvent = <T extends BackendEvent['type']>(
  type: T,
  listener: (payload: Extract<BackendEvent, { type: T }>['payload']) => void
) => {
  EventBus.on(type, listener as any);
};
