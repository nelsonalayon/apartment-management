import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ThemeToggle } from "./theme-toggle";
import { SessionInfo } from "./session-info";
import { ProjectLinks } from "./project-links";
import { LocationLabel } from "./location-label";
import { getApartments } from "@/data/db";

/**
 * Barra superior del dashboard.
 * Usa el MISMO contenedor que <main> (mx-auto max-w-6xl px-4 sm:px-6)
 * para que la marca quede alineada con el contenido de abajo.
 * sticky + backdrop-blur: permanece visible al scrollear tablas largas.
 * La marca es link al inicio; el breadcrumb (LocationLabel) indica si se
 * está en el dashboard o dentro de un apartamento.
 */
export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        {/* Izquierda: marca (link al inicio) */}
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className="size-2 rounded-full bg-primary"
          />
          <Link
            href="/"
            className="text-base font-semibold tracking-tight hover:text-foreground"
          >
            Proyecto Elemental
          </Link>
        </div>

        {/* Centro: dónde estás (Dashboard / Dashboard › Torre 1).
            <Suspense> es obligatorio: usePathname() es URL data que solo
            existe en runtime (prerender de Next 16) y la promesa se crea
            tras await connection() → el build no toca la BD (CA-20.2). */}
        <Suspense fallback={null}>
          <LocationLabelWithData />
        </Suspense>

        {/* Centro/derecha: links de docs + sesión + tema */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <ProjectLinks />
          {/* Lee cookies() → debe ir detrás de <Suspense> (Cache Components). */}
          <Suspense
            fallback={
              <div
                aria-busy="true"
                className="h-7 w-32 animate-pulse rounded-lg bg-muted motion-reduce:animate-none"
              />
            }
          >
            <SessionInfo />
          </Suspense>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

/**
 * Breadcrumb con datos de la BD, SOLO en request time: durante el
 * prerender connection() no resuelve → la query nunca se dispara en el
 * build (CA-20.2; en Vercel la BD no es accesible y el prerender fallaba
 * con `Date.now()` de mysql2). Si la BD falla → [] y el breadcrumb muestra
 * "Apto {codigo}".
 */
async function LocationLabelWithData() {
  await connection();
  const apartmentsPromise = getApartments().catch(() => []);
  return <LocationLabel apartmentsPromise={apartmentsPromise} />;
}
