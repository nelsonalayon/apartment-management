# Spec 003 — Alojar el sitio y la base de datos en la nube

**Estado: listo para aprobación del usuario**

## Contexto y objetivo

Hoy la app depende del PC del usuario: `pnpm start` + Tailscale Funnel (Ruta A) publica la URL `https://desktop-vt0tpeg.tail3c231e.ts.net`, y MySQL 80 corre en el mismo PC con el esquema `sistema_propiedad` (datos hasta oct-2026: 2 apartamentos, 4 usuarios con PINs scrypt en `persona.pin_hash`, cuotas, pagos, pagos adicionales, `apartamento.link_consignacion`). Mientras el PC esté apagado, Tailscale atorado o el servicio MySQL caído, la app pública no funciona (incidentes y diagnósticos registrados en `MEMORY.md`).

**Objetivo:** publicar el sitio en la nube y mover la base de datos MySQL a un alojamiento gratuito en la nube, de modo que el PC deje de ser imprescindible para consultar la app. Esta spec solo especifica; no se escribe código (plan y tasks vendrán tras la aprobación).

**Decisiones ya confirmadas con el usuario:**
1. **Alcance completo: web + base de datos** en la nube (el PC deja de tener que estar encendido).
2. **Sitio en Vercel**; **BD en un alojamiento gratuito** (la BD es pequeña y tendrá pocas consultas).
3. **Host MySQL: elige el implementador al implementar**, tras verificar los límites en vivo de los candidatos (CA-17.1); el sleep por inactividad (primera consulta con unos segundos de latencia) se acepta como condición.
4. **Workbench apunta directamente a la BD de la nube** tras migrar (cambios de producción al instante; sin re-volcado local→nube); la BD local queda como respaldo/copia de seguridad y para desarrollo aislado si hiciera falta.
5. **Ruta A (Tailscale Funnel) retirada como operación activa:** Vercel es la única URL pública; queda en README como plan B/respaldo.
6. **Despliegue en Vercel automático con Git:** push a la rama principal (`master`) = deploy; las verificaciones locales (test, lint, build) siguen obligatorias antes de pushear.
7. **Corte de migración con ventana:** no se edita durante la migración; secuencia volcado → carga en nube → verificar → **último volcado de lo cambiado en local, cargado también en la nube, justo antes de cambiar Workbench** (nada se pierde; minutos sin editar).
8. **Respaldo:** además del snapshot del día de la migración, **script de respaldo manual en el repo** (p. ej. `scripts/backup.mts`) que vuelca la BD de la nube a `/backups/` (gitignored) cuando el usuario lo pida; **sin automatizar**.
9. **Caída/suspensión del host gratuito:** **restaurar el volcado en otro host gratuito** y cambiar solo la env var de Vercel; la web sigue en Vercel sin tocar código (si fuera necesario tocar `data/db.ts`, aplica la regla 1). La Ruta A **no se revive** para esto.
10. **Rate limit de login:** se **acepta el límite por instancia** (estado efímero en funciones serverless) como limitación documentada del MVP privado (4 usuarios, PINs scrypt); **no** se hará efectivo con store externo.
11. **"MySQL real" reformulado:** basta con que funcione con `mysql2` y nuestro SQL **sin cambios, verificado con tests + E2E**; un compatible (p. ej. TiDB) sirve si supera esa verificación.
12. **Cuenta Vercel: ya la tiene el usuario** (se avisa si no está vinculada a GitHub); la importación del repo y las env vars se harán con su cuenta durante la implementación.

## Usuarios

Los mismos 4 usuarios con PIN (specs 001/002): el acceso no cambia, los mismos PINs siguen valiendo porque los hashes scrypt viajan con el volcado. Se añade el rol de responsable/desarrollador (una sola persona) que despliega y opera.

## Historias de usuario

