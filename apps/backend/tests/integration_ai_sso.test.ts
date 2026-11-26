import { describe, expect, it } from 'bun:test';
import { app } from '../src/index';
import { globalEventRepository } from '../src/infrastructure/database/repositories';
import { onEvent } from '../src/infrastructure/eventBus';

describe('Integration Suite: SSO, Corporate Auth, Event Persistence, AI & Vision Egress', () => {

  describe('1. Corporate Authentication & Federated SSO Provider Flow', () => {
    it('Should login with preconfigured corporate credentials admin@eventpulse.io / Admin123*', async () => {
      // Arrange
      const req = new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@eventpulse.io',
          password: 'Admin123*'
        })
      });

      // Act
      const res = await app.fetch(req);
      const body = await res.json();

      // Assert
      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data.token).toBeDefined();
      expect(body.data.user.role).toBe('ADMIN');
      expect(body.data.user.email).toBe('admin@eventpulse.io');
    });

    it('Should successfully authenticate via Federated SSO (Google/Microsoft)', async () => {
      // Arrange
      const ssoPayload = {
        provider: 'google',
        email: 'organizer@eventpulse.io',
        name: 'Elena Rostova',
        role: 'ORGANIZER'
      };

      const req = new Request('http://localhost/api/v1/auth/sso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ssoPayload)
      });

      // Act
      const res = await app.fetch(req);
      const body = await res.json();

      // Assert
      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data.token).toBeDefined();
      expect(body.data.user.provider).toBe('google');
      expect(body.data.user.role).toBe('ORGANIZER');
      expect(body.data.user.name).toBe('Elena Rostova');
    });
  });

  describe('2. Event Catalog Query & Persistent Ticket Inspection', () => {
    it('Should return list of active events including evt_demo_fest_2026', async () => {
      // Arrange
      const req = new Request('http://localhost/api/v1/events');

      // Act
      const res = await app.fetch(req);
      const body = await res.json();

      // Assert
      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(Array.isArray(body.data)).toBe(true);
      expect(body.data.length).toBeGreaterThan(0);

      const demoEvent = body.data.find((e: any) => e.id === 'evt_demo_fest_2026');
      expect(demoEvent).toBeDefined();
      expect(demoEvent.title).toContain('Festival Internacional');
      expect(demoEvent.totalCapacity).toBe(100);
    });

    it('Should allow purchasing a ticket and querying it via GET /api/v1/tickets', async () => {
      // Step A: SSO login to obtain bearer token
      const ssoRes = await app.fetch(new Request('http://localhost/api/v1/auth/sso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'microsoft',
          email: 'alex.rivera@eventpulse.io',
          name: 'Alex Rivera'
        })
      }));
      const ssoData = await ssoRes.json();
      const token = ssoData.data.token;
      const userId = ssoData.data.user.id;

      // Step B: Purchase ticket for evt_demo_fest_2026
      const purchaseRes = await app.fetch(new Request('http://localhost/api/v1/events/evt_demo_fest_2026/purchase', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          nationalId: '77889900',
          ticketTier: 'VIP'
        })
      }));
      const purchaseBody = await purchaseRes.json();
      expect(purchaseRes.status).toBe(201);
      expect(purchaseBody.success).toBe(true);
      expect(purchaseBody.data.ticket.nationalId).toBe('77889900');
      expect(purchaseBody.data.voucher).toBeDefined();

      // Step C: Query tickets via GET /api/v1/tickets
      const ticketsRes = await app.fetch(new Request('http://localhost/api/v1/tickets', {
        headers: { 'Authorization': `Bearer ${token}` }
      }));
      const ticketsBody = await ticketsRes.json();

      expect(ticketsRes.status).toBe(200);
      expect(ticketsBody.success).toBe(true);
      expect(Array.isArray(ticketsBody.data)).toBe(true);
      const userTicket = ticketsBody.data.find((t: any) => t.nationalId === '77889900');
      expect(userTicket).toBeDefined();
      expect(userTicket.ticketTier).toBe('VIP');
      expect(userTicket.voucher).toBeDefined();
    });
  });

  describe('3. AI Root Agent with Dynamic Live Inventory & Capacity', () => {
    it('Should answer list_events intent querying the real repository', async () => {
      // Arrange
      const req = new Request('http://localhost/api/v1/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: 'list_events'
        })
      });

      // Act
      const res = await app.fetch(req);
      const body = await res.json();

      // Assert
      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.events.length).toBeGreaterThan(0);
      expect(body.events[0].id).toBe('evt_demo_fest_2026');
    });

    it('Should answer natural language assistant queries reflecting live venue occupancy and available stock', async () => {
      // Arrange
      const req = new Request('http://localhost/api/v1/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: 'assistant',
          parameters: {
            eventId: 'evt_demo_fest_2026',
            query: '¿Quedan entradas disponibles para el festival y cuál es el aforo?'
          }
        })
      });

      // Act
      const res = await app.fetch(req);
      const body = await res.json();

      // Assert
      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.response).toContain('Festival Internacional');
      expect(body.liveEventState).toBeDefined();
      expect(body.liveEventState.totalCapacity).toBe(100);
      expect(body.liveEventState.availableTickets).toBeDefined();
    });
  });

  describe('4. Computer Vision Egress Check-Out & Live WebSocket Decrement', () => {
    it('Should decrement capacity when people exit and broadcast telemetry update', async () => {
      // Arrange: Seed capacity to 5 people inside
      const event = await globalEventRepository.findById('evt_demo_fest_2026');
      await globalEventRepository.updateEventOptimistic({
        ...event!,
        currentCapacity: 5
      }, event!.version);

      let capturedTelemetry: any = null;
      onEvent('TICKET_SCANNED', (payload) => {
        if (payload.eventId === 'evt_demo_fest_2026' && payload.nationalId === 'CAMERA_VISION_EXIT') {
          capturedTelemetry = payload;
        }
      });

      // Act: Simulate camera detecting 2 people walking out
      const req = new Request('http://localhost/api/v1/vision/check-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: 'evt_demo_fest_2026',
          count: 2
        })
      });

      const res = await app.fetch(req);
      const body = await res.json();

      // Assert
      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data.previousCapacity).toBe(5);
      expect(body.data.currentCapacity).toBe(3);
      expect(body.data.exitedCount).toBe(2);

      // Verify event in repository
      const updated = await globalEventRepository.findById('evt_demo_fest_2026');
      expect(updated?.currentCapacity).toBe(3);

      // Verify WebSocket broadcast event dispatched
      expect(capturedTelemetry).not.toBeNull();
      expect(capturedTelemetry.currentCapacity).toBe(3);
    });

    it('Should prevent capacity from dropping below 0 even with excessive egress count', async () => {
      // Act: Exit 100 people when only 3 are inside
      const req = new Request('http://localhost/api/v1/vision/check-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: 'evt_demo_fest_2026',
          count: 100
        })
      });

      const res = await app.fetch(req);
      const body = await res.json();

      // Assert: Clamped safely at 0
      expect(res.status).toBe(200);
      expect(body.data.currentCapacity).toBe(0);
      expect(body.data.alertLevel).toBe('NORMAL');
    });
  });
});
