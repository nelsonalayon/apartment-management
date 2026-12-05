/**
 * Dónde está el usuario según la ruta (breadcrumb de la barra superior).
 * Lógica pura: sin dependencias, sin BD (el nombre del apartamento se
 * resuelve aparte en el componente).
 */

export type Ubicacion =
  | { tipo: "dashboard" }
  | { tipo: "apartment"; codigo: string }
  | { tipo: "otra"; ruta: string };

/** Decodifica un segmento de URL; si está mal formado, lo devuelve tal cual. */
function decodificar(segmento: string): string {
  try {
    return decodeURIComponent(segmento);
  } catch {
    return segmento;
  }
}

/**
 * Clasifica la ruta:
 * - "/" → dashboard
 * - "/apartment/<codigo>" (con o sin trailing slash) → apartamento
 * - cualquier otra ("/login", "/apartment/" vacío, desconocidas) → otra
 */
export function parseUbicacion(pathname: string): Ubicacion {
  if (pathname === "/") {
    return { tipo: "dashboard" };
  }

  const segmentos = pathname.split("/").filter((segmento) => segmento !== "");

  if (segmentos.length === 2 && segmentos[0] === "apartment") {
    const codigo = decodificar(segmentos[1]);
    if (codigo !== "") {
      return { tipo: "apartment", codigo };
    }
  }

  return { tipo: "otra", ruta: pathname };
}
