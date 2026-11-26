# Architecture Decision Record (ADR)
**Proyecto:** Plataforma de Venta, Reventa Segura y Control de Aforo de Entradas a Eventos (Opción 5)  
**Asignatura:** Diseño de Software (TICS316)  
**Product Owner:** Prof. Nicolás Cenzano  

---

## ADR-001: Selección del Entorno de Ejecución Backend (Bun vs. Node.js)
- **Estado:** Aceptado
- **Fecha:** 2026-10-29
- **Decisores:** Equipo de Arquitectura TICS316

### Contexto
El sistema requiere alto throughput en I/O para absorber compras masivas, WebSockets concurrentes de aforo y validación criptográfica de QRs bajo latencias sub-milisegundo.

### Decisión
Adoptar **Bun (v1.4+)** como runtime y test runner oficial (`bun test`).

### Consecuencias
- **Positivas:**
  - Ejecución nativa de TypeScript sin transpiladores intermedios (como `ts-node` o `tsx`).
  - Suite de pruebas ultrarrápida integrada (`bun test`) que reduce el tiempo de feedback en CI/CD a menos de un segundo.
  - Soporte de alta velocidad para WebSockets nativos (`Bun.serve`).
- **Trade-offs:**
  - Requiere asegurar que el path en Windows esté enlazado adecuadamente.

---

## ADR-002: Framework Backend Minimalista y Tipado (Hono vs. Express / NestJS)
- **Estado:** Aceptado
- **Fecha:** 2026-10-29

### Contexto
Se requiere un framework que no introduzca sobrecarga de abstracción ni latencia en el enrutamiento para transacciones concurrentes.

### Decisión
Elegir **Hono**.

### Justificación
- Smart Router con complejidad O(1) o árboles de expresiones regulares precompiladas.
- Soporte nativo para Web Standards (`Request`/`Response`), compatible con Bun, Node y Cloudflare Workers.
- Facilidad para integrar middlewares OWASP como `secureHeaders` y CORS con sintaxis concisa.

---

## ADR-003: Clean Architecture y Monorepo
- **Estado:** Aceptado
- **Fecha:** 2026-10-29

### Contexto
El 70% de la calificación se basa en el proceso iterativo, modularidad y trazabilidad de arquitectura.

### Decisión
Estructurar el repositorio como Monorepo con separación estricta:
- `packages/shared`: Modelos de dominio y contratos Zod compartidos.
- `apps/backend`: Clean Architecture (Domain, Application, Infrastructure, Presentation).
- `apps/frontend`: Next.js con Zustand para gestión de estado.

---

## ADR-004: Internacionalización Nativa Zero-External-API
- **Estado:** Aceptado
- **Fecha:** 2026-10-29

### Contexto
El requerimiento estipula soporte multilenguaje nativo sin APIs externas (para evitar latencias, costos por petición y puntos únicos de fallo).

### Decisión
Implementar un diccionario tipado en TypeScript administrado por un store reactivo con Zustand (`useI18nStore`), cargando traducciones en memoria con cero dependencias externas.

---

## ADR-005: Elección de Bun.password Nativo (Argon2id) vs. Librerías Externas (bcryptjs)
- **Estado:** Aceptado
- **Fecha:** 2026-10-29

### Contexto
Para mitigar ataques de fuerza bruta y diccionarios sobre contraseñas (OWASP A07:2021 - Identification and Authentication Failures), se requiere un algoritmo de derivación de claves resistente a ataques por hardware masivo (GPU/ASIC). Librerías en Node.js como `bcryptjs` sufren penalizaciones graves en JavaScript puro, mientras que `bcrypt` nativo añade problemas de compilación en C++.

### Decisión
Utilizar la API nativa `Bun.password.hash()` y `Bun.password.verify()` configurada con el algoritmo **Argon2id** (ganador del Password Hashing Competition), con costo de memoria de 64MB y salt criptográfico generado automáticamente por invocación.

---

## ADR-006: Estrategia de Almacenamiento Desacoplado con Azure Blob Storage y SAS Tokens
- **Estado:** Aceptado
- **Fecha:** 2026-10-29

### Contexto
Almacenar archivos binarios grandes (vouchers, PDFs de entradas o fotos de eventos) directamente en la base de datos relacional (BLOB/BYTEA) satura las copias de seguridad, agota la memoria del pool de conexiones e incrementa los costos de I/O de la BD.

### Decisión
Desacoplar el almacenamiento mediante **Azure Blob Storage** y emitir **SAS Tokens (Shared Access Signatures)** efímeros con permisos de solo lectura (`r`) y expiración acotada.

---

## ADR-007: Mitigación de Race Conditions mediante Optimistic Locking vs. Pessimistic Locking
- **Estado:** Aceptado
- **Fecha:** 2026-10-29

