# Architecture Decision Records (ADR)
**Product:** EventPulse — Ticketing, Atomic Resale & Real-Time Venue Telemetry Platform

---

## ADR-001: Backend Runtime Selection (Bun vs. Node.js)
- **Status:** Accepted
- **Date:** 2026-10-29

### Context
Event ticketing bursts, sub-second QR cryptographic validation, and concurrent WebSocket telemetry streams require low I/O overhead and fast startup times.

### Decision
Adopt **Bun (v1.4+)** as the official backend runtime, package manager, and test runner (`bun test`).

### Alternatives Considered
- **Node.js 20 LTS + tsx/swc:** Proven ecosystem, but requires external transpilation tooling, separate test frameworks, and third-party WebSocket servers (`ws`/`socket.io`).

### Consequences
- **Positive:**
  - Native TypeScript execution with zero compilation step during development.
  - Native WebSocket upgrade/broadcast engine integrated inside `Bun.serve`.
  - Built-in test runner reduces local and CI test cycles to milliseconds.
- **Trade-offs:**
  - Requires keeping runtime compatibility aligned with Bun's Web Standard APIs.

---

## ADR-002: Minimal Typed API Framework (Hono vs. Express / NestJS)
- **Status:** Accepted
- **Date:** 2026-10-29

### Context
The ticketing API needs minimal routing latency and first-class TypeScript ergonomics without heavy decorator/DI container overhead.

### Decision
Select **Hono** as the HTTP router and middleware framework.

### Alternatives Considered
- **Express:** Legacy callback model lacking native Web Standards (`Request`/`Response`) and strong typing.
- **NestJS:** Rich enterprise structure, but adds runtime abstraction and bundle weight unnecessary for edge/Bun microservices.

### Consequences
- **Positive:** O(1) routing performance, clean integration with `secureHeaders`/CORS middlewares, and zero-friction unit testing via `app.fetch()`.
- **Trade-offs:** Modular boundaries rely on disciplined Clean Architecture folders rather than framework-enforced decorators.

---

## ADR-003: Hexagonal Architecture & Workspace Monorepo
- **Status:** Accepted
- **Date:** 2026-10-29

### Context
Domain rules (OCC ticket allocation, atomic ownership resale, check-in state invariants) must stay isolated from transport protocols, storage drivers, and external AI/vision providers.

### Decision
Organize the repository as a Bun workspace monorepo with strict Clean/Hexagonal layering:
- `packages/shared`: Shared Zod schemas and cross-service domain contracts.
- `apps/backend`: Strict separation across `domain`, `application`, `infrastructure`, `presentation`, `ai`, and `vision`.
- `apps/frontend`: React 18 + Vite + TypeScript SPA powered by decoupled Zustand state stores.

### Consequences
- **Positive:** Domain use cases execute deterministically in memory during tests and swap cleanly to PostgreSQL/Redis in production.
- **Trade-offs:** Requires disciplined synchronization of shared schemas when contracts evolve.

---

## ADR-004: Zero-External-API Native Localization Engine
- **Status:** Accepted
- **Date:** 2026-10-29

### Context
Multilingual operations (`ES` / `EN`) must switch instantaneously offline and in restricted network environments without paying third-party translation API latencies or failure risks.

### Decision
Maintain a strictly typed bilingual TypeScript dictionary (`apps/frontend/src/lib/i18n/translations.ts`) managed by a reactive Zustand store (`useI18nStore`), backed by automated structural parity tests.

### Consequences
- **Positive:** Instant zero-latency locale switching, complete offline resilience, and compile-time key checking.
- **Trade-offs:** Copy updates are managed directly inside version-controlled source files rather than an external CMS.

---

## ADR-005: Native Argon2id Hashing via `Bun.password` vs. Third-Party Libraries
- **Status:** Accepted
- **Date:** 2026-10-29

### Context
To satisfy OWASP authentication hardening against GPU/ASIC brute-force attacks, password storage requires a memory-hard KDF without fragile native C++ build dependencies on Windows/Linux hosts.

### Decision
Use `Bun.password.hash()` and `Bun.password.verify()` configured with **Argon2id** and automatic per-hash cryptographic salts.

### Consequences
- **Positive:** Zero native `node-gyp` build issues and strong resistance to hardware cracking.
- **Trade-offs:** Server host environment must run Bun.

---

