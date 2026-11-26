# Technical Changelog & Engineering Milestones
**Platform:** EventPulse — SaaS Ticketing, Atomic Resale & Real-Time Venue Telemetry

---

## Release & Module History

| Version / Module | Engineering Scope | Verification & Tests | Status |
|---|---|---|---|
| **v0.1.0 — Core Foundation** | Workspace monorepo setup, Bun + Hono API bootstrap, Clean Architecture boundaries, OWASP security response headers, Zod shared contracts, custom native `ES/EN` i18n foundation | `health.test.ts` (2 pass — Health & OWASP headers) | Released |
| **v0.2.0 — Auth & Storage** | Argon2id hashing (`Bun.password`), HMAC-SHA256 stateless JWT auth middleware, structured JSON request logger with `traceId`, decoupled Azure Blob SAS token service | `security.test.ts` (8 pass — Argon2id, JWT, Bearer middleware, SAS URLs) | Released |
| **v0.3.0 — Transactional OCC Core** | Optimistic Concurrency Control (`version` lock + backoff jitter), PostgreSQL ACID schema (`schema.sql`), concurrent inventory stress validation | `concurrency.test.ts` (3 pass — zero overselling under parallel contention) | Released |
| **v0.4.0 — Ephemeral QR & Resale** | Dynamic 300s QR signing (`QRService`), national ID ticket binding, internal single-use voucher issuance/redemption (`MERCH_DISCOUNT`, `DRINK_PASS`, `SNACK_PASS`), atomic ticket resale (`ISSUED` -> `TRANSFERRED`) | `qr_resale.test.ts` (7 pass — QR tamper detection, voucher single-use, atomic resale invariants) | Released |
| **v0.5.0 — Event-Driven Telemetry** | Atomic gate check-in (`POST /api/v1/tickets/check-in`), double-entry & identity replay prevention (`409 DOUBLE_ENTRY_VIOLATION`), `EventBus` -> native Bun WebSocket broadcast, saturation thresholds (`80%` / `90%`) & HTTP snapshot fallback | `checkin_telemetry.test.ts` (6 pass — check-in, anti-replay, saturation alerts, EventBus & HTTP telemetry) | Released |
| **v0.6.0 — AI & Vision Egress** | Inventory-aware AI operations assistant (`POST /api/v1/assistant`), federated SSO endpoint (`POST /api/v1/auth/sso`), catalog & ticket query endpoints (`GET /api/v1/events`, `/api/v1/tickets`), vision camera egress check-out (`POST /api/v1/vision/check-out`) | `integration_ai_sso.test.ts` (8 pass — SSO, persistent inventory queries, AI agent intents, vision egress decrement) | Released |
| **v1.0.0 — Frontend Control Plane** | Production React 18 + Vite + Tailwind + Zustand SPA (`apps/frontend`): real scannable QR passes via `qrcode.react` (300s countdown), live backend hydration (`GET /api/v1/events`, `/api/v1/tickets`), voucher redemption stamp, validated atomic resale modal, Gate Check-In & Vision Check-Out console, reconnecting WS telemetry with exponential backoff, AI operations chat widget, non-intrusive toasts, skeleton loaders & `ES/EN` zero-API localization | Monorepo verification via `bun run test` & clean Vite/Bun builds | Current |

---

## Key Architecture & Engineering Outcomes

- **Relational Concurrency Integrity:** `apps/backend/src/infrastructure/database/schema.sql` enforces UUID keys, non-negative capacity/inventory `CHECK` constraints, and `version` columns for Optimistic Concurrency Control.
- **Zero-Overselling Guarantee:** Concurrent purchase bursts execute against atomic version checks with jittered retries (`purchaseTicketUseCase.ts`).
- **Ephemeral Anti-Replay Passes:** 300-second signed JWT QRs with per-issuance nonces and immediate `USED` / `TRANSFERRED` state transitions prevent screenshot sharing and double entry.
- **Bi-Directional Live Telemetry:** Event check-ins and edge vision check-outs emit domain events over native Bun WebSockets, backed by automatic HTTP telemetry fallback and exponential backoff reconnection in `apps/frontend`.
- **Resilient Operations UX:** Unified dark-mode control plane connects seamlessly to `http://localhost:4000` (`API Connected`) with deterministic fallback (`Offline Demo Mode`) for disconnected QA verification.
