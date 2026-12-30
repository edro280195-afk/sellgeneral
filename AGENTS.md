# Regi Bazar — Contexto del Proyecto

> **Repo:** este es `sellgeneral` (frontend) — la copia de trabajo de Regi Bazar que se está convirtiendo en plataforma **multi-tenant**. El backend vive en `sellgeneral-api`. Los repos ORIGINALES (`regibazar-web` y `api/EntregasApi`) están **congelados y no se tocan**.

## Decisión de distribución
- El producto se distribuye únicamente como web/PWA desde `https://app.nenisapp.com`.
- La app móvil Flutter de `nenis-app/` y los empaques nativos quedan archivados por tiempo indefinido. No generar releases ni publicarlos; conservar sus archivos sin cambios hasta que Eduardo indique lo contrario.
- El diseño de la suscripción y los bloqueos de acceso está documentado en [PRODUCTO-Y-SUSCRIPCIONES.md](PRODUCTO-Y-SUSCRIPCIONES.md).

## Qué es
Sistema de gestión de entregas para un negocio de ventas en vivo por Facebook. Los pedidos se capturan durante transmisiones en vivo ("Live Mode"), se gestionan en un tablero Kanban, y se entregan por un solo conductor con seguimiento en tiempo real. **Hoy es single-tenant** (un solo negocio, un solo conductor) — ver la sección "Single-tenant hoy".

## Arquitectura (dos repos)
```
C:\Codigos\sellgeneral\       → Frontend: Angular 21.2.1 (standalone + SSR/Express + PWA)
  ├── src/app/                → core/ · features/ (auth, admin, client, driver, live) · shared/
  ├── android/                → wrapper nativo archivado; no distribuir ni publicar
  └── ARQUITECTURA-INVENTARIO.md · MIGRACION-DIAGNOSTICO.md  (fuente de verdad detallada)

C:\Codigos\sellgeneral-api\   → Backend: .NET 8, EF Core 8, PostgreSQL (Neon), SignalR
  ├── Controllers/ (20) · Models/ (~35) · Services/ (~37) · Hubs/ (5) · Migrations/ (75)
  └── Data/AppDbContext.cs    → 34 DbSets
```

## Stack específico (real)
- **Frontend:** Angular **21.2.1** (standalone components), **SSR** (Angular SSR + Express), **PWA** (service worker). Tailwind CSS 4, Angular CDK drag-drop, `@microsoft/signalr ^10`, `@angular/google-maps`, `@mercadopago/sdk-js`. El wrapper nativo de Capacitor queda archivado y no es canal de distribución.
- **Backend:** **.NET 8**, Entity Framework Core 8, SignalR. Desplegado en **Render**.
- **Base de datos:** **PostgreSQL en Neon** (`*.neon.tech`) — **NO Render**.
- **App móvil:** archivada por tiempo indefinido; el producto vigente es web/PWA.
- **Auth:** **JWT de 7 días, SIN refresh token** (no existe lógica de refresh).

## Autenticación (real)
- JWT Bearer (HMAC-SHA256), vigencia **7 días fija**, sin refresh.
- Claims del JWT: **solo** `userId` (NameIdentifier), `Email`, `Name`. **El rol NO viaja en el JWT.**
- El control de roles hoy es **solo en el frontend** (`authGuard` de Angular); el backend casi no usa `[Authorize(Roles=…)]`. Roles: `Admin`, `Driver`, `Scaner`.
- El interceptor de Angular inyecta `Authorization: Bearer` en **todas** las peticiones cuando hay token (las vistas públicas usan endpoints que no exigen el header; no hay lógica especial por ruta en el interceptor).
- Rutas públicas por **token de recurso** (sin login): `/pedido/:token` (`Order.AccessToken`), `/repartidor/:token` (`DeliveryRoute.DriverToken`), `/tanda-view/:token` (`Tanda.AccessToken`), `/live/:id` (`LiveSession.Id`).

## IA / voz (real)
- **Gemini** (`gemini-2.5-flash`) — IA central: parsing de voz en Live/POS, armado de ruta por voz, briefing de ruta, insights de BI, y el asistente **C.A.M.I.**
- **TTS:** principal **ElevenLabs** (`eleven_multilingual_v2`); **Google Cloud TTS como fallback**.
- **Transcripción:** **OpenAI Whisper** (`whisper-1`) para el audio de los lives.
- Geocoding y optimización de rutas con Google Maps (con fallback heurístico de vecino-más-cercano); imágenes en Cloudinary; push con FCM (Android nativo) y Web Push/VAPID (web/PWA).

