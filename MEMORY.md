# Memoria del proyecto

## Estado actual
- MVP dashboard cuota inicial conectado a **MySQL real** (`sistema_propiedad`, Workbench) vía `mysql2` — sin API REST ni fallback a mock.
- **Ruta A completada (A1-A5): la app está en internet** con URL estable `https://desktop-vt0tpeg.tail3c231e.ts.net` y **arranque manual** (tarea Windows retirada en A4; guía en `README.md`). Verificado: tests, build, lint, E2E 15/15 y pruebas del usuario en celular ✅.
- Datos al día hasta oct-2026 (10 nov 2026): 5 cuotas pagadas + 4 pagos con la convención existente (fecha_pago = vencimiento, idperson = quien_debe_pagar, valor = valor_cuota); backup previo en `backups/` (gitignored).
- Tests Vitest: **78/78** — cálculos (incl. `getNextPayment`), `lib/installments.ts`, formato, integridad de fixtures, auth, rate limiting + `data/db.test.ts` (link de consignación y `deudorId`).
- **Spec 002 cerrada (T01–T05, 25-26 nov 2026):** link de consignación en la página del apartamento. `Apartment.linkConsignacion/numeroInmueble` ← BD (`apartamento.link_consignacion`, `numeroInmueble` verificado con `scripts/db-diagnostic.mjs`); `components/apartment/payment-link.tsx` (sin link → `return null`, href dinámico `?apto=&inmueble=` sin hardcodear); `<PaymentLink>` renderizado entre resumen y tabla en `app/apartment/[codigo]/page.tsx`. E2E HTTP + CDP móvil 360×667 verde (101/202, href = BD). **Pendiente conocido:** overflow-x de `InstallmentsTable` en móvil (~200px; causa probable `whitespace-nowrap` + `hidden sm:table-cell`).
- **Feature dashboard "próximo pago" (26 nov 2026, verificada 78/78):** `Installment.deudorId` ← `cuotas.quien_debe_pagar` (**siempre**, también en pendientes; `userId` sigue = quien pagó); `getNextPayment()` en `lib/calculations.ts` (pendiente con `fechaLimite` más próxima; **no lee el reloj**); en `apartment-card.tsx` los campos **Próximo pago / Usuario a pagar / Fecha límite de pago** con fallback "—" (fecha con `formatDate`, ej. "20 de dic de 2026"); nombre del deudor resuelto en `app/page.tsx` con `nombresById`.
- Login de los 4 usuarios: PIN de 4 dígitos con hash **scrypt** en `persona.pin_hash` (`scripts/set-pins.mts`, `--reset` regenera; PINs solo se imprimen una vez). Regla 4 de AGENTS.md admite E2E HTTP como alternativa al MCP de DevTools.
- Códigos cortos: badge/filtros muestran **"Apto 101"/"Apto 202"** (`codigo` derivado en `data/db.ts`; `id`/`apartmentId` siguen siendo la referencia larga). `LEARNINGS.md` con plantilla en español.
- Modo oscuro: 3 estados con `next-themes`, default **oscuro**. `formatCOP` corrige el NBSP de Intl → "$75.000.000". Rediseño (11 nov): Geist única `--font-sans`, `lang="es"`, sin sombras, `motion-reduce`.
- **Metodología** (en `AGENTS.md`): escala 1-10 con tope 10; divisiones en etapas obligatorias desde 6; 10 = ALERTA; ejecución etapa a etapa (verificar → aprobación → commit).
- **Spec 001 — página por apartamento** (aprobada + QA: 41 hallazgos → 30 decisiones; 12 RF/28 CA, 9 HU, 9 RNF, 14 límites, 0 dudas). Reglas: dirección = código exacto (101/202, resto → no encontrado); extras al principio de la tabla; filtro único Todas/Pagadas/Pendientes; sin sesión → login, BD caída → RF-11. Plan y tasks en `specs/001-apartment/` (40 tareas, Fases 1–3 completas, T01–T28 hechas).
- **Página `/apartment/[codigo]`:** `page.tsx` + `not-found.tsx`; `components/apartment/`: `data-error.tsx` (RF-11), `apartment-summary.tsx`, `installments-table.tsx` (filtro con `aria-pressed`, extras primero), `apartment-users.tsx`. `force-dynamic` **no** (Cache Components). Dashboard: `installments-section.tsx` borrado; `apartment-card.tsx` es Link a `/apartment/{101,202}`. Login (T24–T26): `next` validado (regex + BD; `redirect()` fuera de catch); POST /login con sesión → 405.
- **Verificación E2E HTTP (prod) histórica:** verify-apartment/verify-t36/verify-t2930/verify-t37/rf11-check ✅. Detalle de las 6 etapas de la Ruta A en la sección siguiente.
- **Constitución** (`docs/constitution.md`): 6 principios innegociables con su verificación; `docs/` trackeado (`fd5fdea`). Decidido NO tocar (19 nov): `recharts` es código muerto (`components/ui/chart.tsx`), `shadcn` CLI en `dependencies` en vez de dev.

