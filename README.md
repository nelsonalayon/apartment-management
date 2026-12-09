# Proyecto Elemental — control de cuota inicial

MVP para controlar el pago de la cuota inicial de dos apartamentos (101 y 202),
con login por PIN para 4 usuarios. Next.js 16 + MySQL (producción en la nube).

**Producción (única URL pública):** <https://apartment-management-gray.vercel.app>

- Despliegue automático: push a `master` → deploy de Vercel (con `pnpm test` + `pnpm lint` + `pnpm build` en verde antes de cada push).
- BD de producción: **TiDB Cloud Starter** (`sistema_propiedad`); credenciales como env vars en el dashboard de Vercel (`SESSION_SECRET` + `DATABASE_HOST/PORT/USER/PASSWORD/NAME`), nunca en git.
- **Workbench** (escritorio) apunta directamente a la BD de la nube (misma conexión que la app; confirmado por el usuario 09-dic-2026).
- Desarrollo local: `http://localhost:3000` con la **BD local** MySQL (`sistema_propiedad` del PC), que queda como respaldo/copia.

## Desarrollo

```bash
pnpm dev      # desarrollo → http://localhost:3000
pnpm test     # tests (Vitest)
pnpm build    # build de producción (matar el puerto 3000 antes)
pnpm lint     # ESLint
pnpm start    # sirve el build de producción
```

Credenciales y `SESSION_SECRET` solo en `.env.local` (nunca en git).

## Respaldos (a petición, sin automatizar)

- `node scripts/backup.mts` vuelca la BD que indique `.env.local` a `backups/` (gitignored, fuera de git).
- Para respaldar la **BD de la nube**: patrón temporal CA-21.4 — respaldar `.env.local`, apuntarlo a TiDB, ejecutar el script y **revertir el archivo byte a byte**; el script imprime el host/BD destino y avisa si el destino es local.
- Si el host de la nube cae: restaurar el volcado en otro host gratuito cambiando **solo la env var** de Vercel (CA-21.6); la Ruta A no se revive para esto.

## Plan B: Ruta A (publicar desde el PC) — RETIRADA

> **Retirada el 09-dic-2026 (spec 003, T10):** funnel de Tailscale parado (`tailscale funnel reset`, verificado: la URL pública ya no responde) y la tarea programada `ElementalApp-Publica` **no existe** (desinstalada en A4). Vercel es la única URL pública. Lo que sigue es **solo para reactivar la Ruta A si hiciera falta**.

1. **Tailscale en estado `Running`:** `& "C:\Program Files\Tailscale\tailscale.exe" status`. (Si está atorado, abre `tailscale-ipn.exe` — ver "Errores a evitar" en `MEMORY.md`.)
2. **Funnel:** `& "C:\Program Files\Tailscale\tailscale.exe" funnel 3000`. Verifica con `tailscale funnel status --json` (en texto dice "No serve config" aunque exista → mirar siempre `--json`).
3. **App:** `pnpm start` → `http://localhost:3000` y <https://desktop-vt0tpeg.tail3c231e.ts.net> (URL estable de la Ruta A).

Para detenerla: matar el puerto 3000 + `& "C:\Program Files\Tailscale\tailscale.exe" funnel reset`.

### Si algo falla
| Síntoma | Qué mirar |
|---|---|
| `EADDRINUSE` al ejecutar `pnpm start` | proceso `node` huérfano en el 3000 → matarlo (comando arriba) |
| "Demasiados intentos fallidos" | bloqueo de seguridad (5 PINs malos = 5 min); esperar o reiniciar el server |
| La URL pública de Vercel no carga | deploy de `master` fallido → revisar logs en el dashboard de Vercel; build local OK ≠ build en Vercel (ver "Errores a evitar" en `MEMORY.md`) |
| MySQL local `Stopped` (desarrollo/respaldo) | servicio `MySQL80` a veces queda caído; levantarlo a mano (ver "Errores a evitar" en `MEMORY.md`) |

## Documentación del proyecto
- `AGENTS.md` — reglas de código y metodología de tareas complejas.
- `MEMORY.md` — estado actual, decisiones y errores a evitar.
- `LEARNINGS.md` — respuestas cortas a preguntas de código/conceptos.
- `specs/003-nube-vercel/` — spec, plan y tareas de la migración a la nube.