- **HU-11:** Como usuario, quiero abrir el dashboard o la página de un apartamento desde cualquier dispositivo sin que el PC esté encendido, para consultar los pagos cuando quiera.
- **HU-12:** Como usuario, quiero que el login con PIN siga funcionando igual en la dirección nueva, para no cambiar de costumbres.
- **HU-13:** Como responsable, quiero que todos los datos (apartamentos, usuarios, PINs, cuotas, pagos, extras, links de consignación) lleguen idénticos a la nube, para no perder ni corromper nada.
- **HU-14:** Como responsable, quiero que la web y la BD en la nube cuesten $0 al mes en el día a día, porque la base es pequeña y tiene pocas consultas.

## Requisitos funcionales

**RF-17 — Elección del alojamiento MySQL gratuito**
- CA-17.1 (evento): Antes de migrar se evaluarán los candidatos de alojamiento gratuito con estos criterios fijados con el usuario: (a) **compatibilidad con la app** — debe funcionar con `mysql2` y nuestro SQL **sin cambios, verificado con tests + E2E** (CA-17.5); un motor compatible con MySQL (p. ej. TiDB) sirve si supera esa verificación — la app no depende de "MySQL real" sino de que nuestras consultas funcionen tal cual; (b) plan gratuito estable para una BD pequeña (unos pocos MB y una decena de consultas por visita); (c) límites de almacenamiento, conexiones simultáneas y eventual suspensión por inactividad ("sleep") **aceptables** para ese uso — el sleep se acepta explícitamente (primera consulta tras el reposo con unos segundos de latencia; ver caso límite 10); (d) si exige TLS, usuario o permisos específicos; (e) **sin tarjeta de crédito**.
- CA-17.2 (estado): **La elección concreta la hará el implementador al implementar**, delegada por el usuario, tras **verificar los límites en vivo** de los candidatos (TiDB Cloud compatible con MySQL, Aiven, db4free, Filess, Alwaysdata, y los demás que se revisen). Candidatos a revisar también: PlanetScale (verificar si aún ofrece plan gratis), Railway, Clever Cloud. De la evaluación saldrá un único host elegido y **la elección concreta con los límites verificados se documentarán al implementar**; no se afirma ningún límite sin comprobarlo en vivo (los límites no se pudieron verificar en vivo al redactar esta spec).
- CA-17.3 (no deseado): Google Cloud SQL y AWS RDS se descartan de entrada (no suelen tener plan gratuito; re-verificar al implementar si algún otro candidato se cae por límites).
- CA-17.4 (evento): Si el host elegido exige TLS, la conexión de la app lo habilitará siguiendo su documentación, sin tocar las consultas.
- CA-17.5 (estado): **Verificación de compatibilidad** del host elegido: `pnpm test` en verde y E2E de CA-23.2 completándose **sin ningún cambio en el SQL de `data/db.ts`** (si hiciera falta cambiar las consultas, el candidato queda descartado).

**RF-18 — Migración de los datos**
- CA-18.1 (evento): Se generará un volcado (esquema + datos) de `sistema_propiedad` desde la BD local y se cargará en el host elegido, con las mismas tablas que hoy lee `data/db.ts` (`apartamento`, `persona`, `cuotas`, `pagos`, `pagos_adicionales`; verificar los nombres reales con `scripts/db-diagnostic.mjs` antes del volcado).
- CA-18.2 (estado): Después de la carga se verificará la integridad: mismo número de filas por tabla; hashes de `persona.pin_hash` idénticos byte a byte; mismos valores de `apartamento` incluyendo `link_consignacion` y `numeroInmueble`; mismas cuotas, pagos y extras.
- CA-18.3 (no deseado): El volcado (contiene PINs hasheados y datos reales) **no quedará nunca en git**: se guardará en la carpeta `/backups/` (ya gitignored) o en una carpeta temporal fuera del repo; verificación: `git status` sin archivos sensibles (constitución 5).
- CA-18.4 (no deseado): Ningún secret (credenciales de BD, `SESSION_SECRET`, PINs) se subirá al repo ni a la documentación.
- CA-18.5 (evento): La migración se hará en una **ventana de corte** (confirmada con el usuario): **no se edita durante la migración**; secuencia = volcado → carga en la nube → verificar integridad (CA-18.2) → **último volcado de lo cambiado en local → cargarlo también en la nube → cambiar Workbench**. Si la ventana de "no editar" se respeta, ese último volcado llegará **vacío (no-op)**; si hubo alguna edición, al cargarlo **nada se pierde**. Duración objetivo: minutos.
- CA-18.6 (no deseado): Si la carga en el host destino **falla a mitad**, no se sigue cargando sobre datos parciales: se dejará el host destino limpio (esquema vacío o eliminado) y se reintentará la carga completa desde el volcado, repitiendo CA-18.2.

