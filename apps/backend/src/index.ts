import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { Logger } from './infrastructure/logging/logger';
import { BunPasswordHasher } from './infrastructure/security/passwordHasher';
import { JwtService } from './infrastructure/security/jwtService';
import { authMiddleware } from './presentation/middlewares/authMiddleware';
import { AzureBlobStorageService } from './infrastructure/storage/azureBlobService';
import { aiRouter } from './presentation/routes/aiRoutes';
import { globalEventRepository, globalTicketRepository } from './infrastructure/database/repositories';
import { PurchaseTicketUseCase, SoldOutError, ConcurrencyConflictError } from './application/use-cases/purchaseTicketUseCase';
import { ResellTicketUseCase, InvalidResaleOperationError } from './application/use-cases/resellTicketUseCase';
import { RedeemVoucherUseCase, VoucherRedemptionError } from './application/use-cases/redeemVoucherUseCase';
import { CheckInUseCase, CheckInError, DoubleEntryCheckInError } from './application/use-cases/checkInUseCase';
import { QRService } from './infrastructure/security/qrService';
import { onEvent } from './infrastructure/eventBus';

export const app = new Hono();
const passwordHasher = new BunPasswordHasher();
const storageService = new AzureBlobStorageService();

// Domain Use Cases
const purchaseUseCase = new PurchaseTicketUseCase(globalEventRepository, globalTicketRepository);
const resellUseCase = new ResellTicketUseCase(globalTicketRepository);
const redeemVoucherUseCase = new RedeemVoucherUseCase(globalTicketRepository);
const checkInUseCase = new CheckInUseCase(globalEventRepository, globalTicketRepository);

// In-Memory WebSocket connection registry mapped by eventId
export const activeEventSockets = new Map<string, Set<any>>();

// Wire Domain EventBus to real-time WebSocket broadcast
onEvent('TICKET_SCANNED', (payload) => {
  const sockets = activeEventSockets.get(payload.eventId);
  if (sockets && sockets.size > 0) {
    const message = JSON.stringify({
      type: 'TELEMETRY_UPDATE',
      ...payload
    });
    for (const ws of sockets) {
      try {
        ws.send(message);
      } catch (err) {
        Logger.warn('WebSocket broadcast failed for client', { error: String(err) });
      }
    }
  }
});

// OWASP Security & Middleware
app.use('*', secureHeaders());
app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization']
}));

// Request Tracking Middleware (Structured Logs)
app.use('*', async (c, next) => {
  const start = Date.now();
  const traceId = crypto.randomUUID();
  c.set('traceId', traceId);

  Logger.info(`Incoming Request: ${c.req.method} ${c.req.url}`, {
    method: c.req.method,
    path: c.req.path
  }, traceId);

  await next();

  const duration = Date.now() - start;
  Logger.info(`Completed Request: ${c.req.method} ${c.req.url} - Status ${c.res.status}`, {
    status: c.res.status,
    durationMs: duration
  }, traceId);
});

// AI routes (Phase 6)
app.route('/api/v1', aiRouter);

// Root informational endpoint providing service status and versioning
app.get('/', (c) => {
  return c.json({
    name: 'API Sistema de Entradas y Aforo - TICS316',
    version: '1.0.0',
    status: 'online',
    documentation: '/api/v1',
    timestamp: new Date().toISOString()
  });
});

// Health check endpoint
app.get('/health', (c) => {
  return c.json({
    status: 'ok',
    service: 'eventos-aforo-backend',
    runtime: 'Bun',
    framework: 'Hono',
    timestamp: new Date().toISOString()
  });
});

// --- Authentication routes (Phase 2) ---
app.post('/api/v1/auth/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const { email, password } = body;

  if (!email || !password) {
    return c.json({ success: false, error: 'Email y contraseña requeridos.' }, 400);
  }

  const mockDbPasswordHash = await passwordHasher.hash('SuperSecret2026!');
  const isMatch = await passwordHasher.verify(password, mockDbPasswordHash);

  if (!isMatch || email !== 'admin@eventos.com') {
    Logger.warn('Intento de inicio de sesión fallido', { email });
    return c.json({ success: false, error: 'Credenciales inválidas.' }, 401);
  }

  const token = await JwtService.generateToken({
    sub: 'usr_admin_001',
    email,
    role: 'ADMIN'
  }, 3600);

  return c.json({
    success: true,
    data: {
      token,
      expiresIn: 3600,
      tokenType: 'Bearer'
    }
  });
});

