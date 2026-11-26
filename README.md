# EventPulse — SaaS Ticketing, Atomic Resale & Live Venue Telemetry

[![Runtime: Bun](https://img.shields.io/badge/Runtime-Bun%20v1.4+-black?logo=bun)](https://bun.sh/)
[![Backend: Hono](https://img.shields.io/badge/Backend-Hono-E36002?logo=hono)](https://hono.dev/)
[![Frontend: React + Vite](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Vite-61DAFB?logo=react)](https://react.dev/)
[![Architecture: Hexagonal](https://img.shields.io/badge/Architecture-Clean%20%2F%20Hexagonal-blue)](#system-architecture)
[![Security: OWASP + OCC](https://img.shields.io/badge/Security-OWASP%20%2B%20OCC%20%2B%20JWT-emerald)](#security-concurrency--reliability)

**EventPulse** is a distributed SaaS platform engineered for high-throughput event ticketing, fraud-resistant atomic resale, identity-linked ephemeral QR passes, and real-time venue occupancy telemetry powered by WebSockets, computer vision egress tracking, and an inventory-aware AI operations assistant.

---

## Key Capabilities

- **High-Concurrency Ticketing (OCC):** Optimistic Concurrency Control (`version` lock + retry jitter) eliminates overselling and race conditions during flash ticket drops.
- **Dynamic Cryptographic QR Passes (300s TTL):** Ephemeral JWTs bound to attendee national ID and cryptographic nonces neutralize static screenshots and unauthorized ticket sharing.
- **Atomic Anti-Fraud Resale & Internal Vouchers:** Single-transaction ticket transfer atomically revokes the seller pass (`TRANSFERRED`), mints a fresh pass for the new owner, and manages single-use perk vouchers (`MERCH_DISCOUNT`, `DRINK_PASS`, `SNACK_PASS`).
- **Real-Time Venue Telemetry & Saturation Alerts:** Event-driven `EventBus` broadcasts gate check-ins and vision-based exits over native Bun WebSockets (`WS /ws/events/:eventId/telemetry`) with automatic HTTP polling fallback (`WARNING_SATURATION >= 80%`, `CRITICAL_SATURATION >= 90%`).
- **Enterprise Auth & Custom Zero-Dependency i18n:** Stateless JWT authentication (`POST /api/v1/auth/login`), federated SSO (`POST /api/v1/auth/sso`), role-based switching (`ATTENDEE`, `STAFF`, `ORGANIZER`, `ADMIN`), and a strictly typed in-memory `ES` / `EN` localization engine.

---

## System Architecture

```text
proyecto-eventos-aforo/
├── Bitacora.md                     # Architecture Decision Records (ADR-001 to ADR-014)
├── Autoria.md                      # Engineering changelog & module release milestones
├── README.md                       # Product & technical platform documentation
├── package.json                    # Monorepo workspaces configuration
│
├── apps/
│   ├── backend/                    # API REST & WebSocket Telemetry Server (Bun + Hono)
│   │   ├── src/
│   │   │   ├── domain/             # Entities, value objects & repository ports
│   │   │   ├── application/        # Use cases (Purchase, Resell, Redeem, CheckIn)
│   │   │   ├── infrastructure/     # Repositories, EventBus, Argon2id, JWT, QR, Azure SAS
│   │   │   ├── presentation/       # Hono routers & stateless auth middlewares
│   │   │   ├── ai/                 # Intent-routing operational AI assistant
│   │   │   └── vision/             # Edge vision egress check-out processor
│   │   └── tests/                  # Automated unit & integration test suites
│   │
│   └── frontend/                   # SPA Control Plane & Digital Wallet (React 18 + Vite + Tailwind + Zustand)
│       ├── src/
│       │   ├── components/         # Attendee Wallet, Gate Console, Live Venue Operations, Auth Modal
│       │   ├── lib/api/            # HTTP & reconnecting WebSocket client layer
│       │   ├── lib/i18n/           # Zero-external-API ES/EN localization store
│       │   └── stores/             # Zustand state stores with live server hydration
│       └── tests/                  # Frontend state, i18n, auth & operational tests
│
└── packages/
    └── shared/                     # Shared TypeScript types & Zod domain schemas
```

---

## Technology Stack

| Layer | Technology | Rationale |
|---|---|---|
| **Runtime & Test Runner** | **Bun v1.4+** | Sub-millisecond cold starts, native WebSocket server (`Bun.serve`), built-in `Argon2id` password hashing, and unified fast test runner. |
| **API Framework** | **Hono** | Minimal overhead routing, standard Web APIs (`Request`/`Response`), native JWT and OWASP security header middlewares. |
| **Frontend Application** | **React 18 + TypeScript + Vite** | Fast HMR development, strict static typing, and lightweight static asset bundling. |
| **Styling System** | **Tailwind CSS + Lucide Icons** | Responsive utility-first dark-mode UI with semantic tokens and accessible touch targets. |
| **State Management** | **Zustand** | Decoupled reactive stores synchronizing server truth across views without context boilerplate. |
| **QR Rendering** | **qrcode.react** | Client-side SVG scannable QR generation with high error correction (`Level H`). |
| **Shared Contracts** | **Zod** | Runtime schema validation and shared domain enums across workspace boundaries. |

---

## Core API Endpoints

| Method & Path | Auth | Description |
|---|---|---|
| `GET /health` | Public | Service health & runtime telemetry |
| `POST /api/v1/auth/login` | Public | Corporate credential login returning signed Bearer JWT |
| `POST /api/v1/auth/sso` | Public | Federated SSO login (`google` / `microsoft`) |
| `GET /api/v1/events` | Public | List active events and live inventory |
| `POST /api/v1/events/:eventId/purchase` | Bearer | Atomic ticket + voucher purchase using OCC |
| `GET /api/v1/tickets` | Bearer | Query caller tickets (or venue-wide for Staff/Admin) |
| `GET /api/v1/tickets/:ticketId/qr` | Bearer | Mint dynamic cryptographic QR token (300s TTL) |
| `POST /api/v1/tickets/:ticketId/resell` | Bearer | Atomic resale revoking source ticket (`TRANSFERRED`) |
| `POST /api/v1/vouchers/:voucherId/redeem` | Bearer | Single-use internal perk voucher redemption (`REDEEMED`) |
| `POST /api/v1/tickets/check-in` | Bearer | Atomic gate validation (`409 DOUBLE_ENTRY_VIOLATION` on replay) |
| `GET /api/v1/events/:eventId/telemetry` | Public | Real-time occupancy & alert threshold snapshot |
| `WS /ws/events/:eventId/telemetry` | Upgrade | Live bi-directional occupancy broadcast channel |
| `POST /api/v1/vision/check-out` | Public | Edge camera egress check-out decrementing occupancy |
| `POST /api/v1/assistant` | Public | Operations AI agent (`list_events`, `occupancy_status`, `assistant`) |

---

## Local Development & Verification

### Prerequisites
- [Bun](https://bun.sh/) `>= 1.4.0`

### 1. Install Dependencies
```bash
bun install
```

### 2. Start Services
```bash
# Terminal 1 — Backend API & WebSocket server (http://localhost:4000)
bun run dev:backend

# Terminal 2 — Frontend application (http://localhost:3000)
bun run dev:frontend
```

Configure `apps/backend/.env` from `apps/backend/.env.example` and optionally set `VITE_API_URL` in `apps/frontend` when targeting a non-local backend host.

#### Default Operational Sandbox Credentials
- **Attendee:** `alex.rivera@eventpulse.io` / `Admin123*`
- **Gate Staff:** `staff@eventpulse.io` / `Admin123*`
- **Organizer:** `organizer@eventpulse.io` / `Admin123*`
- **Administrator:** `admin@eventpulse.io` / `Admin123*`

### 3. Run Tests & Production Builds
```bash
# Run full monorepo test suite (backend + frontend)
bun run test

# Build frontend static bundle
bun --cwd apps/frontend run build

# Bundle backend server for Bun target
bun build ./apps/backend/src/index.ts --target bun
```

---

## Security, Concurrency & Reliability
- **OWASP Hardening:** Security response headers (`Content-Security-Policy`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`), Argon2id key derivation (`Bun.password`), and HMAC-SHA256 stateless JWT verification.
- **Anti-Overselling & Anti-Replay:** Optimistic locking prevents inventory drift under burst traffic while ticket-level state locks (`ISSUED` -> `USED` / `TRANSFERRED`) and national ID binding block duplicate venue entry.
- **Structured Observability:** JSON logs enriched with per-request UUID `traceId` correlation across Hono middleware and domain use cases.