**RF-19 — Configuración de conexión**
- CA-19.1 (ubicuo): La conexión se configurará por variables de entorno: en desarrollo en `.env.local` (como hoy) y en producción en las variables del entorno de Vercel; el mismo código de `data/db.ts` servirá para ambos entornos (regla 1 de AGENTS.md: si cambia la BD, se reemplaza solo esa capa).
- CA-19.2 (estado): En producción estarán definidas todas las variables que la app hoy lee (host, puerto, usuario, contraseña, base — o las que resulten de la configuración elegida) **y** `SESSION_SECRET`.
- CA-19.3 (no deseado): Si falta alguna variable en producción, el sistema fallará con un error claro en runtime (como hoy con `SESSION_SECRET`) y nunca con datos inventados ni apuntando a la BD local.
- CA-19.4 (no deseado): El pool de conexiones **respetará el límite de conexiones del host elegido**: el implementador ajustará `connectionLimit` (hoy `5` en `data/db.ts`) al límite real del host — ajuste legítimo de la única capa de datos bajo la regla 1 de AGENTS.md. **Verificación:** el E2E de CA-23.2 completará todas sus consultas sin errores de conexión (timeout de pool / `PoolAcquireTimeout` / "Too many connections") durante un uso continuado de varios minutos.

**RF-20 — Despliegue en Vercel**
- CA-20.1 (evento): El sitio se desplegará desde el repositorio remoto existente (`github.com/nelsonalayon/apartment-management.git`) como proyecto en Vercel, con el build estándar del proyecto (`pnpm build`) y sin comandos personalizados. **Cuenta Vercel:** ya existente y **en posesión del usuario** (confirmada — se avisa durante la implementación si no está vinculada a GitHub); la importación del repo y las env vars se harán con esa cuenta. **El despliegue será automático con Git:** un push a la rama principal (`master`) despliega (confirmado con el usuario); antes de cada push son obligatorias las verificaciones locales (`pnpm test`, `pnpm lint`, `pnpm build` — CA-23.1).
- CA-20.2 (ubicuo): El build de producción **no consultará la base de datos** (hoy se cumple: los datos se leen solo en runtime); cualquier cambio que lo rompa se rechaza antes de publicar.
- CA-20.3 (ubicuo): El login funcionará en HTTPS con la cookie de sesión `Secure` (hoy ya se activa con `NODE_ENV === "production"`), `httpOnly` y `SameSite=Lax`, sin cambios visibles para el usuario; el dominio gratuito `*.vercel.app` no exige cambios en el login (revisado `lib/session.ts`: no hace falta tocarlo).
- CA-20.4 (estado): `allowedDevOrigins` de `next.config.ts` es configuración solo de `next dev` y no afecta al despliegue; se conserva sin cambios (alternativa descartada: borrarlo y perder la verificación por túnel en dev).
- CA-20.5 (estado): La versión de Node usada en Vercel será compatible con Next 16 (verificar la mínima soportada al implementar).
- CA-20.6 (estado): **Rate limit de login en el entorno serverless:** el bloqueo de intentos fallidos (5 fallos/usuario = 5 min, estado en memoria) es **por instancia**; en Vercel ese estado es efímero y **no hará efecto entre invocaciones distintas**. Limitación **aceptada por el usuario** y documentada como propia de este MVP privado (4 usuarios, PINs con hash scrypt, errores genéricos); **no se implementará store externo** para reforzarla (decisión confirmada 10 y decisión de diseño 11).