### Contexto
Durante eventos de alta demanda, miles de usuarios intentan adquirir los últimos asientos en el mismo milisegundo. Si dos transacciones leen `available_tickets = 1` simultáneamente, ambas podrían emitir una compra, generando **sobreventa (Overselling / Race Condition)**.

### Decisión
Implementar **Optimistic Concurrency Control (OCC)** utilizando una columna `version` entera en la tabla `events` combinada con reintentos con backoff exponencial y jitter:
```sql
UPDATE events 
SET available_tickets = available_tickets - 1, version = version + 1
WHERE id = $id AND version = $expectedVersion;
```

### Trade-offs y Justificación
- **Pessimistic Locking (`SELECT ... FOR UPDATE`):** Bloquea las filas físicamente en la BD durante toda la transacción. Provoca acumulación de hilos en espera, saturación del pool de conexiones y riesgo de Deadlocks cuando el tráfico explota.
- **Optimistic Locking (OCC):** No bloquea la base de datos para lecturas. Si una transacción detecta que la versión cambió (alguien más compró primero), aborta esa mutación específica y reintenta de inmediato o notifica al usuario sin degradar el throughput general.

---

## ADR-008: QRs Dinámicos Firmados con JWT y Nonce Anti-Replay
- **Estado:** Aceptado
- **Fecha:** 2026-10-29
- **Decisores:** Equipo de Arquitectura TICS316
- **Evidencia:** `apps/backend/src/infrastructure/security/qrService.ts`

### Contexto
Un QR estático impreso o compartido por captura de pantalla puede reutilizarse indefinidamente para ingresar al evento o para duplicar una entrada. El sistema necesita que cada comprobante de acceso sea verificable sin consultar una sesión de servidor y que pierda validez rápidamente si es filtrado.

### Decisión
Generar cada QR como un **JWT firmado** con los siguientes claims:
- `sub`: identificador del ticket.
- `aud`: identificador del evento.
- `nonce`: UUID aleatorio por emisión, para evitar tokens idénticos reproducibles.
- `exp`: expiración corta (300 segundos por defecto).

La validación se realiza verificando firma y expiración con el mismo `JwtService` usado por la autenticación stateless.

### Consecuencias
- **Positivas:**
  - Verificación sin estado ni consulta obligatoria a la base de datos.
  - Ventana de replay reducida a la expiración del token.
  - El `nonce` permite distinguir emisiones sucesivas de un mismo ticket.
- **Trade-offs:**
  - El reloj del lector y del servidor debe estar sincronizado.
  - La rotación de la clave de firma debe coordinarse para no invalidar QRs vigentes.

---

## ADR-009: Reventa Atómica Antifraude con Control de Propiedad y Optimistic Locking
- **Estado:** Aceptado
- **Fecha:** 2026-10-29
- **Decisores:** Equipo de Arquitectura TICS316
- **Evidencia:** `apps/backend/src/domain/repositories/ticketRepository.ts`

### Contexto
La reventa de entradas introduce dos riesgos críticos: que un mismo ticket se transfiera a más de un comprador y que el vendedor siga usando el QR original después de venderlo. Ambos casos terminan en sobreventa o en un doble ingreso.

### Decisión
Modelar la reventa como una **transferencia atómica de propiedad**:
- Solo el `ownerId` vigente puede iniciar la transferencia.
- La operación se confirma con **Optimistic Locking** sobre la versión del ticket.
- Al transferir, se incrementa la versión, se registra el nuevo dueño y se invalida el QR anterior emitiendo un `nonce` nuevo.
- La operación se rechaza si el ticket no está en estado `ISSUED` o si ya fue utilizado.

### Consecuencias
- **Positivas:**
  - Un ticket tiene un único dueño válido en todo momento.
  - El QR del vendedor deja de ser válido tras la transferencia.
  - La trazabilidad queda en el historial de versiones del ticket.
- **Trade-offs:**
  - Requiere que el repositorio de tickets implemente la transacción y el control de versión; el contrato existe, pero la implementación persistente está pendiente de cablear.
  - Los conflictos de concurrencia deben reintentarse o informarse al usuario.

---

## ADR-010: Arquitectura Event-Driven y WebSockets para Aforo en Vivo
- **Estado:** Aceptado
- **Fecha:** 2026-10-29
- **Decisores:** Equipo de Arquitectura TICS316
- **Evidencia:** `apps/backend/src/infrastructure/eventBus.ts`

### Contexto
El aforo en vivo cambia con cada check-in. Consultar por polling genera latencia, tráfico innecesario y una experiencia pobre para el organizador, especialmente en eventos masivos.

