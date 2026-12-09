# Tasks 003 — Alojar el sitio y la base de datos en la nube

**Fuentes:** `specs/003-nube-vercel/spec.md` y `plan.md` (etapas, §5–§7).
**Reglas de este archivo:**
- **10 tareas en 3 etapas**; cada etapa necesita **aprobación del usuario antes de iniciarla** (plan.md).
- Cada tarea es una acción verificable con su línea **"Hecho cuando:"**; se ejecuta, verifica y cierra por separado.
- **Repo siempre en verde:** `pnpm test` + `pnpm build` + `pnpm lint` al cerrar cada etapa (CA-23.1).
- `pnpm build` local con el protocolo del caso límite 9 (matar puerto 3000 → build → re-levar `pnpm start` con WMI si la Ruta A sigue viva).

---

## Etapa 1 — Preparación (sin riesgo para datos) · APROBACIÓN DEL USUARIO OBLIGATORIA

- [x] **T1 — Elegir host MySQL gratuito y crear la BD vacía** `RF-17 (CA-17.1–17.4)` · **3/10**
  - **Depende de:** —
  - **Resumen:** evaluar en vivo a los candidatos (TiDB Cloud, Aiven, db4free, Filess, Alwaysdata; revisar PlanetScale, Railway, Clever Cloud) con los criterios de CA-17.1; elegir uno (delegado por el usuario); crear BD vacía + usuario. **Límites reales = verificar al implementar.**
  - **Archivos:** `specs/003-nube-vercel/plan.md` (§7 Registro: host + límites); `MEMORY.md` al cierre de etapa. **Ningún archivo de código.**
  - **Verificación:** conexión a la BD vacía OK (p. ej. `node scripts/db-diagnostic.mjs` con `.env.local` **temporal** → **revertir inmediato**, CA-21.4); límites anotados en §7; `git status` limpio.
  - **Hecho cuando:** existe un host elegido con sus límites verificados anotados, la BD vacía responde por red y `.env.local` está revertido.
  - **Cerrada el 08-dic-2026:** BD `sistema_propiedad` (utf8mb4) creada y vacía; conexión a la nube verificada (TLS obligatorio; `db-diagnostic.mjs` no lo soporta → script temporal fuera del repo); `.env.local` restaurado byte a byte. ~~Pendiente firewall para T6~~ → **firewall `Allow_all_public_connections` (0.0.0.0/0) confirmado abierto por el usuario en T2 (08-dic-2026)** — ver `plan.md` §7.

- [x] **T2 — Proyecto en Vercel con env vars y primer deploy** `RF-20 (CA-20.1, 20.2, 20.5), RF-19 (CA-19.2)` · **3/10**
  - **Depende de:** T1 (credenciales de BD para las env vars)
  - **Resumen:** con la cuenta Vercel **del usuario** (avisar si no está vinculada a GitHub), importar `github.com/nelsonalayon/apartment-management.git`, crear el proyecto (build estándar `pnpm build`) y definir en el dashboard `SESSION_SECRET` + `DATABASE_HOST/PORT/USER/PASSWORD/NAME` (sin secrets en git ni en docs). Node compatible con Next 16 (verificar la mínima).
  - **Archivos:** ninguno en el repo (`.vercel/` gitignored si se usa CLI); env vars solo en Vercel.
  - **Verificación:** push a `master` → deploy automático; URL `*.vercel.app` → 200 en `/login`; build de Vercel **sin BD** (CA-20.2); `pnpm test` local verde.
  - **Hecho cuando:** la URL de Vercel sirve `/login` (200), el build pasa sin BD y las env vars de CA-19.2 están definidas en el dashboard.
  - **Cerrada el 08-dic-2026:** `master` despliega automáticamente (commit `ff5ebf3`); https://apartment-management.vercel.app → 200 en `/login` *(corregido en T6: esa URL servía una app ajena; la **URL oficial** es `https://apartment-management-gray.vercel.app`)*; build de Vercel en verde **sin BD** (CA-20.2); las **6 env vars** confirmadas por el usuario (`SESSION_SECRET` + `DATABASE_HOST/PORT/USER/PASSWORD/NAME`); **firewall `0.0.0.0/0` confirmado abierto** (pendiente de T1 resuelto).

