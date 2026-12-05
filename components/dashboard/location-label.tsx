"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use } from "react";
import { parseUbicacion } from "@/lib/location";
import type { Apartment } from "@/lib/types";

/**
 * Breadcrumb de la barra superior (cliente):
 * - "/" → "Dashboard" (actual, sin link)
 * - "/apartment/<codigo>" → link "Dashboard" › nombre real del apartamento
 *   resuelto desde la BD (detrás de <Suspense>: no bloquea la barra)
 * - otras rutas → nada
 */
export function LocationLabel({
  apartmentsPromise,
}: {
  apartmentsPromise: Promise<Apartment[]>;
}) {
  const ubicacion = parseUbicacion(usePathname() ?? "/");

  if (ubicacion.tipo === "otra") {
    return null;
  }

  if (ubicacion.tipo === "dashboard") {
    return (
      <span
        aria-current="page"
        className="text-sm font-medium text-foreground"
      >
        Dashboard
      </span>
    );
  }

  return (
    <nav
      aria-label="Ubicación"
      className="flex items-center gap-2 text-sm"
    >
      <Link
        href="/"
        className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Dashboard
      </Link>
      <span aria-hidden className="text-muted-foreground">
        ›
      </span>
      {/* El nombre llega de la BD sin frenar la barra. */}
      <Suspense
        fallback={
          <span className="text-sm font-medium text-foreground">
            Apto {ubicacion.codigo}
          </span>
        }
      >
        <NombreApartment
          codigo={ubicacion.codigo}
          apartmentsPromise={apartmentsPromise}
        />
      </Suspense>
    </nav>
  );
}

/** Nombre real del apartamento desde la promesa del layout (patrón `use`). */
function NombreApartment({
  codigo,
  apartmentsPromise,
}: {
  codigo: string;
  apartmentsPromise: Promise<Apartment[]>;
}) {
  const apartments = use(apartmentsPromise);
  const apartment = apartments.find(
    (item) => item.codigo === codigo || item.id === codigo
  );

  return (
    <span
      aria-current="page"
      className="text-sm font-medium text-foreground"
    >
      {apartment?.nombre ?? `Apto ${codigo}`}
    </span>
  );
}