**RF-21 — Modelo de datos: producción, desarrollo y Workbench**
- CA-21.1 (estado): Tras la migración habrá dos entornos: **producción** = BD en la nube (la que sirve a Vercel y contra la que trabaja Workbench); la **BD local** quedará como respaldo/copia de seguridad y como entorno de desarrollo aislado si hiciera falta (`pnpm dev`), sin ser la de operación diaria.
- CA-21.2 (no deseado): `pnpm test` no requerirá ninguna base de datos: los tests mockean `mysql2` (`data/db.test.ts`) y usan fixtures — verificado hoy y se mantiene.
- CA-21.3 (evento): **Workbench apuntará directamente a la BD de la nube** una vez migrada (confirmado con el usuario): los cambios hechos allí son los de producción al instante; **no habrá re-volcado local→nube** en el día a día.
- CA-21.4 (ubicuo): **Scripts existentes:** `scripts/db-diagnostic.mjs` y `scripts/set-pins.mts` leen **solo** `.env.local` → por defecto apuntan a la **BD local** (respaldo/desarrollo). Para hablar con la nube se **cambia temporalmente la URL en `.env.local`** y se **revierte inmediatamente al terminar** (sin flags en los scripts ni archivos `.env.cloud`). **Advertencia:** si se olvida el revertido, `pnpm dev` y los scripts hablarían con la **nube** creyendo que es local — se detecta revisando `.env.local` (el host ya no es el local) o porque el desarrollo refleja al instante los cambios hechos en la nube; antes de correr `set-pins`, comprobar siempre **a qué BD apunta `.env.local`** (nunca regenerar PINs en la BD equivocada).
- CA-21.5 (evento): Además del snapshot del día de la migración, habrá un **script de respaldo manual en el repo** (p. ej. `scripts/backup.mts`) que vuelca la BD de la **nube** a `/backups/` (gitignored) **cuando el usuario lo pida**; **sin automatizar** (no hay cron ni tareas programadas). Verificación: el script se ejecuta una vez a mano y el volcado resultante no aparece en `git status`.
- CA-21.6 (evento): Si el host gratuito **cae o suspende** la BD de producción de forma definitiva, la contingencia es **restaurar el volcado en otro host gratuito** cambiando **solo la variable de entorno** de Vercel; **verificar al implementar si Vercel aplica el cambio de env var sin redeploy — si lo exige, añadir ese paso** (si el cambio tocara `data/db.ts`, aplica la regla 1); **la Ruta A no se revive** para esto (decisión 9).
- CA-21.7 (estado): **Verificación del cambio de Workbench:** al cerrar la tarea, el usuario confirmará que Workbench, apuntando a la BD de la nube, muestra los datos de producción (alternativa: verificación por script que conecta a la nube y lista las filas clave).

**RF-22 — Retiro de la Ruta A (Tailscale Funnel)**
- CA-22.1 (estado): **Retirada confirmada con el usuario:** una vez verificado el despliegue en Vercel, la Ruta A dejará de ser la operación activa y **Vercel será la única URL pública**; la retirada operativa incluirá: (a) actualizar README y MEMORY dejando la Ruta A documentada como plan B/respaldo, (b) **parar y retirar los comandos de funnel** que el README describe (`tailscale funnel 3000` y `tailscale funnel stop`) y (c) **retirar la tarea programada `ElementalApp-Publica`** que el README cita para el arranque (verificar su existencia antes: `MEMORY.md` indica que ya se desinstaló en A4, pero el README aún la referencia). No quedará nada de la Ruta A como operación vigente.
- CA-22.2 (no deseado): Retirar la Ruta A no romperá el desarrollo local: `pnpm dev`, `pnpm build`, `pnpm start` y `http://localhost:3000` seguirán funcionando igual.

