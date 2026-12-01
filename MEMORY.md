# Memoria del proyecto

## Estado actual
- MVP dashboard cuota inicial conectado a **MySQL real** (`sistema_propiedad`, Workbench) vía `mysql2` — sin API REST ni fallback a mock.
- **Ruta A completada (A1-A5): la app está en internet** con URL estable `https://desktop-vt0tpeg.tail3c231e.ts.net` y **arranque manual** (tarea Windows retirada en A4; guía en `README.md`). Verificado: tests, build, lint, E2E 15/15 y pruebas del usuario en celular ✅.
- Datos al día hasta oct-2026 (10 nov 2026): 5 cuotas pagadas + 4 pagos con la convención existente (fecha_pago = vencimiento, idperson = quien_debe_pagar, valor = valor_cuota); backup previo en `backups/` (gitignored).
- Tests Vitest: **92/92** — cálculos (incl. `getNextPayment`), `lib/installments.ts` (incl. `deudorId`), formato, integridad de fixtures, auth, rate limiting + `data/db.test.ts` (link de consignación y `deudorId`).
- **Spec 002 cerrada (T01–T05, 25-26 nov 2026):** link de consignación en la página del apartamento. `Apartment.linkConsignacion/numeroInmueble` ← BD (`apartamento.link_consignacion`, `numeroInmueble` verificado con `scripts/db-diagnostic.mjs`); `components/apartment/payment-link.tsx` (sin link → `return null`, href dinámico `?apto=&inmueble=` sin hardcodear); `<PaymentLink>` renderizado entre resumen y tabla en `app/apartment/[codigo]/page.tsx`. E2E HTTP + CDP móvil 360×667 verde (101/202, href = BD). ~~Overflow-x de `InstallmentsTable` en móvil~~ **resuelto (30 nov 2026):** 0 px de desborde en el documento (fechas siempre visibles + scroll interno de la tabla).
- **Feature dashboard "próximo pago" (26 nov 2026, verificada 78/78):** `Installment.deudorId` ← `cuotas.quien_debe_pagar` (**siempre**, también en pendientes; `userId` sigue = quien pagó); `getNextPayment()` en `lib/calculations.ts` (pendiente con `fechaLimite` más próxima; **no lee el reloj**); en `apartment-card.tsx` los campos **Próximo pago / Usuario a pagar / Fecha límite de pago** con fallback "—" (fecha con `formatDate`, ej. "20 de dic de 2026"); nombre del deudor resuelto en `app/page.tsx` con `nombresById`.
- **30 nov 2026 — tabla de cuotas y links:** fechas "programada" y "de pago" visibles SIEMPRE (scroll interno, documento sin overflow); próxima cuota resaltada (`bg-muted/60` + badge "Próxima", `proximaCuotaId` en `app/apartment/[codigo]/page.tsx` desde `getNextPayment()`, `NextPayment.id`); columna "Responsable" (`PaymentRow.deudorId` de `lib/installments.ts`: deudor en pendientes, quien pagó en pagadas + "resp." si difiere; sin `console.log`); `project-links.tsx` (fuente única `PROJECT_LINKS`, 2 botones outline bajo el título, `target="_blank"`, Server Component; este shadcn es Base UI → sin `asChild`: usar `buttonVariants` sobre el `<a>`).
- **Reforma escriturable aumenta el precio (1 dic 2026):** extras con `aumentaPrecio` (concepto "reforma escriturable", solo Torre 1) suman a `valorTotal` y `cuotaInicial` (helper `esAumentoDePrecio` en `data/db.ts`; `ApartmentSummary` expone ambos efectivos; "separación" solo cuenta como pagado). Torre 1: objetivo $111.349.999, pendiente $22.666.440.
- Login de los 4 usuarios: PIN de 4 dígitos con hash **scrypt** en `persona.pin_hash` (`scripts/set-pins.mts`, `--reset` regenera; PINs solo se imprimen una vez). Regla 4 de AGENTS.md admite E2E HTTP como alternativa al MCP de DevTools.
- Códigos cortos: badge/filtros muestran **"Apto 101"/"Apto 202"** (`codigo` derivado en `data/db.ts`; `id`/`apartmentId` siguen siendo la referencia larga). `LEARNINGS.md` con plantilla en español.
- Modo oscuro: 3 estados con `next-themes`, default **oscuro**. `formatCOP` corrige el NBSP de Intl → "$75.000.000". Rediseño (11 nov): Geist única `--font-sans`, `lang="es"`, sin sombras, `motion-reduce`.
- **Spec 001 — página por apartamento (plan y tasks en `specs/001-apartment/`, 40 tareas; Fases 1–3 / T01–T28 hechas):** dirección = código exacto (101/202, resto → no encontrado); extras al principio de la tabla; filtro único Todas/Pagadas/Pendientes; sin sesión → login, BD caída → RF-11. **Página `/apartment/[codigo]`:** `page.tsx` + `not-found.tsx`; `components/apartment/`: `data-error.tsx` (RF-11), `apartment-summary.tsx`, `installments-table.tsx` (filtro con `aria-pressed`, extras primero), `apartment-users.tsx`. `force-dynamic` **no** (Cache Components). Dashboard: `installments-section.tsx` borrado; `apartment-card.tsx` es Link a `/apartment/{101,202}`. Login (T24–T26): `next` validado (regex + BD; `redirect()` fuera de catch); POST /login con sesión → 405.
- **Constitución** (`docs/constitution.md`): 6 principios innegociables con su verificación; `docs/` trackeado (`fd5fdea`). Decidido NO tocar (19 nov): `recharts` es código muerto (`components/ui/chart.tsx`), `shadcn` CLI en `dependencies` en vez de dev.