// Protected route with JWT Middleware
app.get('/api/v1/user/profile', authMiddleware, (c) => {
  const user = c.get('user');
  return c.json({
    success: true,
    data: {
      profile: user,
      message: 'Acceso autorizado mediante token JWT verificado.'
    }
  });
});

// File upload endpoint using Azure Blob Storage
app.post('/api/v1/storage/upload', authMiddleware, async (c) => {
  const body = await c.req.parseBody();
  const file = body['file'];

  if (!file || !(file instanceof File)) {
    return c.json({ success: false, error: 'No se envió ningún archivo válido.' }, 400);
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const result = await storageService.uploadFile(buffer, file.name, file.type);

  return c.json({
    success: true,
    data: result
  });
});

// ====================================================================
// FASE 4: TICKETING, COMPRA CON OCC, QR DINÁMICO & REVENTA ATÓMICA
// ====================================================================

// 1. Purchase ticket with Optimistic Concurrency Control, nationalId linkage, and internal voucher
app.post('/api/v1/events/:eventId/purchase', authMiddleware, async (c) => {
  const user = c.get('user');
  const eventId = c.req.param('eventId');
  const body = await c.req.json().catch(() => ({}));
  const { nationalId, ticketTier } = body;

  try {
    const result = await purchaseUseCase.execute({
      eventId,
      buyerId: user.sub,
      nationalId: nationalId || `DNI-${user.sub.slice(0, 8)}`,
      ticketTier: ticketTier || 'GENERAL'
    });
    return c.json({ success: true, data: result }, 201);
  } catch (err: any) {
    if (err instanceof SoldOutError || err instanceof ConcurrencyConflictError) {
      return c.json({ success: false, error: err.message }, 409);
    }
    return c.json({ success: false, error: err.message || 'Error processing purchase' }, 400);
  }
});

// 2. Generate dynamic, signed cryptographic QR token for event check-in
app.get('/api/v1/tickets/:ticketId/qr', authMiddleware, async (c) => {
  const user = c.get('user');
  const ticketId = c.req.param('ticketId');
  const ticket = await globalTicketRepository.findById(ticketId);

  if (!ticket) {
    return c.json({ success: false, error: 'Ticket not found' }, 404);
  }

  if (ticket.ownerId !== user.sub && user.role !== 'ADMIN' && user.role !== 'STAFF') {
    return c.json({ success: false, error: 'Unauthorized: caller is not the owner of this ticket' }, 403);
  }

  if (ticket.status !== 'ISSUED') {
    return c.json({ success: false, error: `Cannot generate QR: ticket is in status ${ticket.status}` }, 400);
  }

  const qrToken = await QRService.generateQR({
    ticketId: ticket.id,
    eventId: ticket.eventId,
    ownerId: ticket.ownerId,
    nationalId: ticket.nationalId,
    expiresInSeconds: 300
  });

  return c.json({
    success: true,
    data: {
      ticketId: ticket.id,
      eventId: ticket.eventId,
      nationalId: ticket.nationalId,
      qrToken,
      expiresIn: 300,
      tokenType: 'Bearer'
    }
  });
});

// 3. Atomic Anti-Fraud Ticket Resale
app.post('/api/v1/tickets/:ticketId/resell', authMiddleware, async (c) => {
  const user = c.get('user');
  const ticketId = c.req.param('ticketId');
  const body = await c.req.json().catch(() => ({}));
  const { newOwnerId, newNationalId, resalePrice } = body;

  if (!newOwnerId || !newNationalId) {
    return c.json({ success: false, error: 'newOwnerId and newNationalId are required fields' }, 400);
  }

  try {
    const result = await resellUseCase.execute({
      ticketId,
      sellerId: user.sub,
      newOwnerId,
      newNationalId,
      resalePrice
    });
    return c.json({ success: true, data: result });
  } catch (err: any) {
    if (err instanceof InvalidResaleOperationError) {
      return c.json({ success: false, error: err.message }, 400);
    }
    return c.json({ success: false, error: err.message || 'Resale transfer failed' }, 500);
  }
});

// 4. Single-use internal voucher redemption
app.post('/api/v1/vouchers/:voucherId/redeem', authMiddleware, async (c) => {
  const user = c.get('user');
  const voucherId = c.req.param('voucherId');

  try {
    const result = await redeemVoucherUseCase.execute({
      voucherId,
      userId: user.sub
    });
    return c.json({
      success: true,
      data: {
        voucher: result,
        message: 'Voucher successfully redeemed.'
      }
    });
  } catch (err: any) {
    if (err instanceof VoucherRedemptionError) {
      return c.json({ success: false, error: err.message }, 400);
    }
    return c.json({ success: false, error: err.message || 'Voucher redemption failed' }, 500);
  }
});

// ====================================================================
// FASE 5: CHECK-IN ATÓMICO, TELEMETRÍA EN VIVO Y AFORO EVENT-DRIVEN
// ====================================================================

// 5. Atomic check-in endpoint validating dynamic QR, preventing double entry and broadcasting capacity
app.post('/api/v1/tickets/check-in', authMiddleware, async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => ({}));
  const { qrToken } = body;

  if (!qrToken) {
    return c.json({ success: false, error: 'qrToken is required for venue check-in' }, 400);
  }

  try {
    const result = await checkInUseCase.execute({
      qrToken,
      staffUserId: user.sub
    });
    return c.json({ success: true, data: result });
  } catch (err: any) {
    if (err instanceof DoubleEntryCheckInError) {
      return c.json({ success: false, error: err.message, code: 'DOUBLE_ENTRY_VIOLATION' }, 409);
    }
    if (err instanceof CheckInError) {
      return c.json({ success: false, error: err.message }, 400);
    }
    return c.json({ success: false, error: err.message || 'Check-in validation failed' }, 400);
  }
});