**RF-23 — Verificación del despliegue**
- CA-23.1 (evento): Al cerrar la tarea, `pnpm test` (100+ tests), `pnpm build` y `pnpm lint` estarán en verde.
- CA-23.2 (evento): Verificación E2E contra la URL de Vercel: login con PIN, dashboard, `/apartment/101` y `/apartment/202` con su link de consignación (href = valor de `link_consignacion`), logout; sin sesión → login. **Obligatorio en la primera pasada E2E tras la migración:** medir y anotar el tiempo de **un acceso tras un periodo de inactividad** (despertar de la BD) para compararlo con el tiempo máximo de ejecución (caso límite 10); la mitigación solo se reevalúa si esa medición lo exige.
- CA-23.3 (estado): La cookie `Secure` funcionará en HTTPS (la sesión persiste tras recargar) y se comprobará la vista móvil de 360 px sin scroll horizontal.
- CA-23.4 (no deseado): Si la BD remota no responde desde Vercel, se mostrará el RF-11 existente ("No se pudieron cargar los datos" con reintento manual), nunca datos vacíos ni inventados.

## Requisitos no funcionales

- **RNF-12 — Seguridad:** secrets solo en entornos (`.env.local` y Vercel), volcados fuera de git, PINs hasheados tal cual (constitución 5); ningún secret ni PIN en esta spec ni en la documentación.
- **RNF-13 — Costo:** costo mensual total (web + BD) = $0 con los planes gratuitos elegidos; si algún límite obliga a pagar, se vuelve al usuario antes de avanzar. La estrategia de respaldo (snapshot de migración + script manual, CA-21.5) y la contingencia de host (CA-21.6) mantienen este costo en $0 — sin servicios de pago ni automatización de pago.
- **RNF-14 — Dependencias:** sin dependencias nuevas sin justificar (constitución 1); `mysql2` ya cumple; si para desplegar se necesita la CLI de Vercel, proponerla antes de instalarla.
- **RNF-15 — Sin cambios funcionales:** la interfaz, los cálculos y los textos no cambian; solo cambian de dónde vienen los datos y dónde se sirve la app (reglas 1 y 7 de AGENTS.md). **Excepción documentada:** el rate limit de login deja de ser efectivo entre instancias en Vercel — limitación aceptada y documentada, sin store externo (CA-20.6).
- **RNF-16 — Idioma:** textos visibles y documentación en español, identificadores y nombres de archivo en inglés (constitución 6).

## Casos límite

1. **Host gratuito que suspende la BD por inactividad** → la primera consulta tras el reposo puede tardar unos segundos; condición **aceptada por el usuario** (CA-17.1); si finalmente responde no es error RF-11 (el reintento manual ya existe).
2. **Falta `SESSION_SECRET` o variables de BD en Vercel** → error claro en runtime, sin datos inventados (CA-19.3).
3. **Volcado con datos sensibles** → siempre en carpeta gitignored/temporal; `git status` limpio (CA-18.3).
4. **Sesión iniciada en local no vale en Vercel** si `SESSION_SECRET` difiere → el usuario vuelve a entrar con su PIN (aceptable).
5. **PINs tras la migración** → los hashes scrypt son independientes del host: los mismos PINs deben funcionar (CA-18.2).
6. **Build en Vercel sin BD disponible** → debe pasar (CA-20.2); si algo introduce una lectura de BD en build, no se publica.
7. **Límite de conexiones del host agotado** → RF-11 "todo o nada" de spec 001: nunca datos parciales.
8. **Ruta A apagada con Vercel operativa** → la consulta sigue funcionando sin encender el PC.
9. **`pnpm build` local de verificación (CA-23.1) chocando con `next start` de la Ruta A** → riesgo operativo conocido (MEMORY "Errores a evitar": matar el puerto 3000 antes del build y **re-levar el servidor después** si la Ruta A sigue activa, o el sitio local queda caído).
10. **Despertar del sleep + consulta que supera el tiempo máximo de ejecución de la función de Vercel** → la página mostrará RF-11 ("No se pudieron cargar los datos" con reintento manual), nunca datos inventados; se medirá **obligatoriamente en la primera pasada E2E** (CA-23.2) y, si el tiempo anotado excede el timeout, se reevaluará la mitigación (decisión de diseño 14).
11. **Carga de migración fallida a mitad** → host destino limpio + reintento completo desde el volcado (CA-18.6); nunca datos parciales en producción.