## Ruta A — resumen de etapas (18-23 nov 2026)
- **A1** túnel Cloudflare efímero → **retirado** (binario en `%LOCALAPPDATA%\cloudflared/` como respaldo); **A2** `lib/rate-limit.ts`: 5 fallos/usuario = bloqueo 5 min; **A3** URL estable con **Tailscale Funnel** (dominio propio ~$10-12/año = mejora futura) + `allowedDevOrigins` en `next.config.ts` (solo dev); **A4** arranque automático **retirado** (tarea desinstalada, `scripts/start-public.ps1` borrado; guía manual en `README.md`); **A5** cierre documental (MEMORY, README, LEARNINGS). E2E 15/15 + celular ✅.

## Operación rápida (detalle en README)
- Arranque **manual**: 1) `tailscale status` (si atorado → `tailscale-ipn.exe`), 2) `tailscale funnel 3000` (ver `tailscale funnel status --json`; en texto dice "No serve config" aunque exista → usar `--json`), 3) `pnpm start`. URL **nunca cambia**: https://desktop-vt0tpeg.tail3c231e.ts.net. Local: `http://localhost:3000`.
- No levanta → `%TEMP%\elemental-start.log` (pasos) y `%TEMP%\elemental-pnpm.log` (errores). URL pública caída con local OK → Tailscale atorado (ver "Errores a evitar").
- **MySQL:** service a veces `Stopped` (puerto 3306 libre); **levante manualmente:** `mysqld` corriendo (PID) + `listen3306=1`. Workaround: `$env:TEMP\opencode\start-mysql.ps1` como admin.