- [x] **T3 — Compatibilidad inicial: SQL sin cambios contra la nube** `RF-17 (CA-17.5), RF-19 (CA-19.1)` · **4/10**
  - **Depende de:** T1
  - **Resumen:** cargar **solo el esquema** (volcado sin datos) en la BD de la nube y ejecutar las consultas de `data/db.ts` contra ella **sin tocar el SQL** (`.env.local` temporal + revertir, CA-21.4). Si el host exige TLS: habilitarlo en `data/db.ts` (`createPool` únicamente — CA-17.4, regla 1). Anotar si el límite de conexiones del host es < 5 (entrada para T7).
  - **Archivos:** `data/db.ts` **solo si** exige TLS (configuración de pool, cero cambios en consultas); `.env.local` temporal (revertido).
  - **Verificación:** `pnpm test` · `pnpm lint` · `pnpm build` en verde; si hubo cambio, `git diff data/db.ts` limitado a `createPool`; `.env.local` revertido; `git status` sin volcados.
  - **Hecho cuando:** todas las consultas responden con el SQL intacto y el trío está verde. *(El E2E completo de CA-17.5 se cumple en T6.)*
  - **Cerrada el 08-dic-2026:** esquema (solo DDL) cargado en TiDB **sin adaptaciones** (5 tablas, 8 FKs); TLS por **detección de host** en `createPool` (sin env var nueva — el usuario no añade nada en Vercel); **6/6 funciones de `data/db.ts` OK contra la nube** con SQL intacto (test temporal borrado, `.env.local` revertido byte a byte); `pnpm test` 100/100 · `lint` 0 · `build` OK (también con BD local inaccesible); local intacto (login/dashboard/101, móvil 360); 200 local + 200 público. Detalle en `plan.md` §7.

**Cierre Etapa 1:** host elegido + BD vacía + Vercel en línea + SQL verificado; trío verde; Ruta A y BD local intactas; MEMORY actualizado → **aprobación del usuario**.

---

## Etapa 2 — Corte y despliegue (ventana peligrosa) · APROBACIÓN DEL USUARIO OBLIGATORIA

> Avisar al usuario de la **ventana de corte**: no editar hasta que T5 lo indique.

- [x] **T4 — Volcado y prueba en seco de la carga** `RF-18 (CA-18.1–18.4)` · **3/10**
  - **Depende de:** T1
  - **Resumen:** verificar tablas reales con `node scripts/db-diagnostic.mjs`; volcado completo (esquema + datos) de `sistema_propiedad` en `/backups/` (gitignored); **carga en una BD de prueba** del host nube + verificación de integridad allí (conteos, `pin_hash` byte a byte, `link_consignacion`/`numeroInmueble`, cuotas/pagos/extras).
  - **Archivos:** `/backups/*.sql` (fuera de git); `MEMORY.md` al cierre. **Sin código.**
  - **Verificación:** `node scripts/db-diagnostic.mjs` (tablas confirmadas) → carga en BD de prueba → conteos y hashes idénticos; `git status` sin volcados (CA-18.3) ni secrets (CA-18.4).
  - **Hecho cuando:** el volcado carga completo en la BD de prueba y la verificación CA-18.2 pasa allí.
  - **Cerrada el 08-dic-2026:** tablas confirmadas con `db-diagnostic.mjs` (2/58/40/9/4); volcado completo en `backups/sistema_propiedad_T4_2026-12-08.sql` (13.295 bytes, ignorado por git); BD de prueba **`sistema_propiedad_prueba`** creada en TiDB y cargada **a la primera** (sin fallas → CA-18.6 no aplicó); **CA-18.2 OK** con script temporal fuera del repo: 5/5 tablas filas idénticas (0 distintas), **`pin_hash` byte a byte idéntico**, `link_consignacion`/`numeroInmueble`/valores iguales; producción `sistema_propiedad` **sin tocar (0 filas)**; `pnpm test` 100/100; `.env.local` no se tocó. Detalle en `plan.md` §7.