## ADR-006: Decoupled Binary Storage via Azure Blob Storage & Ephemeral SAS Tokens
- **Status:** Accepted
- **Date:** 2026-10-29

### Context
Persisting binary assets (event media, PDF receipts, voucher artifacts) inside relational tables bloats backups and exhausts database connection pools.

### Decision
Offload binary assets to **Azure Blob Storage** and grant constrained read access through short-lived read-only **SAS Tokens** (`AzureBlobStorageService`) with local mock degradation when cloud credentials are absent.

### Consequences
- **Positive:** Relational storage stays focused on ACID ticketing transactions while downloads scale via CDN/object storage.
- **Trade-offs:** Requires clock synchronization for strict SAS validity windows.

---

## ADR-007: Anti-Overselling via Optimistic Concurrency Control (OCC)
- **Status:** Accepted
- **Date:** 2026-10-29

### Context
Flash ticket sales trigger concurrent read/write contention on the last remaining inventory units. Pessimistic row locks (`SELECT ... FOR UPDATE`) cause lock contention, pool exhaustion, and deadlock cascades under load.

### Decision
Implement **Optimistic Concurrency Control (OCC)** using an integer `version` field paired with bounded retries and randomized jitter:
```sql
UPDATE events
SET available_tickets = available_tickets - 1, version = version + 1
WHERE id = $id AND version = $expectedVersion;
```

### Consequences
- **Positive:** High read throughput and mathematical prevention of negative inventory (`Overselling`).
- **Trade-offs:** Contending clients beyond retry limits receive deterministic `409 Conflict` responses and must retry at the caller level.

---

## ADR-008: Ephemeral JWT Dynamic QR Codes with Nonce Anti-Replay
- **Status:** Accepted
- **Date:** 2026-10-29
- **Evidence:** `apps/backend/src/infrastructure/security/qrService.ts`

### Context
Static QR images or screenshots shared via messaging apps allow fraudulent duplicate entry attempts. Turnstile scanners also need stateless cryptographic verification.

### Decision
Mint every pass QR as a signed HS256 JWT carrying:
- `sub` / `ticketId`: immutable pass identifier
- `eventId`: target venue scope
- `nationalId`: identity document binding
- `nonce`: unique per-issuance UUID preventing token replay patterns
- `exp`: short 300-second time-to-live

### Consequences
- **Positive:** Offline-capable signature verification and narrowed replay window.
- **Trade-offs:** Secret key rotation and clock drift between mobile wallets and gates must remain synchronized.

---

## ADR-009: Atomic Resale Transfer with Source Pass Revocation
- **Status:** Accepted
- **Date:** 2026-10-29
- **Evidence:** `apps/backend/src/application/use-cases/resellTicketUseCase.ts`

### Context
Peer-to-peer ticket transfers introduce two risks: double-spending a single pass to multiple buyers or the seller scanning the revoked original QR at the gate after payment.

### Decision
Model resale as a single atomic ownership transfer guarded by ticket version OCC:
- Only the verified current `ownerId` may trigger resale.
- Passes in `USED`, `TRANSFERRED`, or `REVOKED` state are rejected deterministically.
- Transferring transitions the original pass permanently to `TRANSFERRED` and issues a new pass (`ISSUED`) bound to the buyer's `newOwnerId` and `newNationalId` with a fresh cryptographic nonce.

### Consequences
- **Positive:** Every ticket has exactly one valid active cryptographic credential at any point in time.
- **Trade-offs:** Concurrent resale and check-in race conditions must fail safely via optimistic version checks.

---

## ADR-010: Event-Driven Telemetry via EventBus & Native WebSockets
- **Status:** Accepted
- **Date:** 2026-10-29
- **Evidence:** `apps/backend/src/infrastructure/eventBus.ts`, `apps/backend/src/index.ts`

### Context
Polling telemetry REST endpoints at high frequency increases backend load and delays saturation alerts when venue occupancy approaches regulatory limits (`>= 80%` / `>= 90%`).

### Decision
Publish `TICKET_SCANNED` domain events to a decoupled `EventBus` upon every check-in or vision check-out, broadcasting `TELEMETRY_UPDATE` frames over Bun native WebSockets (`/ws/events/:eventId/telemetry`), while retaining `GET /api/v1/events/:eventId/telemetry` as an HTTP fallback snapshot.

