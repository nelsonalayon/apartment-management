# Plan 003 — Alojar el sitio y la base de datos en la nube

**Spec:** `specs/003-nube-vercel/spec.md` (aprobada por el usuario; 2 rondas de QA APTO; 12/12 dudas resueltas)
**Constitución:** `docs/constitution.md` (6 principios)
**Alcance:** plan de implementación **sin código**; cada tarea indica qué RF/CA cubre.
**Fuentes técnicas:** spec 003, `data/db.ts`, `lib/session.ts`, `scripts/db-diagnostic.mjs`, `scripts/set-pins.mts`, `README.md`, `MEMORY.md`.

---

## 1. Resumen de comprensión del problema

La app corre hoy en el PC (Ruta A: `pnpm start` + Tailscale Funnel) con MySQL local (`sistema_propiedad`). El objetivo es que **Vercel sirva la web** y una **BD MySQL gratuita en la nube** sea la de producción, dejando el PC sin ser imprescindible. `data/db.ts` sigue siendo la única capa de datos (regla 1 AGENTS); solo cambian variables de entorno y, si el host lo exige, ajustes dentro de esa capa (TLS, `connectionLimit`).

**Metodología (AGENTS.md):** 3 etapas de tamaño comprensible, ejecutadas **una a con aprobación obligatoria del usuario antes de cada etapa**. Cada etapa = entrega verificable de extremo a extremo, commit revisible con mínimo de archivos, repo siempre en verde (test + build + lint), e independencia (se puede cerrar y esperar).

## 2. Decisiones de la spec que gobiernan el plan

| # | Decisión (spec) | Efecto en el plan |
|---|---|---|
| 3 | Host lo elige el implementador al implementar (CA-17.2) | T1: evaluar en vivo y elegir; límites = "verificar al implementar" |
| 7 | Ventana de corte; último volcado **cargado también en la nube** (CA-18.5) | T4 (prueba en seco) → T5 (corte real) |
| 6 | Deploy automático: push a `master` = deploy; test/lint/build locales antes de cada push (CA-20.1) | Pushes solo en T7 (si aplica); siempre con verificación previa |
| 12 | Compatibilidad = `mysql2` + SQL sin cambios, verificado con tests + E2E (CA-17.1/17.5) | T3 (consultas sin tocar SQL) + E2E completo en T6 |
| 4/10 | Workbench contra la nube; rate limit por instancia aceptado | T9 (confirmación) ; la limitación se documenta en T10 |
| 5 | Ruta A retirada; Vercel única URL pública (CA-22.1) | T10 (cierre documental y operativo) |
| 9 | Contingencia de host = restaurar en otro host cambiando solo env var | Documentado en T10 (no se ejecuta ahora) |

**RF de la spec:** RF-17 (elección host), RF-18 (migración), RF-19 (config conexión), RF-20 (Vercel), RF-21 (dev/prod/Workbench/respaldo), RF-22 (retiro Ruta A), RF-23 (verificación).

## 3. Matriz RF/CA → etapas y tareas

| RF/CA | Etapa → tareas |
|---|---|
| RF-17 (CA-17.1–17.4) | Etapa 1 → T1 |
| RF-17 (CA-17.5 compatibilidad) | Etapa 1 → T3 (SQL sin cambios) + Etapa 2 → T6 (E2E completo) |
| RF-20 (CA-20.1, 20.2, 20.5) | Etapa 1 → T2 (build sin BD en Vercel) |
| RF-20 (CA-20.3, 20.4) | Etapa 1 → T2 + Etapa 2 → T6 (HTTPS/cookie) |
| RF-19 (CA-19.1–19.3) | Etapa 1 → T2/T3 |
| RF-19 (CA-19.4 pool) | Etapa 2 → T6 (verificación) / T7 (ajuste si aplica) |
| RF-18 (CA-18.1–18.4) | Etapa 2 → T4 |
| RF-18 (CA-18.5, 18.6 ventana) | Etapa 2 → T5 |
| RF-23 (CA-23.2, 23.3, 23.4) | Etapa 2 → T6 (+ T7 re-verificación si hubo ajuste) |
| RF-21 (CA-21.5 respaldo) | Etapa 3 → T8 |
| RF-21 (CA-21.7 Workbench) | Etapa 3 → T9 |
| RF-22 (CA-22.1, 22.2) | Etapa 3 → T10 |
| RF-23 (CA-23.1 verde final) | Cierre de cada etapa + T10 |

---

## Etapa 1 — Preparación (sin riesgo para datos)

> **APROBACIÓN DEL USUARIO OBLIGATORIA antes de iniciar esta etapa.**

**Objetivo:** host MySQL en la nube elegido y con BD vacía creada; proyecto en Vercel desplegado desde el repo existente; compatibilidad del SQL demostrada contra la nube. **No se tocan los datos reales ni la operación actual** (la Ruta A y la BD local siguen funcionando igual).
**Por qué este orden:** es todo lo que se puede hacer sin ventana ni riesgo; desbloquea la etapa 2 (sin host no hay dónde migrar; sin Vercel no hay dónde desplegar) y resuelve antes la incertidumbre mayor (¿el host elegido soporta nuestro SQL?).

- **T1 — Elegir host MySQL gratuito y crear la BD vacía** `RF-17 (CA-17.1–17.4)` · **calificación 3/10**
  - **Qué toca:** evaluar en vivo a los candidatos (TiDB Cloud, Aiven, db4free, Filess, Alwaysdata; revisar PlanetScale, Railway, Clever Cloud) con los criterios de CA-17.1 (compatibilidad, gratis, sin tarjeta, storage/conexiones/TLS/sleep aceptables); elegir uno; crear la BD vacía y su usuario. **Límites reales = "verificar al implementar"** (no se afirman sin comprobarlos). Si la cuenta requiere datos del usuario, se pide en este momento.
  - **Archivos previsibles:** `specs/003-nube-vercel/plan.md` (§8 Registro: host elegido + límites verificados) y `MEMORY.md` al cierre de etapa. **Ningún archivo de código.**
  - **Verificación / criterio de salida:** conexión remota a la BD vacía funciona (p. ej. `node scripts/db-diagnostic.mjs` con `.env.local` **temporal** apuntando a la nube y **revertido inmediatamente** — CA-21.4); límites anotados en §8; `git status` limpio.