- [x] **T5 — Ventana de corte: carga real en producción** `RF-18 (CA-18.5, 18.6)` · **5/10** *(la más alta)*
  - **Depende de:** T4
  - **Resumen:** usuario avisado de no editar → (1) volcado de corte, (2) carga en la BD **producción** de la nube (limpia), (3) verificar CA-18.2, (4) **último volcado de lo cambiado en local → cargarlo también en la nube** (no-op si nadie editó), (5) informar al usuario para cambiar Workbench. Si falla a mitad → **BD destino limpia + reintento completo** (CA-18.6).
  - **Archivos:** `/backups/*.sql` (gitignored); registro en `MEMORY.md`. **Sin código.**
  - **Verificación:** conteos y hashes de producción idénticos a la BD local; ventana en minutos; `git status` limpio.
  - **Hecho cuando:** la BD de la nube contiene los datos reales verificados (CA-18.2) y el usuario ya puede apuntar Workbench (confirmación formal en T9). Si algo falla: se aborta sin cambios y la BD local sigue operativa.
  - **Cerrada el 08-dic-2026:** ventana **19:17:42 → 19:19:29 (2 min)**; volcado de corte → carga en producción **al 1er intento** (CA-18.6 no aplicó) → **CA-18.2 OK: 0 diferencias** en las 5 tablas (2/4/58/40/9, `pin_hash` byte a byte, `link_consignacion`/`numeroInmueble` iguales) → volcado final **idéntico** al de corte = **no-op**. Producción = fuente de datos real; local queda como respaldo. Detalle en `plan.md` §7.

