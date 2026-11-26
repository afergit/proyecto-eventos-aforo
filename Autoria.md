# Registro de Autoría y Trabajo Iterativo (TICS316)
**Asignatura:** Diseño de Software  
**Profesor (PO):** Nicolás Cenzano  
**Proyecto:** Plataforma de Venta, Reventa Segura y Control de Aforo de Entradas a Eventos

---

## Control de Fases y Commits

| Semana / Fase | Hito / Funcionalidad | Commit / Estado | Pruebas Automatizadas | Estado |
|---|---|---|---|---|
| **Fase 1** | Infraestructura Base: Monorepo, Bun + Hono API, Clean Architecture, i18n nativo, SSO Base | `2f8c7ab` | `bun test`: 2 pass (Health & OWASP Secure Headers) | Completado |
| **Fase 2** | Identidad, Auth (JWT + Hashing Argon2id), Azure Blob Storage (SAS), Structured Logs | `e854291` | Suite acumulada: 13 pass, 0 fail (Security, JWT & Storage) | Completado |
| **Fase 3** | Core Transaccional: Concurrencia masiva, Optimistic Locking & Schema SQL ACID | `f4df159` | 13 pass, 0 fail; incluye 3 pruebas de concurrencia / anti-sobreventa | Completado |
| **Fase 4** | Motor QRs Dinámicos Criptográficos & Reventa Atómica Antifraude con Vouchers | `7780f05` | `bun test`: 7 pass (QR firmado, DNI, canje de voucher y reventa antifraude) | Completado |
| **Fase 5** | Arquitectura Event-Driven (EventBus) & Telemetría de Aforo con WebSockets | `5b1b608` | `bun test`: 6 pass (Check-in atómico, anti-doble ingreso, alertas de saturación 80%/90% y WS broadcast) | Completado |
| **Fase 6** | Ecosistema IA & Visión: Agente con inventario real, SSO Institucional y Check-Out Visión | `5ac520f`, `68247c1` | `bun test`: 8 pass (SSO, persistencia GET, queries dinámicas IA y salida por cámara) | Completado |
| **Fase 7** | Validación OWASP Top 10, Cobertura Testing Bun & Demo Técnica | Pendiente | Suite global: 49 pass / 0 fail, 198 expect() | En preparación para Demo |

---

## Registro de Esfuerzo Iterativo Semanal

> Las horas reales deben ser completadas por el autor. No se registran estimaciones para no falsear la trazabilidad académica.

| Semana | Fecha | Actividades realizadas | Evidencia | Resultado |
|---|---|---|---|---|
| **Semana 1** | 2026-10-29 | Configuración del monorepo, Bun/Hono, Clean Architecture, i18n; Argon2id, JWT, Azure SAS; Optimistic Locking; contrato de QR y EventBus | `2f8c7ab`, `e854291`, `f4df159`, `809b8ab`, `64d678c` | Fases 1–3 completas; Fases 4–5 con contratos y servicios base, pendientes de rutas y pruebas |
| **Semana 2** | 2026-10-30 | Agente raíz de IA, adaptador Vertex AI con mock, stub YOLO y ruta `/api/v1/assistant` | `7069f6e`, `f1a6401` | Fase 6 con degradación controlada; pendiente inferencia real y pruebas dedicadas |
| **Semana 3** | 2026-11-05 | Consolidación de estado técnico, resolución de dependencias (`bun install`), normalización de rutas en `index.ts`, documentación de ADR-008 a ADR-011 y actualización de trazabilidad | Registrado y sincronizado | Suite 13 pass / 0 fail; build y servidor en puerto 4000 verificados |
| **Semana 4 (Frontend)** | 2026-11-26 | **Agente 2 (Frontend UI/UX):** Implementación de `apps/frontend` para la Demo Técnica en vivo (React 18 + Vite + Tailwind + Zustand). Vistas de Asistente (catálogo, DNI, QR real con `qrcode.react` y rotación 300s, canje de voucher `ISSUED -> REDEEMED`, reventa atómica con revocación `TRANSFERRED`), Staff de Puerta (`POST /api/v1/tickets/check-in` con detección `409 DOUBLE_ENTRY_VIOLATION`) y Organizador (WebSocket + fallback HTTP telemetry, alertas de saturación 80%/90% y widget Asistente IA `/api/v1/assistant`). Motor i18n nativo ES/EN, login tradicional + SSO + selector demo. | Archivos en `apps/frontend/`, `ADR-014` | `tsc --noEmit` 0 errores, 15 pass / 60 expect() en `bun test`, build Vite limpio |
| **Semana 4 (Backend)** | 2026-11-26 | **Agente 1 (Backend Core):** Implementación completa de Fases 4, 5 y 6: QRs dinámicos criptográficos con DNI, reventa atómica, vouchers internos, check-in atómico con EventBus, servidor WebSocket nativo en Bun, autenticación SSO, credenciales demo, endpoints GET y check-out por visión artificial. | `7780f05`, `5b1b608`, `5ac520f`, `68247c1`, ADR-012, ADR-013 | Suite backend: 34 pass / 0 fail, 138 expect(). Suite monorepo completa: 49 pass / 0 fail. |

**Horas dedicadas por semana:** por registrar.

---

## Evidencias de Ejecución

- **Esquema Relacional PostgreSQL:** `apps/backend/src/infrastructure/database/schema.sql` con claves primarias UUID, restricciones `CHECK` para aforo/inventario y columnas `version` para OCC.
- **Caso de Uso Compra:** `purchaseTicketUseCase.ts` implementa control de concurrencia optimista con reintentos y jitter.
- **Prevención de Sobreventa:** 10 peticiones simultáneas sobre 5 entradas producen exactamente 5 compras exitosas y 5 rechazos deterministas.
- **Verificación local (2026-11-26):**
  - `bun test` (Monorepo): **49 pass, 0 fail, 198 expect()** (34 backend + 15 frontend).
  - `bun run build` (`apps/frontend`): compila satisfactoriamente con Vite generando assets estáticos en `apps/frontend/dist/`.
  - Interfaz 100% responsive, multilenguaje nativo ES/EN sin APIs externas, QR real renderizado con `qrcode.react` (300s) y selector rápido de roles (Attendee, Staff, Organizer) para evaluación en vivo de 5 minutos.
- **Documentación:** ADR-001 a ADR-014 registrados en `Bitacora.md`.