## Decisiones importantes (y por qué)
- **Datos:** `data/db.ts` (pool mysql2 + consultas) es la única fuente en runtime; `data/mock-data.ts` solo fixture de tests. Componentes intactos (mismos tipos `lib/types.ts`).
- **`pagos_adicionales` SÍ cuentan** en el avance (tope: avance ≤100%, pendiente ≥0). Extras también en `UserSummary.totalPagado`.
- **`estado='vencida'` → se muestra `pendiente`** (0 filas hoy; anotado en `data/db.ts`).
- **Next 16 Cache Components:** datos frescos por request → `DashboardContent` async detrás de `<Suspense>`; NO `'use cache'`, NO prerender con BD en build (`node_modules/next/dist/docs/`).
- **`dateStrings: true`** → fechas "YYYY-MM-DD" directas para `lib/format.ts`. `mysql2` y `next-themes` = únicas excepciones a "sin dependencias".
- **Login:** Server Actions (sigue "sin API REST") + cookie HMAC-SHA256 httpOnly/SameSite=lax/30 días; `SESSION_SECRET` solo en `.env.local`; hashes scrypt en BD, errores genéricos.
- **Internet = Ruta A (túnel desde el PC):** gratis, sin migrar MySQL; el PC debe estar encendido. **Tailscale Funnel** por URL estable gratis. Cero config en el repo salvo `allowedDevOrigins` (solo dev).
- **Archivos de agentes:** subir solo los propios (`opencode.json`, `.opencode/`, `skills-lock.json`, `.agents/skills/local-dates`). Nunca commitear correos/tokens/PINs (`.env.local` fuera de git).

## Errores a evitar
- **`console.log` DBG en `params` de Next 16 rompe con `sync-dynamic-api`; `params` es `Promise` y hay que `await`** (prohibido dejar console.log de depuración en el código).
- PowerShell `node -e` rompe las comillas del SQL → `scripts/*.mjs` con `node scripts/x.mjs`; en `cuotas` la columna es **`valor_cuota`** (no `valor`); `pool.query<T>` exige `T extends QueryResult` (si no, TS2344 en build).
- Hidratación: `<html>` necesita `suppressHydrationWarning`; en el toggle, esperar a `montado` (`useSyncExternalStore`).
- asumir formato de Intl sin probar (es-CO: NBSP en "$" y "15 de ene de 2026").
- Matar el puerto 3000 antes de `pnpm build`; **nunca `pnpm build` con `next start` sirviendo**; después **re-levar el servidor**: `pnpm start` en background **sin timeout** y verificar 200 local + público, o el sitio queda caído (incidente 26 nov 2026). Bloque `nextjs-agent-rules`: no quitarlo del diff.
- **Cache Components + auth:** `cookies()` fuera de `<Suspense>` = error de build; `Date.now()` en sesión → `await connection()`; `InvariantError` de cookies en PPR → try/catch como "sin sesión".
- **Server Actions por fetch propio: solo `multipart/form-data`** (con urlencoded no se ejecuta).
- Reinicios del harness pueden corromper archivos recién escritos (UTF-16/nulos): verificar integridad.
- **`<select>` nativo en oscuro:** `<option>` necesita `bg-popover text-popover-foreground`.
- MCP `chorme-devtools` (typo en `opencode.json`) puede no estar conectado → `/mcp` o reiniciar; mientras, regla 4 (E2E HTTP). `⚠ Missing origin header` en logs = scripts E2E sin cabecera `Origin`; aviso benigno.
- **`EADDRINUSE :::3000`:** `Get-NetTCPConnection -LocalPort 3000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`. Proceso en background con `timeout` muere al agotarlo: servicios largos **sin timeout**.
- **Tailscale en `NoState`:** abrir `tailscale-ipn.exe` → `Running`; script `start-public.ps1` ya no existe (A4), diagnóstico con `tailscale status --json` + `C:\ProgramData\Tailscale\Logs\` (UAC).
- **Funnel público: verificar SIEMPRE desde fuera o forzando la IP anycast** (`curl --resolve host:443:IP`); desde el PC, `https://desktop-vt0tpeg.tail3c231e.ts.net` resuelve por MagicDNS (tailnet) y un "200 local" NO prueba que el Funnel público funcione.
- `tailscale serve status` / `tailscale funnel status` en texto dicen **"No serve config" aunque la config exista** (artefacto del CLI); mirar siempre `tailscale serve status --json`.