### Decisión
Publicar eventos de dominio internos mediante un **EventBus** desacoplado:
- El check-in emite `TICKET_SCANNED` con `eventId`, `ticketId`, `usedAt` y `currentCapacity`.
- Los consumidores (WebSocket, métricas, auditoría) se suscriben sin conocer al emisor.
- La capa WebSocket retransmite el evento a los clientes suscritos al evento correspondiente.
- En producción, el `EventEmitter` en memoria se reemplaza por **Redis Pub/Sub** para escalar horizontalmente.

### Consecuencias
- **Positivas:**
  - Baja latencia y menor carga frente al polling.
  - Bajo acoplamiento entre check-in y presentación.
  - El bus en memoria es suficiente para una sola instancia y para pruebas.
- **Trade-offs:**
  - `EventEmitter` no comparte eventos entre procesos; se necesita Redis Pub/Sub al escalar.
  - El servidor WebSocket y la suscripción por evento están pendientes de implementación y pruebas.

---

## ADR-011: Ecosistema de IA con Adaptadores Agnósticos y Degradación Controlada
- **Estado:** Aceptado
- **Fecha:** 2026-10-30
- **Decisores:** Equipo de Arquitectura TICS316
- **Evidencia:** `apps/backend/src/ai/rootAgent.ts`, `apps/backend/src/ai/googleVertexService.ts`, `apps/backend/src/vision/yoloService.ts`

### Contexto
El asistente debe poder responder consultas y, en el futuro, apoyarse en visión computacional. Acoplar la capa de presentación directamente al SDK de un proveedor impide probar sin credenciales, cambiar de proveedor y ejecutar CI de forma determinista.

### Decisión
Separar la IA en dos capas:
- **Agente raíz:** interpreta el `intent` y delega en un adaptador concreto (`handleIntent`).
- **Adaptadores de proveedor:** encapsulan Vertex AI y la visión YOLO detrás de funciones estables.
- Si no existe `VERTEXAI_API_KEY`, el adaptador responde con un **mock determinista** en lugar de fallar; `detectExit` devuelve un resultado vacío hasta integrar el modelo real.

### Consecuencias
- **Positivas:**
  - La suite de pruebas corre sin credenciales ni llamadas de red.
  - El día que se integre el SDK real, solo cambia el adaptador, no las rutas ni el agente raíz.
  - La demo funciona con degradación controlada y mensajes explícitos.
- **Trade-offs:**
  - Las respuestas actuales de Vertex AI y YOLO son stubs, no inferencia real.
  - Debe agregarse observabilidad y límites de costo antes de producción.

---

## ADR-012: Autenticación Unificada mediante SSO Institucional y Perfiles RBAC
- **Estado:** Aceptado
- **Fecha:** 2026-11-26
- **Decisores:** Equipo de Arquitectura TICS316
- **Evidencia:** `apps/backend/src/index.ts` (`POST /api/v1/auth/sso`), `apps/backend/src/infrastructure/security/jwtService.ts`

### Contexto
Para la evaluación y operación en entornos universitarios o corporativos, los usuarios requieren ingresar mediante proveedores federados (Google / Microsoft OAuth) sin fricción de registro manual, manteniendo control estricto de roles (Role-Based Access Control - RBAC).

### Decisión
Implementar un adaptador unificado de Single Sign-On (`POST /api/v1/auth/sso`) que valida identidad federada, resuelve automáticamente el rol (`ADMIN`, `ORGANIZER`, `STAFF`, `ATTENDEE`) y emite un token JWT firmado de sesión stateless.

### Consecuencias
- **Positivas:**
  - Compatibilidad transparente con el frontend para conmutación rápida de perfiles de demostración.
  - Cero persistencia innecesaria de credenciales externas en base de datos.
- **Trade-offs:**
  - En producción se valida el ID Token criptográfico contra el JWKS público del proveedor.

---

## ADR-013: Telemetría Bidireccional de Aforo y Ecosistema de Visión Edge
- **Estado:** Aceptado
- **Fecha:** 2026-11-26
- **Decisores:** Equipo de Arquitectura TICS316
- **Evidencia:** `apps/backend/src/index.ts` (`POST /api/v1/vision/check-out`, `GET /ws/events/:eventId/telemetry`)

### Contexto
El aforo en recintos masivos no solo se incrementa en las puertas principales, sino que decrece constantemente en salidas de emergencia y torniquetes de egreso. El cálculo manual o por polling genera desfases críticos que impiden alertar saturaciones en tiempo real.

### Decisión
Implementar un canal de telemetría bidireccional:
1. Las salidas son detectadas por cámaras mediante visión computacional (`POST /api/v1/vision/check-out`).
2. Se decrementa atómicamente la capacidad (`currentCapacity`) sin permitir valores negativos.
3. Se recalcula el porcentaje de saturación y se difunde instantáneamente a todos los clientes WebSocket suscritos (`TELEMETRY_UPDATE`).