// 6. Real-time telemetry snapshot endpoint (HTTP Fallback)
app.get('/api/v1/events/:eventId/telemetry', async (c) => {
  const eventId = c.req.param('eventId');
  const event = await globalEventRepository.findById(eventId);
  if (!event) {
    return c.json({ success: false, error: 'Event not found' }, 404);
  }

  const occupancyPercentage = Number(((event.currentCapacity / event.totalCapacity) * 100).toFixed(2));
  let alertLevel = 'NORMAL';
  if (occupancyPercentage >= 90) alertLevel = 'CRITICAL_SATURATION';
  else if (occupancyPercentage >= 80) alertLevel = 'WARNING_SATURATION';

  return c.json({
    success: true,
    data: {
      eventId: event.id,
      title: event.title,
      totalCapacity: event.totalCapacity,
      currentCapacity: event.currentCapacity,
      availableTickets: event.availableTickets,
      occupancyPercentage,
      alertLevel,
      timestamp: new Date().toISOString()
    }
  });
});

const PORT = process.env.PORT || 4000;
console.log(`Server starting on port ${PORT}...`);

// Bun Native Server with WebSocket Subscriptions
export default {
  port: PORT,
  fetch(req: Request, server: any) {
    const url = new URL(req.url);

    // WebSocket upgrade path: /ws/events/:eventId/telemetry
    if (url.pathname.startsWith('/ws/events/')) {
      const parts = url.pathname.split('/');
      const eventId = parts[3];
      if (server && typeof server.upgrade === 'function') {
        const upgraded = server.upgrade(req, { data: { eventId } });
        if (upgraded) {
          return undefined;
        }
      }
      return new Response('WebSocket upgrade failed or unsupported in this context', { status: 400 });
    }

    return app.fetch(req, server);
  },
  websocket: {
    open(ws: any) {
      const eventId = ws.data?.eventId;
      if (eventId) {
        if (!activeEventSockets.has(eventId)) {
          activeEventSockets.set(eventId, new Set());
        }
        activeEventSockets.get(eventId)!.add(ws);
        ws.send(JSON.stringify({
          type: 'SUBSCRIBED',
          eventId,
          timestamp: new Date().toISOString()
        }));
      }
    },
    message(ws: any, message: string) {
      ws.send(JSON.stringify({ type: 'ACK', received: message, timestamp: new Date().toISOString() }));
    },
    close(ws: any) {
      const eventId = ws.data?.eventId;
      if (eventId && activeEventSockets.has(eventId)) {
        activeEventSockets.get(eventId)!.delete(ws);
      }
    }
  }
};
