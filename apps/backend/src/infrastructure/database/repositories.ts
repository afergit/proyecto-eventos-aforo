import { InMemoryEventRepository } from './inMemoryEventRepository';
import { InMemoryTicketRepository } from './inMemoryTicketRepository';

export const globalEventRepository = new InMemoryEventRepository();
export const globalTicketRepository = new InMemoryTicketRepository();

// Seed initial production-ready event for demonstration and testing
globalEventRepository.seed({
  id: 'evt_demo_fest_2026',
  organizerId: 'org_main',
  title: 'Festival Internacional de Innovación y Software 2026',
  totalCapacity: 100,
  currentCapacity: 0,
  availableTickets: 50,
  ticketPrice: 85.0,
  version: 1,
  status: 'PUBLISHED'
});