- **T2 — Proyecto en Vercel con env vars y primer deploy** `RF-20 (CA-20.1, 20.2, 20.5), RF-19 (CA-19.2)` · **calificación 3/10**
  - **Qué toca:** con la cuenta Vercel **del usuario** (aviso si no está vinculada a GitHub), importar `github.com/nelsonalayon/apartment-management.git`, crear el proyecto (build estándar `pnpm build`, sin comandos personalizados) y definir en el dashboard: `SESSION_SECRET` (valor de `.env.local` o uno nuevo — nunca en git; decisión al implementar) y las variables de BD de T1 (`DATABASE_HOST/PORT/USER/PASSWORD/NAME`). Versión de Node compatible con Next 16 (verificar la mínima al implementar).
  - **Archivos previsibles:** ninguno en el repo (`.vercel/` ya gitignored si se usa CLI); vars solo en el dashboard de Vercel.
  - **Verificación / criterio de salida:** push ya existente en `master` despliega; la URL `*.vercel.app` responde 200 en `/login`; el build de Vercel **no consulta BD** (CA-20.2) y el dashboard muestra los estados vacíos/RF-11 sin datos inventados; `pnpm test` local verde (sin tocar nada).
- **T3 — Compatibilidad inicial: SQL sin cambios contra la nube** `RF-17 (CA-17.5), RF-19 (CA-19.1, 19.4 parcial)` · **calificación 4/10**
  - **Qué toca:** cargar **solo el esquema** (volcado sin datos) en la BD de la nube y ejecutar las consultas de `data/db.ts` contra ella **sin ningún cambio en el SQL** (patrón `.env.local` temporal + revertir inmediato, CA-21.4). Si el host exige TLS: habilitarlo en `data/db.ts` (`createPool` únicamente, sin tocar consultas — CA-17.4, regla 1) como único posible cambio de código de la etapa. Si el límite de conexiones de T1 es menor que `connectionLimit: 5`, anotarlo para T7.
  - **Archivos previsibles:** `data/db.ts` **solo si** el host exige TLS (una línea de configuración); `.env.local` temporal (revertido).
  - **Verificación / criterio de salida:** todas las consultas responden con el SQL intacto; `pnpm test` + `pnpm lint` + `pnpm build` verdes (si hubo cambio de TLS, también `git diff data/db.ts` limitado a `createPool`); `.env.local` revertido verificado; `git status` sin volcados ni secrets.
  - **Nota:** el E2E completo de CA-17.5 (login con datos reales) se cumple en **T6** — en esta etapa `persona` está vacía y nadie puede loguearse (esperado).

**Cierre de Etapa 1:** host elegido con límites anotados (§8), Vercel en línea con build sin BD, SQL verificado sin cambios; `pnpm test`/`lint`/`build` verdes; Ruta A y BD local **intactas**; MEMORY actualizado. → Revisión y aprobación del usuario.

---

## Etapa 2 — Corte y despliegue (la ventana peligrosa)

> **APROBACIÓN DEL USUARIO OBLIGATORIA antes de iniciar esta etapa.**
> Etapa calificada en conjunto ≈ 6/10 (datos reales) → **por eso está descompuesta en 4 tareas pequeñas**, cada una < 10 y verificable por separado. Se anuncia al usuario el inicio de la **ventana de corte** (no editar hasta T5).

**Objetivo:** los datos reales viven en la nube y Vercel los sirve con E2E completo en verde. **Por qué este orden:** primero la prueba en seco (incertidumbre del proceso sin tocar producción), después el corte real (cuando el proceso ya se demostró), después el E2E (evidencia), y solo al final el ajuste de pool si la evidencia lo exige (riesgo antes que pulido).

- **T4 — Volcado y prueba en seco de la carga** `RF-18 (CA-18.1–18.4)` · **calificación 3/10**
  - **Qué toca:** verificar tablas reales con `node scripts/db-diagnostic.mjs`; generar el volcado completo (esquema + datos) de `sistema_propiedad` en `/backups/` (gitignored); **cargarlo en una BD de prueba** del host de la nube (distinta de la de producción) y verificar integridad allí: mismos conteos por tabla, `pin_hash` idénticos, `link_consignacion`/`numeroInmueble` iguales, cuotas/pagos/extras iguales (CA-18.2).
  - **Archivos previsibles:** `/backups/*.sql` (fuera de git); `MEMORY.md` al cierre de etapa. **Sin código.**
  - **Verificación / criterio de salida:** carga completa y verificación CA-18.2 en verde sobre la BD de prueba; `git status` sin volcados (CA-18.3); credenciales nunca en logs ni docs (CA-18.4).
- **T5 — Ventana de corte: carga real en producción** `RF-18 (CA-18.5, 18.6)` · **calificación 5/10** *(la más alta del plan: datos reales)*
  - **Qué toca:** con el usuario avisado de **no editar**: (1) volcado de corte; (2) cargarlo en la BD de producción de la nube (limpia); (3) verificar integridad CA-18.2; (4) **último volcado de lo cambiado en local → cargarlo también en la nube** (vacío/no-op si nadie editó); (5) informar al usuario para que cambie Workbench a la nube. Si la carga falla a mitad → **dejar la BD destino limpia y reintentar desde cero** (CA-18.6); nunca datos parciales.
  - **Archivos previsibles:** `/backups/*.sql` (gitignored); registro en `MEMORY.md`. **Sin código.**
  - **Verificación / criterio de salida:** CA-18.2 en verde sobre producción; conteos idénticos a la BD local; ventana cumplida en minutos; `git status` limpio. **Criterio de parada:** si algo falla, se aborta y la BD local sigue siendo la operativa (la Ruta A no se revive, pero tampoco se rompe nada).