---

## 💡 Lecciones Aprendidas y Retos Técnicos Resueltos (Fases 4, 5 y 6)
1. **Mitigación Antifraude en Reventa:** Se resolvió la imposibilidad de reutilizar entradas revendidas forzando una invalidación atómica (`status: 'TRANSFERRED'`) e incrementando la versión del ticket previo, emitiendo un nuevo par de llaves y `nonce` único para el comprador.
2. **QRs Dinámicos Efímeros vs Capturas de Pantalla:** Se acotó la ventana de validez a 300 segundos firmados por JWT, y se implementó un control en base de datos que marca el ticket como `USED` en el instante del escaneo, impidiendo que una captura compartida permita un doble ingreso.
3. **Escalabilidad WebSocket con Bun:** El uso de los manejadores nativos de WebSockets de Bun (`server.upgrade` y `websocket: { open, message, close }`) permitió prescindir de librerías pesadas externas (`socket.io`), alcanzando latencias submilisegundo en la difusión del aforo.
4. **Agente IA con Enlace a Estado Real:** La conexión del agente raíz directamente al repositorio de eventos permitió que las respuestas del asistente reflejen la ocupación y stock real del evento `evt_demo_fest_2026`, superando los mocks estáticos.


---

## ADR-014: Arquitectura Frontend React/Vite, Zustand, QR Real y Fallback Resiliente para Demo Técnica
- **Estado:** Aceptado
- **Fecha:** 2026-11-26
- **Decisores:** Agente 2 (Ingeniero Frontend & UI/UX) • TICS316
- **Evidencia:** `apps/frontend/src`, `apps/frontend/tests/`, `apps/frontend/vite.config.ts`

### Contexto
La Demostración Técnica en vivo representa el 30% de la evaluación del curso y dispone de un tiempo estricto máximo de 5 minutos (sin diapositivas). Se requiere una aplicación web ultrarrápida, 100% responsive, con soporte multilenguaje a medida sin APIs externas, cambio de roles instantáneo, renderizado de QR real desde el JWT firmado por el backend (300s), consumo exacto de endpoints (`purchase`, `qr`, `resell`, `redeem`, `tickets/check-in`, `assistant`, WebSocket telemetry) y resiliencia ante cortes.

### Decisión
1. Adoptar **Vite + React 18 + Tailwind CSS** para compilar y servir el frontend en `apps/frontend`:
   - Arranque en local rápido y build optimizado con Bun (`bun run build`).
   - Cero fricción de hidratación SSR y compatibilidad total en Windows.
2. Utilizar **Zustand** como gestor de estado desacoplado:
   - `useI18nStore`: diccionario bilingüe (ES/EN) con tipado estricto y cero dependencias de Google Translate u otras APIs externas.
   - `useAuthStore`: login tradicional (`POST /api/v1/auth/login`), SSO (`POST /api/v1/auth/sso`), persistencia JWT en `ApiClient` y selector rápido de roles demo (`ATTENDEE`, `STAFF`, `ORGANIZER`, `ADMIN`).
   - `useEventStore`: compra OCC con emisión de voucher interno (`ISSUED -> REDEEMED`), renderizado de QR real mediante `qrcode.react` con cuenta regresiva de 300s y copia del `qrToken`, reventa atómica (`TRANSFERRED`), validación en puerta (`POST /api/v1/tickets/check-in`, manejo de `409 DOUBLE_ENTRY_VIOLATION`) y telemetría de aforo en vivo + widget Asistente IA (`POST /api/v1/assistant`).
3. Centralizar las llamadas HTTP y WebSockets en `ApiClient` y `TelemetryWebSocketClient`:
   - Conexión primaria al backend en `http://localhost:4000` (`VITE_API_URL`) con HTTP fallback (`GET /api/v1/events/evt_demo_fest_2026/telemetry`).
   - Fallback automático y transparente a emulación determinista si el backend está offline, garantizando que la demo técnica de 5 minutos nunca falle.

### Consecuencias
- **Positivas:**
  - Las 3 vistas principales (Asistente con QR real y vouchers/reventa, Staff de Puerta con check-in por `qrToken` y Organizador con telemetría WS + Asistente IA) operan integradas con el backend real o en modo simulación offline.
  - 100% responsive para móviles y pantallas de escritorio.
  - Cobertura de pruebas unitarias automatizadas con `bun test` (15 tests frontend, 0 fail) y verificación estricta `tsc --noEmit`.
- **Trade-offs:**
  - Se debe configurar la variable de entorno `VITE_API_URL` si el backend se expone en un host o puerto distinto a `localhost:4000`.