## Ruta A — resumen de etapas (18-23 nov 2026)
- **A1 – app en internet:** tunnel Cloudflare efímero → **retirado**; binario en `%LOCALAPPDATA%\cloudflared/` como respaldo. E2E 15/15 + celular ✅.
- **A2 – login endurecido:** `lib/rate-limit.ts` (puro) → 5 fallos por usuario = bloqueo 5 min; clave = userId. 7/7 ✅.
- **A3 – URL estable:** **Tailscale Funnel** (gratis, `*.ts.net`) sobre dominio propio (~$10-12/año, mejora futura). `allowedDevOrigins` en `next.config.ts` (solo dev). E2E 15/15 ✅.
- **A4 – arranque automático RETIRADO (23 nov):** tarea `ElementalApp-Publica` desinstalada y `scripts/start-public.ps1` borrado (no funcionaba). Arranque manual en `README.md`.
- **A5 – cierre documental:** MEMORY consolidado, guía en `README.md`, LEARNINGS al día.

## Operación rápida (detalle en README)
- Arranque **manual**: 1) `tailscale status` (si atorado → `tailscale-ipn.exe`), 2) `tailscale funnel 3000` (ver `tailscale funnel status`), 3) `pnpm start`. URL **nunca cambia**: https://desktop-vt0tpeg.tail3c231e.ts.net. Local: `http://localhost:3000`.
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
- PowerShell `node -e` rompe las comillas del SQL → `scripts/*.mjs` con `node scripts/x.mjs`.
- En `cuotas` la columna es **`valor_cuota`** (no `valor`). `pool.query<T>` exige `T extends QueryResult` (si no, TS2344 en build).
- Hidratación: `<html>` necesita `suppressHydrationWarning`; en el toggle, esperar a `montado` (`useSyncExternalStore`).
- asumir formato de Intl sin probar (es-CO: NBSP en "$" y "15 de ene de 2026").
- Matar el puerto 3000 antes de `pnpm build`; **nunca `pnpm build` con `next start` sirviendo**. Bloque `nextjs-agent-rules`: no quitarlo del diff.
- **Cache Components + auth:** `cookies()` fuera de `<Suspense>` = error de build; `Date.now()` en sesión → `await connection()`; `InvariantError` de cookies en PPR → try/catch como "sin sesión".
- **Server Actions por fetch propio: solo `multipart/form-data`** (con urlencoded no se ejecuta).
- Reinicios del harness pueden corromper archivos recién escritos (UTF-16/nulos): verificar integridad.
- **`<select>` nativo en oscuro:** `<option>` necesita `bg-popover text-popover-foreground`.
- MCP `chorme-devtools` (typo en `opencode.json`) puede no estar conectado → `/mcp` o reiniciar; mientras, regla 4 (E2E HTTP).
- **`EADDRINUSE :::3000`:** `Get-NetTCPConnection -LocalPort 3000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`. Proceso en background con `timeout` muere al agotarlo: servicios largos **sin timeout**.
- `⚠ Missing origin header ...` en logs = scripts E2E sin cabecera `Origin`; aviso benigno.
- **Tailscale en `NoState`:** abrir `tailscale-ipn.exe` → `Running`; script `start-public.ps1` ya no existe (A4), diagnóstico con `tailscale status --json` + `C:\ProgramData\Tailscale\Logs\` (UAC).