## Base de datos
- PostgreSQL en **Neon**.
- Todas las fechas en **UTC** — nunca guardes DateTime sin zona.
- Entidad principal: `Order` (estados `Pending → InRoute → Delivered / Cancelled`).
- **Nomenclatura de tablas MIXTA (cuidado al escribir SQL):**
  - Mayoría en **PascalCase**, tabla y columnas: `Orders`, `Clients`, `OrderPayments` (`"Orders"."AccessToken"`).
  - Módulos de **Tandas** y **Sorteos** en **snake_case**: `tandas`, `tanda_participants`, `raffle_entries`, `raffle_participants` (columnas como `access_token`).
  - **Colisiones de nombre — tratar como entidades SEPARADAS:** `TandaProduct` mapea a la tabla **`products`** (≠ `Products`, el catálogo del POS); `TandaPayment` mapea a **`payments`** (≠ `OrderPayments`). En Postgres `products` ≠ `"Products"`.

## Single-tenant hoy
**El sistema es single-tenant: ninguna entidad tiene `BusinessId` / `TenantId` / `OwnerId`.** Toda la base pertenece implícitamente a un único negocio (Regi Bazar). El negocio está **hardcodeado**:
- El nombre **"Regi Bazar"** embebido en los prompts de Gemini (`GeminiService`).
- El dominio **`regibazar.com`** fijo en CORS y en `App:FrontendUrl`.
- El **depot / centro de ruta** fijo en **Nuevo Laredo** (`Cami:RouteCenterLat=27.4861`, `Lng=-99.5069`) y el bias de geocoding a "Nuevo Laredo, Tamaulipas".
- El **conductor es único**: se identifica por `DeliveryRoute.DriverToken`, no por un usuario con sesión.
- El registro más cercano a "config del negocio" es la fila singleton `AppSettings (Id=1)`.

> Volverlo **multi-tenant** (objetivo del proyecto sellgeneral) requiere: `BusinessId` en las raíces, filtros globales de EF (`HasQueryFilter`), claim de tenant en el JWT, y parametrizar todo lo hardcodeado. Eso es trabajo de las fases siguientes del plan — no está hecho aún.

## Convenciones específicas
- Los DTOs siempre terminan en `Dto` (ej. `OrderDto`, `CreateOrderDto`).
- Los servicios Angular terminan en `Service` y son `providedIn: 'root'`.
- Los componentes "página" viven en `features/.../` (admin, client, driver, live); los reutilizables en `shared/`.
- Hubs de SignalR (5): `TrackingHub`, `DeliveryHub`, `OrderHub`, `LogisticsHub`, `PosHub`.
- Los enums en C# y TypeScript deben sincronizarse **manualmente**.
- Las propiedades calculadas en entidades EF deben marcarse con `[NotMapped]`.

## Diseño UI — Tema "Coquette / Girly"
- Colores principales: rosas suaves, lavanda, blanco hueso (el rosa del negocio es `#FF0072`).
- Tipografía ligera (Poppins o similar); glassmorphism con tarjetas translúcidas.
- Íconos de Lucide o Material Icons.
- **Nunca uses colores corporativos azul/verde acá** — ese es el tema de PMM.

## Módulos principales
- **Live Mode / Live Capture:** captura de pedidos por voz/comentarios durante transmisiones (pipeline `yt-dlp → Whisper → Gemini`).
- **Kanban:** gestión visual de órdenes con drag-drop.
- **RouteView (conductor):** vista del conductor con mapa y lista de entregas.
- **RouteManager (admin):** vista de administrador para asignar y monitorear rutas.
- **OrderView (cliente):** link público para que la clienta rastree su pedido.
- **Tandas · Sorteos (Raffles) · POS · Lealtad (RegiPuntos) · Finanzas.**
- **C.A.M.I.:** asistente IA con Gemini para asistencia contextual.

## Comandos útiles
```bash
# Backend (.NET 8) — está en el repo hermano
cd ../sellgeneral-api && dotnet run

# Frontend (Angular 21)
ng serve

```

## Publicación web de Neni’s App en producción

`https://app.nenisapp.com` se sirve desde `sellgeneral-api/wwwroot` en el servicio `sellgeneral-api` de Render. Un deploy correcto de Vercel, por sí solo, **no actualiza ese dominio**. Render tiene activación manual y no despliega automáticamente cada push.

Para publicar cambios del frontend web/PWA:

1. Desde `sellgeneral`, generar el build de producción con `npm run build`.
2. Copiar el contenido de `dist/regibazar-store/browser` a `../sellgeneral-api/wwwroot` (por ejemplo, `robocopy .\dist\regibazar-store\browser ..\sellgeneral-api\wwwroot /E`). No usar `/MIR` ni borrar el destino: `wwwroot/uploads` contiene archivos runtime y debe conservarse.
3. En `sellgeneral-api`, incluir en el commit los archivos web generados bajo `wwwroot`, hacer push a `main` y abrir el servicio `sellgeneral-api` en Render.
4. En Render elegir **Manual Deploy → Deploy latest commit**. Esperar a que el commit muestre **Deploy succeeded | Live**.
5. Confirmar el resultado en `https://app.nenisapp.com` desde una pestaña nueva o con recarga forzada, porque la PWA puede conservar recursos anteriores en caché.

Limitar estos cambios a la web/PWA y al backend estrictamente necesario. No editar el proyecto móvil separado `nenis-app`.