## Fuera de alcance (esta spec)

- Cambios funcionales del dashboard o de las páginas (specs 001/002).
- API REST, notificaciones, exportaciones, formularios de pago (regla 7 de AGENTS.md).
- Cambiar la BD a Postgres **u otro motor no compatible con mysql2**; la compatibilidad se juzga por CA-17.1/CA-17.5 (un motor compatible con MySQL que supere tests + E2E **sí está en alcance**).
- Dominio propio (`*.com` / `*.co`) — solo como mejora futura.
- Escritura de datos desde la app (la app sigue siendo de solo lectura; el editor sigue fuera).

## Criterios de finalización

- Spec aprobada en revisión QA (todas las dudas ya resueltas con el usuario — ver más abajo).
- Host MySQL gratuito elegido y con sus **límites verificados en vivo** al implementar (CA-17.2), superando la verificación de compatibilidad sin tocar el SQL (CA-17.5).
- Migración completada en ventana de corte sin pérdida de datos (CA-18.5, CA-18.6), datos idénticos verificados (CA-18.2) y `git status` sin archivos sensibles.
- Respaldo manual probado (CA-21.5) y contingencia de host documentada (CA-21.6); Workbench confirmado contra la nube (CA-21.7).
- Despliegue en Vercel operativo: E2E de CA-23.2 y CA-23.3 en verde (incluido móvil 360, login HTTPS y la **medición obligatoria del despertar** de la BD — CA-23.2, caso límite 10).
- Limitación del rate limit por instancia documentada (CA-20.6).
- `pnpm test`, `pnpm build` y `pnpm lint` en verde (CA-23.1).
- README y MEMORY.md actualizados con la nueva URL, la operación vigente y la Ruta A como plan B (incluida la retirada de funnel y de la tarea programada — CA-22.1); MEMORY.md actualizado al cerrar la tarea.

## Decisiones de diseño