### Consequences
- **Positive:** Sub-second live dashboard updates without coupling domain use cases to socket management.
- **Trade-offs:** Multi-instance horizontal scaling requires backing the in-memory `EventBus` with Redis Pub/Sub or NATS.

---

## ADR-011: Provider-Agnostic AI Agent & Vision Egress Adapters
- **Status:** Accepted
- **Date:** 2026-10-30
- **Evidence:** `apps/backend/src/ai/rootAgent.ts`, `apps/backend/src/ai/googleVertexService.ts`, `apps/backend/src/vision/yoloService.ts`

### Context
Direct coupling to cloud LLM or computer vision SDKs prevents deterministic CI testing and fails completely without live API keys.

### Decision
Isolate external providers behind clean domain adapters (`handleVertexIntent`, `detectExit`) orchestrated by `rootAgent.ts`, falling back deterministically to live in-memory inventory and occupancy state when external credentials are unconfigured.

### Consequences
- **Positive:** Full CI testability without external network calls and uninterrupted operational fallback.
- **Trade-offs:** External provider telemetry hooks and rate limits must be layered before enabling paid inference in production.

---

## ADR-012: Unified Federated SSO & Stateless RBAC Session Flow
- **Status:** Accepted
- **Date:** 2026-11-26
- **Evidence:** `apps/backend/src/index.ts` (`POST /api/v1/auth/sso`)

### Context
Venue operators, gate staff, and attendees require both standard credential login and streamlined SSO sign-in while enforcing strict Role-Based Access Control (`ADMIN`, `ORGANIZER`, `STAFF`, `ATTENDEE`).

### Decision
Expose a unified federated SSO endpoint (`POST /api/v1/auth/sso`) alongside `POST /api/v1/auth/login`, minting short-lived signed JWT claims consumed consistently across REST routes and frontend session persistence.

### Consequences
- **Positive:** Unified RBAC enforcement across all protected routes and frictionless profile onboarding.
- **Trade-offs:** Production deployment must verify external OAuth ID tokens against upstream JWKS endpoints before minting platform sessions.

---

## ADR-013: Bi-Directional Occupancy Telemetry with Vision Egress Check-Out
- **Status:** Accepted
- **Date:** 2026-11-26
- **Evidence:** `apps/backend/src/index.ts` (`POST /api/v1/vision/check-out`)

### Context
Tracking only inbound gate scans permanently inflates occupancy metrics when attendees leave through perimeter exits, distorting saturation warnings.

### Decision
Implement `POST /api/v1/vision/check-out` to process edge camera egress counts (or image frames via YOLO adapter), decrement occupancy atomically clamped to `>= 0`, recompute alert thresholds, and emit `TELEMETRY_UPDATE` broadcasts to all subscribed WebSocket clients.

### Consequences
- **Positive:** Accurate net live occupancy inside the venue and immediate relief of critical saturation alerts upon egress.
- **Trade-offs:** Multi-camera overlap deduplication is delegated to edge inference preprocessing.

---

## ADR-014: React + Vite Control Plane, Live State Hydration & Resilient Client Layer
- **Status:** Accepted
- **Date:** 2026-11-26
- **Evidence:** `apps/frontend/src/`

### Context
The client control plane must unify three distinct operational personas (Attendee Wallet, Access Control Gate, Live Venue Operations) with zero stale state on reload, real scannable QR generation, and uninterrupted offline/fallback resilience.

### Decision
1. **Vite + React 18 + Tailwind CSS:** Fast static SPA delivery with glassmorphic dark-mode UI hierarchy and mobile-first touch targets.
2. **Server-First Hydration in Zustand (`useAuthStore`, `useEventStore`):** Synchronize event catalog inventory and owned passes from `GET /api/v1/events` and `GET /api/v1/tickets` on startup and post-mutation when the API is reachable, falling back cleanly to simulated sandbox mode when offline.
3. **Resilient Networking (`ApiClient` + `TelemetryWebSocketClient`):** Exponential backoff WebSocket reconnection paired with HTTP telemetry snapshot polling, real SVG QR passes via `qrcode.react` (300s countdown), single-use voucher stamps, atomic resale validation, and Vision Check-Out controls.

### Consequences
- **Positive:** Consistent end-to-end UX across mobile gates and desktop command centers with strict compile-time safety and zero stale cache drift.
- **Trade-offs:** Requires configuring `VITE_API_URL` when deploying frontend static assets on an origin separate from the backend API.