- **T6 — E2E completo contra Vercel + medición obligatoria del despertar** `RF-23 (CA-23.2–23.4), RF-20 (CA-20.3, 20.6), RF-17 (CA-17.5 cierre)` · **calificación 4/10**
  - **Qué toca:** E2E contra la URL `*.vercel.app` (scripts temporales en `%TEMP%\opencode\` como en specs 001/002): login con PIN, dashboard, `/apartment/101`, `/apartment/202` con href = `link_consignacion`, logout, sin sesión → login; cookie `Secure` persiste tras recargar (HTTPS); móvil 360 sin scroll horizontal; **medición obligatoria:** tiempo del primer acceso tras un periodo de inactividad, anotado (caso límite 10); uso continuado varios minutos **sin errores de pool** (verificación CA-19.4).
  - **Archivos previsibles:** scripts E2E **fuera del repo**; anotación de la medición en `MEMORY.md` (§Registro). **Sin cambios de código** salvo lo que T7 determine.
  - **Verificación / criterio de salida:** checklist CA-23.2/23.3 completo en verde; tiempo del despertar anotado; sin `PoolAcquireTimeout`/"Too many connections"; login HTTPS estable.
- **T7 — Ajustar `connectionLimit` si el E2E lo exige** `RF-19 (CA-19.4)` · **calificación 2/10** *(condicional)*
  - **Qué toca:** **solo si** T6 (o el límite anotado en T1) muestra que `connectionLimit: 5` supera el límite del host: ajustarlo en `data/db.ts` (única capa, regla 1). **Si no hace falta, no se toca código** y se documenta "no hubo que ajustar".
  - **Archivos posibles:** `data/db.ts` (un valor); push a `master` **solo** tras `pnpm test` + `pnpm lint` + `pnpm build` verdes (CA-20.1).
  - **Riesgo operativo (caso límite 9):** antes de `pnpm build` local, **matar el puerto 3000**; si la Ruta A aún está viva, **re-levar `pnpm start` después** (método WMI de MEMORY) y verificar 200 local + público, o el sitio local queda caído.
  - **Verificación / criterio de salida:** si hubo cambio: `git diff` limitado a `connectionLimit`, trío en verde, re-E2E breve sin errores de pool; si no: una línea de registro. Re-ejecución de la medición del despertar solo si cambió algo relevante.

**Cierre de Etapa 2 (09-dic-2026 — CERRADA, aprobación del usuario concedida):** T4–T7 completas — datos reales en la nube (CA-18.2, 0 diferencias), E2E completo verde con despertar medido (CA-23.2/23.3: TTFB 0,359 s vs límite 300 s), pool estable **sin ajuste** (T7 cerrada como no necesaria: E2E ≈25 min / 60 peticiones sin errores con `connectionLimit: 5`, CA-19.4), `pnpm test` 100/100 y cero código. → **Falta:** aprobación formal de la Etapa 3 (el usuario también confirma el cambio de Workbench en T9).

---

## Etapa 3 — Cierre

> **APROBACIÓN DEL USUARIO OBLIGATORIA antes de iniciar esta etapa.**

**Objetivo:** respaldo manual probado, Workbench confirmado contra la nube, Ruta A retirada y documentación al día. **Por qué al final:** solo tiene sentido cuando la nube ya es la operación real (Etapa 2 cerrada); es pulido y documentación sin riesgo para datos.

- **T8 — Script de respaldo manual `scripts/backup.mts`** `RF-21 (CA-21.5)` · **calificación 3/10**
  - **Qué toca:** script en el repo que vuelca la **BD de la nube** a `/backups/` (gitignored) **a petición del usuario**, sin automatizar (sin cron). Mecanismo: `mysqldump` (cliente ya instalado) o el método del host — **verificar al implementar**; sin dependencias npm nuevas sin justificar (RNF-14; `mysql2` ya está).
  - **Archivos:** `scripts/backup.mts` (nuevo, nombre en inglés), quizá `README.md` (una sección breve de uso).
  - **Verificación / criterio de salida:** ejecutado una vez a mano; el volcado aparece en `/backups/` y **no** en `git status` (CA-21.5); `pnpm test`/`lint`/`build` verdes.
- **T9 — Confirmar Workbench contra la BD de la nube** `RF-21 (CA-21.7, 21.3)` · **calificación 2/10**
  - **Qué toca:** ayudar al usuario a apuntar Workbench a la nube (o, si prefiere, correr un script que conecte y liste las filas clave) y recoger su **confirmación** de que ve los datos de producción.
  - **Archivos:** ninguno de código; registro de la confirmación en `MEMORY.md` (con T10).
  - **Verificación / criterio de salida:** confirmación explícita del usuario (o listado de filas clave = datos de producción) registrada.
- **T10 — Retiro de la Ruta A, documentación y verificación final** `RF-22 (CA-22.1, 22.2), RF-23 (CA-23.1), RNF-12, RNF-15` · **calificación 3/10**
  - **Qué toca:** (a) parar funnel (`tailscale funnel stop`) y retirar sus comandos del README; (b) **verificar si existe** la tarea programada `ElementalApp-Publica` (MEMORY dice que se desinstaló en A4; el README aún la cita) y retirar/actualizar la referencia; (c) README: nueva URL de Vercel como operación vigente, Ruta A como **plan B/respaldo**, nota de respaldo (`scripts/backup.mts`) y de los scripts apuntando a `.env.local` (CA-21.4); (d) MEMORY: estado final, elección del host + límites (§8), medición del despertar, limitación del rate limit por instancia (CA-20.6) y contingencia de host (CA-21.6) documentadas; (e) **verificación final** trío en verde.
  - **Riesgo operativo (caso límite 9):** como la Ruta A se retira aquí, tras el `pnpm build` final **no hace falta re-levar producción**; si se quiere conservar `pnpm start` local, matar el puerto 3000 antes y re-levar con WMI después, verificando 200 en `localhost:3000` (CA-22.2).
  - **Archivos:** `README.md`, `MEMORY.md` (nombres en inglés, español visible — constitución 6). **Sin código de app.**
  - **Verificación / criterio de salida:** Vercel es la única URL pública; no queda nada de la Ruta A como operación vigente (funnel parado, referencias actualizadas); `pnpm test` (100+) + `pnpm build` + `pnpm lint` verdes (CA-23.1); `git status` sin secrets.

**Cierre de Etapa 3 (09-dic-2026 — CERRADA):** CA-21.5 (T8) / CA-21.7 (T9) / CA-22.1+22.2 (T10) / CA-23.1 (trío verde) en verde → **cierre total de la spec 003** y `MEMORY.md` actualizado (ver §7).

---

## 4. Estrategia de tests y verificación

- **Unitarios (Vitest):** no cambian en ninguna tarea (mockean `mysql2` — CA-21.2); `pnpm test` en verde al cerrar **cada** etapa.
- **Build/lint:** `pnpm build` + `pnpm lint` en verde al cerrar cada etapa; en T7 y T10 con el protocolo del caso límite 9 (matar puerto 3000 → build → re-levar si procede).
- **E2E (patrón de specs 001/002):** scripts temporales fuera del repo (`%TEMP%\opencode\`), HTTP con cookies + CDP móvil 360. Etapa 1: solo smoke `/login` en Vercel; **Etapa 2 (T6): checklist completo CA-23.2/23.3 + medición del despertar**; T7: re-E2E breve si hubo cambio.
- **Sin tocar la operación:** los volcados siempre en `/backups/` (gitignored); `.env.local` solo con el patrón temporal + revertir (CA-21.4).

## 5. Decisiones técnicas y alternativas descartadas

| # | Decisión | Alternativa descartada | Por qué |
|---|---|---|---|
| 1 | 3 etapas con aprobación previa y tareas 2–5/10 | una tarea gigante de "migrar todo" | petición explícita del usuario (tamaño comprensible); metodología AGENTS |
| 2 | T4 prueba en seco en BD de prueba antes del corte | cargar directo en producción | incertidumbre del proceso primero (AGENTS orden 4); CA-18.6 más barata de ejercitar |
| 3 | Esquema vacío en T3 para probar SQL | esperar al corte para probar compatibilidad | el riesgo mayor (¿funciona el SQL?) se resuelve con días de margen |
| 4 | TLS/`connectionLimit` solo dentro de `data/db.ts` | refactor de la capa | regla 1 AGENTS + decisión de diseño 2 de la spec |
| 5 | Backup con `mysqldump`/método del host (sin deps npm nuevas) | librería npm de dump | constitución 1; `mysqldump` ya viene con MySQL instalado |
| 6 | Pushes a `master` solo en T7 (si aplica), con trío verde previo | deploy manual con CLI | decisión 6/5 de la spec (Git automático); CLI solo si Vercel la exige (RNF-14, proponer antes) |

## 6. Riesgos, supuestos y "verificar al implementar"

1. **Verificar al implementar:** límites reales de cada candidato (CA-17.2), versión mínima de Node en Vercel (CA-20.5), si el host exige TLS (CA-17.4), si Vercel aplica env vars sin redeploy (CA-21.6), mecanismo de dump del host para `backup.mts` (CA-21.5), existencia de la tarea `ElementalApp-Publica` (CA-22.1).
2. **Riesgo operativo (caso límite 9):** `pnpm build` local vs `next start` de la Ruta A → protocolo en T7 y T10 (matar puerto antes, re-levar con WMI después si procede, verificar 200).
3. **Riesgo de datos (T5):** la única tarea con datos reales; si falla, se aborta sin cambios (la BD local sigue operativa); CA-18.6 manda host limpio + reintento completo.
4. **Supuesto:** el usuario respeta la ventana de no editar en T5 (confirmado en la spec).
5. **No hay dudas abiertas** (la spec cerró QA con 12/12 resueltas).

---

## 7. Registro de implementación (completar al implementar)

- **T1 — Host elegido: TiDB Cloud Starter (PingCAP)** — compatible MySQL, plan gratuito **sin tarjeta de crédito** (para las 5 primeras instancias). **Evaluación y límites verificados EN VIVO el 07-dic-2026** (las fuentes son las páginas oficiales abiertas ese día; la búsqueda web estaba caída — HTTP 402 —, todo se comprobó abriendo las páginas en el navegador).

  **Evaluación de candidatos (CA-17.1):**

  | Candidato | Fuente verificada en vivo (07-dic-2026) | Resultado |
  |---|---|---|
  | **TiDB Cloud Starter** | `docs.pingcap.com/tidbcloud/serverless-limitations/` | **ELEGIDO** — ver límites abajo |
  | Aiven | `aiven.io/pricing` (FAQ "Does Aiven offer a free plan?") | Descartado — el plan gratis es solo para PostgreSQL, OpenSearch, Kafka y Valkey: **sin MySQL gratis** |
  | Alwaysdata | `alwaysdata.com/en/offers/` + `help.alwaysdata.com` (docs "Limits", "MariaDB/MySQL", "Which offer should I choose?") | **Reserva** — Free 0 €/mes para siempre: 1 GB SSD, 256 MB RAM, bases MariaDB(MySQL) incluidas, máx. 40 conexiones simultáneas por usuario; sin verificar si pide tarjeta en el registro |
  | db4free | `db4free.net` | No verificable — la web redirige a una verificación anti-bot (no se comprobó nada; no se afirma nada) |
  | Filess | `filess.com` | Descartado — el dominio está en venta (servicio caído) |
  | PlanetScale | `planetscale.com/pricing` | Descartado — **sin plan gratis**: Vitess desde 15 $/mes, Postgres desde 5 $/mes |
  | Railway | `railway.com/pricing` | Descartado — Free 0 $/mes sin tarjeta existe, pero "Managed databases: No" en Free (MySQL solo autoalojado en contenedor), 0,5 GB RAM/disco por servicio y modelo de créditos de uso; viable pero peor que TiDB |
  | Clever Cloud | `clever-cloud.com/pricing` | Descartado — solo pago por uso ("free credits" solo para enterprise); no se verificó plan gratis |

  **Límites de TiDB Cloud Starter verificados en vivo (07-dic-2026, `docs.pingcap.com/tidbcloud/`: `serverless-limitations`, `select-cluster-tier`, `secure-connections-to-serverless-clusters`, `configure-serverless-firewall-rules-for-public-endpoints`, `connect-via-standard-connection-serverless`):**
  - **Storage:** 5 GiB de almacenamiento row-based (+ 5 GiB columnar) por instancia gratis; cuota mensual de 50 millones de Request Units. Al agotar la cuota se **deniegan nuevas conexiones** hasta el inicio del mes siguiente (nuestro uso de unos MB y una decena de consultas queda muy por debajo).
  - **Conexiones:** hasta **400 concurrentes** por instancia (5.000 solo con spending limit y tarjeta) → `connectionLimit: 5` cabe sobrado (CA-19.4). Conexiones abiertas más de 30 min pueden terminarse (la doc recomienda `max connection lifetime` ~5 min) y el endpoint público tiene idle timeout de 340 s (sin TCP keep-alive) — comportamiento que maneja el pool.
  - **Sleep:** **no se documenta suspensión por inactividad** en la documentación oficial del Starter (índice `/tidbcloud/starter/llms.txt` consultado en vivo) → sin latencia de despertar; el caso límite 10 no aplica por host.
  - **TLS:** **obligatorio** en el endpoint público (puerto **4000**, certificados Let's Encrypt; la CA raíz es la del sistema) → **CA-17.4: T3 habilitará TLS en `data/db.ts` (`createPool`), sin tocar SQL**.
  - **Usuario:** exige el **prefijo de la instancia** en el nombre de usuario (p. ej. `prefijo.root`) — va en `DATABASE_USER`, sin cambios de SQL.
  - **Firewall:** por defecto `Allow_all_public_connections` permite `0.0.0.0–255.255.255.255` → accesible desde Vercel sin reglas de IP.
  - **Sin tarjeta de crédito:** verificado en la doc ("To create additional instances, you need to add a credit card"): las primeras 5 instancias Starter son gratis **sin tarjeta**.
  - **Compatibilidad (CA-17.1 a):** es "MySQL-compatible" según su propia doc; **la prueba real con nuestro SQL sin cambios queda para T3/T6 (CA-17.5)**.

  **Cierre de T1 — cuenta creada por el usuario (08-dic-2026; credenciales solo en su poder, jamás en estos docs):**
  - **BD `sistema_propiedad` creada** en TiDB Cloud (`CREATE DATABASE ... CHARACTER SET utf8mb4`, confirmado `utf8mb4` en `information_schema.SCHEMATA`), **vacía (0 tablas)** — correcto: el esquema llega en T3/T4.
  - **Prueba de red OK (08-dic-2026):** conexión real al endpoint público de la nube → respondió `SHOW DATABASES` (incluye `sistema_propiedad`), `SHOW TABLES` (vacía) y `SELECT VERSION()` → `8.0.11-TiDB-v8.5.3-serverless`. Mecanismo CA-21.4 respetado: `.env.local` apuntó temporalmente a la nube y **quedó revertido byte a byte** (SHA256 idéntico al respaldo en `%TEMP%`).
  - **TLS confirmado en vivo (CA-17.4):** `scripts/db-diagnostic.mjs` **falla** contra la nube (`Connections using insecure transport are prohibited`) porque no pasa `ssl`; con `ssl: {}` (almacén CA por defecto de Node, certs Let's Encrypt) la conexión funciona **sin descargar la CA** → en T3 se habilitará TLS en `data/db.ts` (`createPool`), única línea posible.
  - **Firewall / IPs: CONFIRMADO ABIERTO (08-dic-2026, en T2):** el usuario verificó en la consola de TiDB que la instancia tiene **`Allow_all_public_connections` (0.0.0.0–255.255.255.255)** → accesible desde Vercel (IPs dinámicas) sin reglas de IP. ~~Pendiente para T6~~ **resuelto**.
  - **Estado T1:** **cerrada** (host elegido + límites anotados + BD vacía responde por red + `.env.local` revertido = "Hecho cuando" completo); firewall resuelto en T2.
- **T3 — Compatibilidad inicial (cerrada el 08-dic-2026) — esquema, TLS y queries con SQL intacto (CA-17.5 parcial):**
  - **Esquema cargado (CA-18.1 parcial, solo DDL):** volcado **solo esquema** de la BD local (`mysqldump --no-data` → `%TEMP%\opencode\schema-tidb.sql`, **fuera de git**) cargado en `sistema_propiedad` de TiDB con `mysql.exe --ssl-mode=REQUIRED`. Resultado: **5 tablas** (`apartamento`, `cuotas`, `pagos`, `pagos_adicionales`, `persona`), **8 FKs** y collation `utf8mb4_0900_ai_ci` aceptados. **Sin adaptaciones DDL: el DDL de MySQL 8.0 cargó tal cual en TiDB 8.5.3** (no hay nada que anotar). Los datos llegan en T5.
  - **TLS (CA-17.4) — mecanismo: detección por host en `createPool`:** `localhost`/`127.0.0.1`/`::1` → **sin `ssl`** (MySQL local con cert self-signed); cualquier otro host → `ssl: {}` (almacén CA por defecto de Node; certs Let's Encrypt de TiDB, verificado en vivo en T1). **Por qué este y no una env flag `DATABASE_SSL`:** es la opción mínima — **cero configuración en ambos entornos**, el usuario **no debe añadir la 7ª variable en Vercel** (no puede olvidarse → la producción no puede romperse por omisión de TLS), `.env.local` local no se toca, y si alguien apunta `.env.local` a la nube el TLS se activa solo. Alternativa descartada: flag env (exigía la 7ª var en Vercel con default OFF → fallo runtime en producción si se olvida). **Cambio limitado a `createPool`** (verificado con `git diff data/db.ts`): **cero cambios en las consultas**.
  - **Queries contra la nube (CA-17.5, SQL intacto):** patrón CA-21.4 — `.env.local` temporal a la nube (respaldo previo en `%TEMP%`) → test temporal **`data/db-cloud.integration.test.ts`** (vitest; **ejecutado 6/6 OK y BORRADO**; jamás se commitea — CA-21.2) → **revertido byte a byte** (SHA256 idéntico al respaldo). Resultados: **`getApartments` ✓, `getUsers` ✓, `getUserById` ✓, `getUserPinHash` ✓, `getInstallments` (LEFT JOIN) ✓, `getExtraPayments` ✓** — todas respondieron con **respuestas vacías (esperado: la BD de la nube aún no tiene filas; los datos llegan en T5)**. El E2E completo de CA-17.5 queda para T6.
  - **Pool (CA-19.4):** límite TiDB Cloud Starter = **400 conexiones concurrentes** (verificado en T1) ≫ `connectionLimit: 5` → **T7 no hará falta salvo que el E2E (T6) lo diga**.
  - **Verificación:** `pnpm test` **100/100** · `pnpm lint` **0 errores** · `pnpm build` OK **y también con la BD local inaccesible** (CA-20.2); protocolo caso límite 9 completo (matar puerto 3000 → 2 builds → re-levar con WMI → **200 local + 200 público** vía DoH + `--resolve`); local intacto: login PIN + dashboard + `/apartment/101` contra la **BD local** (MCP, móvil 360 sin overflow, consola sin errores); `git status` sin volcados ni secrets.
- **T4 — Volcado y prueba en seco (cerrada el 08-dic-2026) — CA-18.1–18.4 en verde:**
  - **Tablas reales verificadas** con `node scripts/db-diagnostic.mjs` (BD local `sistema_propiedad`): `apartamento` 2 · `persona` 4 · `cuotas` 58 · `pagos` 40 · `pagos_adicionales` 9.
  - **Volcado completo (esquema + datos):** `mysqldump --single-transaction` → **`backups/sistema_propiedad_T4_2026-12-08.sql`** (13.295 bytes; `/backups/` gitignored → **nunca en git** — CA-18.3; sin secrets en docs — CA-18.4). Contiene PINs hashashos y datos reales.
  - **BD de prueba:** `sistema_propiedad_prueba` creada en TiDB (utf8mb4) y cargada con `mysql.exe --ssl-mode=REQUIRED` → **un solo intento, exit 0** (no aplicó CA-18.6); la BD de producción `sistema_propiedad` **no se tocó** (verificada después: 5 tablas, **0 filas**).
  - **Método de verificación CA-18.2:** script temporal **fuera del repo** (`%TEMP%\opencode\t4-integrity.mjs`) que conecta a ambas BDs (local por `.env.local` en solo lectura; nube con credenciales del script temporal de T1 — **`.env.local` no se modificó**) y compara `SELECT *` completo por tabla ordenado por PK, con claves normalizadas (independiente del orden de columnas).
  - **Resultado tabla por tabla (local vs prueba):**

    | Tabla | Filas local | Filas prueba | Filas distintas | Estado |
    |---|---|---|---|---|
    | `apartamento` | 2 | 2 | 0 | OK |
    | `persona` | 4 | 4 | 0 | OK |
    | `cuotas` | 58 | 58 | 0 | OK |
    | `pagos` | 40 | 40 | 0 | OK |
    | `pagos_adicionales` | 9 | 9 | 0 | OK |

    - **`persona.pin_hash`: byte a byte idéntico** en las 4 personas ✓
    - **`apartamento`:** `link_consignacion` igual (1738900000239 / 1738900000654), `numeroInmueble` igual (01-1116 / 02-1116), `Valor_apartamento`/`cuota_inicial` iguales ✓
    - **`cuotas`/`pagos`/`pagos_adicionales`:** todas las columnas de todas las filas iguales ✓
  - **Verificación:** `pnpm test` **100/100**; `git status` sin volcados ni secrets (el dump queda ignorado por `.gitignore:44 /backups/`); **cero cambios de código**.
- **T5 — Ventana de corte (cerrada el 08-dic-2026) — datos reales en producción (CA-18.5/18.6):**
  - **Ventana: inicio 19:17:42 → fin 19:19:29 = 2 min** (objetivo "minutos" cumplido). Usuario avisado de no editar durante toda la ventana (confirmado).
  - **(1) Volcado de corte:** `mysqldump --single-transaction --add-drop-table --set-gtid-purged=OFF` → `backups/sistema_propiedad_T5-corte_2026-12-08.sql` (13.295 bytes, gitignored).
  - **(2) Carga en producción** (`sistema_propiedad`, que estaba limpia con 0 filas): `mysql.exe --ssl-mode=REQUIRED` → **exit 0 al PRIMER intento** → **CA-18.6 no aplicó** (0 reintentos; nunca hubo datos parciales).
  - **(3) CA-18.2 local vs producción (método de T4, script temporal `%TEMP%\opencode\t5-integrity.mjs`, `SELECT *` por PK con claves normalizadas):**

    | Tabla | Local | Producción | Filas distintas |
    |---|---|---|---|
    | `apartamento` | 2 | 2 | 0 |
    | `persona` | 4 | 4 | 0 |
    | `cuotas` | 58 | 58 | 0 |
    | `pagos` | 40 | 40 | 0 |
    | `pagos_adicionales` | 9 | 9 | 0 |

    `pin_hash` **byte a byte idéntico** (4/4) ✓ · `link_consignacion` iguales (1738900000239/1738900000654) ✓ · `numeroInmueble` iguales (01-1116/02-1116) ✓ · valores de `apartamento` iguales ✓ → **0 diferencias en total**.
  - **(4) Último volcado (`T5-final`) vs corte:** SHA256 del contenido (excluida solo la línea de timestamp `-- Dump completed on`) **idéntico** → **NO-OP anotado**: nadie editó en la ventana, no hubo nada que recargar (CA-18.5 lo prevé).
  - **(5) Cierre:** `pnpm test` 100/100; `git status` sin volcados ni secrets; **cero código**; `.env.local` no se tocó. La **BD local queda como respaldo/copia de seguridad**; la de producción es la operativa (Workbench → T9).
- **T6 — E2E completo en Vercel + medición del despertar (cerrada el 09-dic-2026) — RF-23 (CA-23.2–23.4), RF-20 (CA-20.3/20.6), RF-17 (CA-17.5):**
  - **URL oficial: `https://apartment-management-gray.vercel.app`** — la de la Etapa 1 (`apartment-management.vercel.app`) servía una **app CRA ajena** (el primer intento de T6 se paró en el paso 0); el usuario confirmó la nueva. **Paso 0:** anónimo sin sesión de Vercel → 200 con `<title>` "Control de Cuota Inicial — Elemental App IA" y "Proyecto Elemental" → es nuestra app y es pública (sin redirect a `vercel.com/login`).
  - **CA-23.2:** login PIN 7452 (Nelson) → redirect `/` ✓; **sin sesión → `/login`** (meta refresh `content="1;url=/login"` emitido por el servidor + navegación del navegador) ✓; logout → `/login` ✓; dashboard con datos reales: **Torre 1 — cuota inicial $111.349.999, pendiente $22.666.440**, próximo pago **$3.238.065** (Maria Cecilia Mican, 20 dic 2026); Torre 2 — $108.150.000 / $37.152.000 ($3.933.000, Nelson, 20 dic); avance general **42/58 = 72,75%** ✓; `/apartment/101` → breadcrumb "Dashboard › **Torre 1**", columna **Responsable**, resalte "**Próxima**" (#25), href `https://checkout.wompi.co/l/GBaXvR?apto=**1738900000239**&inmueble=01-1116` = `link_consignacion` de la BD ✓; `/apartment/202` → "Dashboard › **Torre 2**", href `?apto=**1738900000654**&inmueble=02-1116`, "Próxima" #19 ✓.
  - **CA-23.3:** `Set-Cookie: session=…; Path=/; Max-Age=2592000; **Secure**; HttpOnly; SameSite=lax` ✓; la sesión **persiste tras recargar** (navegador y `curl` autenticado → 200 con datos) ✓; **móvil 360 px** (emulación `360x667x2,mobile,touch`): `scrollWidth` = **360** en `/`, `/apartment/101` y `/apartment/202` → **0 px de desborde horizontal**; la tabla usa scroll interno (`overflow-x-auto`) ✓; consola del navegador **sin errores**.
  - **Medición obligatoria del despertar (caso límite 10):** tras **>12 min sin ninguna consulta**, primer acceso autenticado → **TTFB 0,359 s / total 3,250 s** (200, datos completos); segunda ruta medida en frío 3,065 s; contraste **caliente 0,66–0,69 s** (60 peticiones). El TTFB bajo es el **shell prerenderado en CDN** (`X-Nextjs-Prerender: 1` + `X-Vercel-Cache: HIT`); el total incluye función en frío + conexión TLS a TiDB + consultas. **Límite oficial de funciones de Vercel** (Hobby, Fluid compute — `vercel.com/docs/functions/configuring-functions/duration`): **300 s (5 min)** → la medición usa ~1,1 % del límite → **no se reevalúa la mitigación** (decisión 14; RF-11 no aplica por tiempo).
  - **Caché revisado (sin fuga):** el HIT es solo el shell estático; los datos y la cabecera de usuario (Salir + nombre) se sirven **por request** — con cookie inválida llega el shell de login **sin datos** (33 KB vs 84 KB) → ninguna sesión recibe contenido de otra.
  - **CA-19.4 (pool):** uso continuado ≈25 min (login ×2 + logout en navegador, 5 rondas de navegación y **60 peticiones HTTP** en 20 vueltas de `/`, `/apartment/101`, `/apartment/202`) → **0 fallos**, sin `PoolAcquireTimeout` / "Too many connections" → **T7 no hace falta** (`connectionLimit: 5` se queda; TiDB permite 400).
  - **CA-23.4 (RF-11):** componente `components/apartment/data-error.tsx` ("No se pudieron cargar los datos" con reintento) **presente en código**; el **drill en vivo no se simuló** (exigiría romper la BD de producción o el código — prohibido en T6); en las 70+ peticiones del E2E **nunca hubo datos vacíos** ni RF-11 (la BD respondió siempre).
  - **CA-20.6:** rate limit de login **por instancia** (estado efímero en serverless) — limitación aceptada y documentada, sin store externo (sin cambios).
  - **Verificación:** `pnpm test` **100/100**; **cero código** (SQL intacto → CA-17.5; build/lint sin tocar: sin cambios y para no chocar con `next start` de la Ruta A); scripts E2E y cookie de sesión **solo en `%TEMP%\opencode\`** (CA-18.3/18.4: nada en el repo); `git status` sin volcados ni secrets; Ruta A (puerto 3000) intacta.
- **T7 — Ajuste de pool (cerrada el 09-dic-2026 como NO NECESARIA) — RF-19 (CA-19.4):**
  - El E2E de T6 aguantó **≈25 min de uso continuado y 60 peticiones HTTP** (más el navegador) **sin un solo error** de pool (`PoolAcquireTimeout` / "Too many connections") con el **`connectionLimit: 5` actual**; TiDB Cloud Starter permite **400 conexiones concurrentes** (T1) → el valor se **mantiene**.
  - **Cero cambios de código** (condición de "solo si": no se superó el límite del host ni hubo errores en T6) → CA-19.4 queda cubierto por la verificación de T6; sin push propio, sin re-E2E y sin el protocolo del caso límite 9 (no hubo build que ejecutar).
- **T8 — Script de respaldo manual (cerrada el 09-dic-2026) — RF-21 (CA-21.5):**
  - **`scripts/backup.mts` (nuevo):** cero dependencias npm nuevas (RNF-14) — solo Node/std (`fs`, `path`, `child_process`) + el `mysqldump` ya instalado (`C:\Program Files\MySQL\MySQL Server 8.0\bin`, localizado por PATH con fallback). Lee `.env.local` con el mismo parser que `set-pins.mts`; vuelca a `backups/<bd>_<fecha-hora>.sql` (gitignored) escribiendo primero un `.tmp` y renombrando **solo si el exit code es 0** (nunca queda un volcado parcial); la contraseña viaja por `MYSQL_PWD` en el entorno del hijo (nunca en argv ni en logs); imprime host/BD destino y **avisa si el destino es local** (la producción es la nube).
  - **Mecanismo "verificar al implementar" (CA-21.5):** `mysqldump` **sí funciona contra TiDB con TLS** (`--ssl-mode=REQUIRED`, certs Let's Encrypt sin CA extra), pero **`--single-transaction` falla contra TiDB** → error 1305 `SAVEPOINT sp does not exist` (verificado en vivo). Por eso los flags son condicionales al host: **nube** → `--skip-lock-tables --skip-add-locks --ssl-mode=REQUIRED` (sin single-transaction; la BD de 13 KB es pequeña, cada SELECT es su snapshot); **local** → `--single-transaction` (método probado en T4/T5). Base: `--add-drop-table --set-gtid-purged=OFF`.
  - **Prueba única a mano contra la nube (CA-21.5):** `.env.local` apuntó a TiDB solo durante la prueba → `node scripts/backup.mts` → **`backups/sistema_propiedad_2026-12-09_10-52-29.sql` (13.626 bytes)** con las 5 tablas (`apartamento` 2 · `persona` 4 · `cuotas` 58 · `pagos` 40 · `pagos_adicionales` 9 = conteos de producción, footer "Dump completed"); `git status` **sin volcados** (`.gitignore:44 /backups/`); `.env.local` **revertido byte a byte** (SHA256 idéntico al previo, CA-21.4).
  - **Decisión no prevista en el plan:** el script vuelca la BD que diga `.env.local` (única fuente de credenciales sin secrets en git) — para respaldar la nube se usa el patrón temporal CA-21.4 (respaldo del archivo + revertir), documentado en la cabecera del script; el aviso de host evita confundir local con producción. La línea de uso en `README.md` queda para **T10** (ya la tiene asignada).
  - **Verificación:** `pnpm test` **100/100** · `pnpm lint` **0 errores** (18 warnings preexistentes, 0 de `backup.mts`) · `pnpm build` **OK**; sin dependencias nuevas; `git status` solo `?? scripts/backup.mts`; el puerto 3000 **ya estaba caído al entrar** → no hubo que matar nada ni re-levar (no se levantó: fuera del alcance de T8).
- **T9 — Workbench confirmado (cerrada el 09-dic-2026) — RF-21 (CA-21.7):** el usuario **confirma explícitamente** que Workbench (escritorio) lee la BD de la nube con los datos de producción → CA-21.7 en verde. Registrado en `MEMORY.md` con T10.
- **T10 — Retiro de la Ruta A y cierre (cerrada el 09-dic-2026) — RF-22 (CA-22.1/22.2), RF-23 (CA-23.1), RNF-12, RNF-15:**
  - **(a) Funnel retirado (CA-22.1):** al entrar, el funnel **estaba activo** (`tailscale status` mostraba "# Funnel on" y `funnel status --json` el handler `Proxy: http://127.0.0.1:3000` en `desktop-vt0tpeg.tail3c231e.ts.net:443`). `tailscale funnel stop` **no existe** en el CLI instalado (el help real solo ofrece `status`/`reset`) → ejecutado **`tailscale funnel reset`** → `funnel status --json` = `{}`, sin "# Funnel on" y la URL pública **ya no responde** ("No es posible conectar con el servidor remoto") → **Vercel es la única URL pública**. Decisión no prevista: el plan/CA-22.1 citaba `tailscale funnel stop`; el subcomando real es `reset` (anotado en `MEMORY.md` para el plan B).
  - **(b) Tarea programada `ElementalApp-Publica`: no existía** — verificado con `schtasks /query /tn ElementalApp-Publica` (ERROR: "no puede encontrar el archivo") y con `Get-ScheduledTask` → coherente con el retiro en A4; **nada que desinstalar**, solo se retiró la referencia obsoleta que el README aún citaba (`Start-ScheduledTask`, `Register-ScheduledTask`, `scripts/start-public.ps1` — archivo ya borrado en A4).
  - **(c) README reescrito:** Vercel (`https://apartment-management-gray.vercel.app`) como **única URL pública** con deploy automático push→`master`, BD TiDB con env vars en Vercel, Workbench contra la nube; nota de **`scripts/backup.mts`** (respaldo manual a petición; para la nube, patrón `.env.local` temporal **CA-21.4** + revertir byte a byte) y contingencia CA-21.6 (restaurar cambiando solo env var); **Ruta A como plan B** con pasos de reactivación y `tailscale funnel reset` para detenerla (los comandos dejan de ser operación vigente — CA-22.1); tabla de fallos depurada (sin la tarea ni `start-public.ps1`).
  - **(d) MEMORY consolidado (≤50 líneas):** estado final (producción = nube, Workbench confirmado), límites (TiDB: 5 GiB/400 conexiones/TLS 4000/cuota RU; Vercel: 300 s), medición del despertar (TTFB 0,359 s / total 3,250 s), **CA-20.6** (rate limit por instancia aceptado) y **CA-21.6** (contingencia de host); Ruta A pasa a plan B; eliminado lo operativo obsoleto (arranque por tarea, `elemental-start.log`, instrucciones de funnel como operación activa).
  - **(e) Verificación final (CA-23.1):** `pnpm test` **100/100** · `pnpm build` **OK** · `pnpm lint` **0 errores**; `git status` **sin secrets ni volcados** (RNF-12); **cero cambios de código** de app (RNF-15); protocolo caso límite 9: al retirar la Ruta A **no hay producción local que re-levar** tras el build final (el puerto 3000 seguía caído; no se levantó nada).

**Cierre de la spec 003 (09-dic-2026):** 10/10 tareas en 3 etapas; **7/7 RF cubiertos** (RF-17..RF-23); CA-21.5/21.7/22.1/22.2/23.1 en verde. Migración completa: datos reales en TiDB Cloud, Vercel única URL pública, respaldo manual probado, Workbench confirmado, Ruta A retirada y documentada como plan B, límites y mediciones consolidados en este §7 y en `MEMORY.md`.

---

**Nota de implementación:** calificación total de cada etapa: Etapa 1 ≈ 4/10 (3 tareas, máx. T3) · Etapa 2 ≈ 6/10 en conjunto → descompuesta en 4 tareas (máx. T5 = 5) · Etapa 3 ≈ 3/10 (3 tareas). **Ninguna tarea llega a 10.**

**RF cubiertos:** 17, 18, 19, 20, 21, 22, 23 (7/7).