1. **Vercel + BD gratuita separada:** sitio en Vercel, BD en un host MySQL gratuito (confirmado con el usuario). No se usan alternativas serverless tipo Postgres porque la app es MySQL con SQL concreto (CA-17.1).
2. **`data/db.ts` sigue siendo la única capa:** env vars, TLS y ajustes de pool viven ahí; componentes y `lib/` no cambian (regla 1 de AGENTS.md).
3. **Dos entornos, operación en la nube:** producción = BD en la nube (Workbench apunta ahí — CA-21.3); la BD local queda como respaldo/copia de seguridad y desarrollo aislado sin romper `pnpm dev` ni los tests (CA-21.1/21.2). Alternativa descartada: seguir editando en local y re-volcando a la nube (duplicaba el flujo y dejaba producción desfasada).
4. **Ruta A retirada como operación activa (confirmada):** Vercel es la única URL pública; README/MEMORY la dejan documentada como plan B/respaldo — CA-22.1. Alternativa descartada: mantenerla activa en paralelo (dos URLs y dos operaciones que mantener).
5. **Despliegue automático con Git (confirmado):** push a `master` = deploy en Vercel, con test/lint/build locales obligatorios antes de pushear (CA-20.1). Alternativa descartada: despliegue manual con CLI.
6. **`allowedDevOrigins` se conserva** tal cual (solo dev) — CA-20.4; alternativa descartada: eliminarlo.
7. **Volcado en `/backups/`** (ya existe en `.gitignore`) en vez de añadir reglas nuevas de ignorados.
8. **Verificación local sin tocar la operación:** el `pnpm build` de CA-23.1 se hace con el servidor local detenido y se re-levar después si la Ruta A sigue viva (riesgo operativo, caso límite 9).
9. **Ventana de corte (confirmada):** no editar durante la migración; último volcado de lo cambiado en local, **cargado también en la nube**, justo antes de cambiar Workbench — CA-18.5. Alternativa descartada: migrar en caliente sin ventana (riesgo de perder ediciones hechas entre el volcado y el corte).
10. **Respaldo manual + contingencia de host (confirmada):** script `scripts/backup.mts` a petición del usuario (CA-21.5) y, si el host cae, restaurar en otro host gratuito cambiando solo la env var de Vercel (CA-21.6). Alternativa descartada: respaldo automático por cron (automatización innecesaria para este MVP) y revivir la Ruta A como contingencia (la nube es la única URL pública).
11. **Rate limit por instancia aceptado (confirmado):** en funciones efímeras el estado del bloqueo es por instancia; aceptado como limitación documentada del MVP privado — CA-20.6. Alternativa descartada: store externo para el bloqueo (dependencia nueva y servidor propio, fuera del alcance y el costo $0).
12. **Criterio de compatibilidad reformulado (confirmado):** basta con que el host funcione con `mysql2` y nuestro SQL sin cambios, verificado con tests + E2E — CA-17.1/CA-17.5. Alternativa descartada: exigir "MySQL real" (habría excluido compatibles como TiDB que superan la verificación real).
13. **Cuenta Vercel del usuario (confirmada):** la cuenta ya existe y es del usuario; se avisa si no está vinculada a GitHub — CA-20.1. Alternativa descartada: cuenta nueva del implementador (la posesión y el costo quedarían fuera del usuario).
14. **Sleep vs timeout de Vercel:** si el despertar + consulta supera el tiempo máximo de ejecución, se verá RF-11 y **se acepta el fallo intermitente** documentado (caso límite 10); la medición es **obligatoria en la primera pasada E2E** (CA-23.2). Alternativa descartada: warmup/ping automático — añade automatización y dependencia externa para un MVP privado de 4 usuarios con reintento manual ya existente; se reevaluará solo si la medición anotada excede el timeout.

## Dudas abiertas

**Ninguna — todas las dudas fueron resueltas con el usuario.**

*Borrador (4):*
1. ~~Host MySQL final~~ → delegada en el implementador, con criterios fijados en CA-17.1 (sleep aceptado) y elección + límites verificados documentados al implementar (CA-17.2).
2. ~~Workbench tras migrar~~ → apunta directamente a la BD de la nube; local queda como respaldo/desarrollo (CA-21.1/CA-21.3).
3. ~~Ruta A~~ → retirada como operación activa, documentada como plan B en README (CA-22.1).
4. ~~Despliegue en Vercel~~ → automático con Git push a `master`, con verificación local previa (CA-20.1).

*Revisión QA — 6 nuevas dudas resueltas:*
5. ~~Corte de migración~~ → ventana de corte con último volcado antes de cambiar Workbench (CA-18.5).
6. ~~Respaldo~~ → script manual en el repo a petición del usuario, sin automatizar (CA-21.5).
7. ~~Caída del host gratuito~~ → restaurar en otro host cambiando solo la env var de Vercel; Ruta A no se revive (CA-21.6).
8. ~~Rate limit en Vercel~~ → límite por instancia aceptado y documentado, sin store externo (CA-20.6).
9. ~~"MySQL real"~~ → compatibilidad = `mysql2` + SQL sin cambios, verificado con tests + E2E (CA-17.1/CA-17.5).
10. ~~Cuenta Vercel~~ → ya existente y en posesión del usuario (CA-20.1).

*2ª ronda QA — 2 dudas resueltas:*
11. ~~Volcado final del corte~~ → se **carga también en la nube** antes de cambiar Workbench; vacío (no-op) si se respeta la ventana, así no se pierde nada si hubo edición (CA-18.5).
12. ~~Apuntado de scripts a la nube~~ → edición **temporal** de `.env.local` con **revertido inmediato** al terminar, sin flags ni archivos `.env.cloud` (CA-21.4).