- [x] **T6 — E2E completo contra Vercel + medición obligatoria del despertar** `RF-23 (CA-23.2–23.4), RF-20 (CA-20.3, 20.6), RF-17 (CA-17.5)` · **4/10**
  - **Depende de:** T5
  - **Resumen:** E2E contra `*.vercel.app` con scripts temporales fuera del repo (`%TEMP%\opencode\`, patrón de specs 001/002): login con PIN, dashboard, `/apartment/101`, `/apartment/202` con href = `link_consignacion`, logout, sin sesión → login; cookie `Secure` persiste tras recargar; móvil 360 sin scroll horizontal; **medir y anotar el tiempo del primer acceso tras inactividad** (obligatorio, caso límite 10); uso continuado varios minutos **sin errores de pool** (CA-19.4).
  - **Archivos:** scripts E2E **fuera del repo**; medición anotada en `plan.md` §7 / `MEMORY.md`. **Sin cambios de código** (salvo lo que T7 determine).
  - **Verificación:** checklist CA-23.2/23.3 completo; tiempo anotado vs timeout de Vercel; sin `PoolAcquireTimeout`/"Too many connections"; si la BD no responde → RF-11 (CA-23.4), nunca datos vacíos.
  - **Hecho cuando:** todos los checks en verde, el despertar está medido y anotado, y el pool aguanta el uso continuado.
  - **Cerrada el 09-dic-2026:** contra la **URL oficial nueva `https://apartment-management-gray.vercel.app`** (la de Etapa 1 servía una app ajena; el intento anterior se paró en el paso 0 — ver detalle en `plan.md` §7): **todo el checklist en verde** (login PIN 7452, datos reales Torre 1 `$111.349.999`/`$22.666.440`, href `1738900000239`/`1738900000654`, breadcrumb/columna "Responsable"/"Próxima", `Secure; HttpOnly; SameSite=lax`, sesión persistente, móvil 360 **0 px** de desborde, consola sin errores). **Despertar medido:** >12 min inactividad → **TTFB 0,359 s / total 3,250 s** vs límite Hobby **300 s** (≈1,1 %); caliente 0,67 s. **Pool:** ≈25 min de uso continuado (60 peticiones HTTP + navegador) → 0 fallos → **T7 no hace falta**. `pnpm test` 100/100, **cero código**.

- [x] **T7 — Ajustar `connectionLimit` si el E2E lo exige** `RF-19 (CA-19.4)` · **2/10** *(condicional)*
  - **Depende de:** T6 (o el límite anotado en T1)
  - **Resumen:** **solo si** el límite del host es menor que 5 o T6 mostró errores de pool: ajustar `connectionLimit` en `data/db.ts` (única capa, regla 1). Si no hace falta → no tocar código, registrar "no hubo que ajustar".
  - **Archivos posibles:** `data/db.ts` (un valor); push a `master` solo con trío verde previo (CA-20.1).
  - **Verificación:** `pnpm test` · `pnpm lint` · `pnpm build` (protocolo caso límite 9: matar puerto 3000 → build → **re-levar `pnpm start` con WMI** si la Ruta A sigue viva, verificar 200 local + público); `git diff` limitado al valor; re-E2E breve sin errores de pool.
  - **Hecho cuando:** el pool respeta el límite del host verificado por E2E (CA-19.4) y el trío está verde (o está registrado que no hizo falta cambio).
  - **Cerrada el 09-dic-2026 como no necesaria:** el E2E de T6 aguantó ≈25 min y 60 peticiones sin un solo error de pool (`PoolAcquireTimeout`/"Too many connections") con `connectionLimit: 5` actual (TiDB permite 400) → **cero cambios de código**; el valor se mantiene. CA-19.4 cubierto por la verificación de T6.

**Cierre Etapa 2:** datos en la nube verificados (T5), E2E completo con despertar medido (T6), pool estable (T7), trío verde → **aprobación del usuario**.

---

## Etapa 3 — Cierre · APROBACIÓN DEL USUARIO OBLIGATORIA

- [x] **T8 — Script de respaldo manual `scripts/backup.mts`** `RF-21 (CA-21.5)` · **3/10**
  - **Depende de:** T6 (la nube ya es producción)
  - **Resumen:** script que vuelca la **BD de la nube** a `/backups/` a petición del usuario, **sin automatizar** (sin cron). Mecanismo: `mysqldump` (cliente ya instalado) o el del host — verificar al implementar; sin dependencias npm nuevas sin justificar (RNF-14).
  - **Archivos:** `scripts/backup.mts` (nuevo); quizá `README.md` (uso en una línea).
  - **Verificación:** ejecutarlo una vez a mano → volcado en `/backups/` que **no** aparece en `git status`; `pnpm test` · `pnpm lint` · `pnpm build` verdes.
  - **Hecho cuando:** el script produce un volcado válido de la BD nube en `/backups/` y el trío está verde.
  - **Cerrada el 09-dic-2026:** `scripts/backup.mts` (mysqldump ya instalado, **cero deps npm nuevas**; contraseña por `MYSQL_PWD` y nunca en argv; volcado vía `.tmp` → rename, nunca queda un `.sql` parcial). **Prueba única a mano contra la nube:** `backups/sistema_propiedad_2026-12-09_10-52-29.sql` (13.626 bytes; 5 tablas con 2/4/58/40/9 filas = producción) → **no** aparece en `git status` (`.gitignore:44`). Al implementar se verificó que TiDB **rechaza `--single-transaction`** (error 1305 `SAVEPOINT sp does not exist`) → en nube: `--skip-lock-tables --skip-add-locks --ssl-mode=REQUIRED`; en local se conserva `--single-transaction` (método T4/T5). `.env.local` apuntó a TiDB **solo durante la prueba** y quedó **revertido byte a byte** (SHA256 idéntico, CA-21.4). Trío: `pnpm test` **100/100** · `pnpm lint` **0 errores** (18 warnings preexistentes, 0 del script) · `pnpm build` **OK** (el puerto 3000 ya estaba caído al entrar → nada que matar ni re-levar; no se levantó para no tocar la Ruta A). README: la nota de uso queda para T10 (ya la tiene asignada).

- [x] **T9 — Confirmar Workbench contra la BD de la nube** `RF-21 (CA-21.7)` · **2/10**
  - **Depende de:** T5 (datos en la nube)
  - **Resumen:** ayudar al usuario a apuntar Workbench a la nube (o correr un script que liste las filas clave) y recoger su confirmación de que ve los datos de producción.
  - **Archivos:** ninguno de código; confirmación registrada en `MEMORY.md` (con T10).
  - **Verificación:** confirmación explícita del usuario o listado de filas clave = datos de producción (CA-21.7).
  - **Hecho cuando:** queda registrada la confirmación del usuario de que Workbench lee la BD de la nube.
  - **Cerrada el 09-dic-2026:** el usuario **confirma que Workbench muestra los datos reales** de la BD de la nube (TiDB) — CA-21.7 en verde. Registrado en `MEMORY.md` con T10.

- [x] **T10 — Retiro de la Ruta A, documentación y verificación final** `RF-22 (CA-22.1, 22.2), RF-23 (CA-23.1), RNF-12, RNF-15` · **3/10**
  - **Depende de:** T6, T8, T9
  - **Resumen:** (a) parar funnel (`tailscale funnel stop`) y retirar sus comandos del README; (b) verificar si existe la tarea `ElementalApp-Publica` (MEMORY: desinstalada en A4; README aún la cita) y retirar/actualizar la referencia; (c) README: URL de Vercel como operación vigente, Ruta A como plan B, nota de `backup.mts` y de `.env.local` temporal (CA-21.4); (d) MEMORY: host elegido + límites (plan §7), medición del despertar, rate limit por instancia (CA-20.6), contingencia de host (CA-21.6).
  - **Archivos:** `README.md`, `MEMORY.md`. **Sin código de app.**
  - **Verificación:** `pnpm test` (100+) · `pnpm build` · `pnpm lint` en verde (CA-23.1; caso límite 9: como la Ruta A se retira, tras el build final no hay producción que re-levar; si se conserva `pnpm start` local, matar puerto → build → re-levar con WMI → 200 en `localhost:3000`, CA-22.2); Vercel = única URL pública; `git status` sin secrets.
  - **Hecho cuando:** Vercel es la única URL pública, funnel está parado, README/MEMORY reflejan la operación nueva, el trío está verde y no queda nada de la Ruta A como operación vigente.
  - **Cerrada el 09-dic-2026:** **(a) funnel:** estaba **activo** (proxy a `127.0.0.1:3000`) → `tailscale funnel stop` **no existe** en este CLI (help real: `status`/`reset`) → **`tailscale funnel reset`** → `funnel status --json` = `{}`, sin "# Funnel on" y la URL pública **ya no responde**; **(b) tarea `ElementalApp-Publica`: NO existía** (`schtasks /query` → no encontrada; confirmado con `Get-ScheduledTask`) → solo se retiró la referencia obsoleta del README; **(c) README** reescrito: Vercel = única URL pública, Ruta A como plan B con pasos de reactivación, nota de `scripts/backup.mts` (patrón `.env.local` temporal CA-21.4) y Workbench contra la nube; **(d) MEMORY** consolidado (≤50 líneas): límites TiDB/Vercel, despertar 0,359 s, CA-20.6 (rate limit por instancia), CA-21.6 (contingencia = cambiar env var de Vercel); **(e) trío verde** (test 100/100 · build OK · lint 0 errores); cero cambios de código (RNF-15), sin secrets (RNF-12).

**Cierre Etapa 3 (09-dic-2026):** CA-21.5 (T8) · CA-21.7 (T9) · CA-22.1/22.2 (T10) · CA-23.1 (trío verde) en verde → **spec 003 cerrada: 10/10 tareas, 7/7 RF cubiertos.**

---

## Matriz RF → tareas (cobertura completa)

| RF | CA | Tareas |
|---|---|---|
| RF-17 — Elección host | 17.1–17.4 | T1 |
| RF-17 — Compatibilidad | 17.5 | T3 (SQL), T6 (E2E) |
| RF-18 — Migración | 18.1–18.4 | T4 |
| RF-18 — Ventana de corte | 18.5–18.6 | T5 |
| RF-19 — Conexión | 19.1–19.3 | T2, T3 |
| RF-19 — Pool | 19.4 | T6 (verificación), T7 (ajuste) |
| RF-20 — Vercel | 20.1–20.6 | T2, T6, T7 (push), T10 (rate limit documentado) |
| RF-21 — Dev/prod/Workbench | 21.1–21.4, 21.7 | T3, T9, T10 (docs) |
| RF-21 — Respaldo/contingencia | 21.5–21.6 | T8, T10 (docs) |
| RF-22 — Ruta A | 22.1–22.2 | T10 |
| RF-23 — Verificación | 23.1–23.4 | T6, T7, T10 |

**7/7 RF con tareas asociadas.**
