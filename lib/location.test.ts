import { describe, expect, it } from "vitest";
import { parseUbicacion } from "@/lib/location";

describe("parseUbicacion", () => {
  it("la raíz es el dashboard", () => {
    expect(parseUbicacion("/")).toEqual({ tipo: "dashboard" });
  });

  it("/apartment/<codigo> es un apartamento con su código", () => {
    expect(parseUbicacion("/apartment/101")).toEqual({
      tipo: "apartment",
      codigo: "101",
    });
    expect(parseUbicacion("/apartment/202")).toEqual({
      tipo: "apartment",
      codigo: "202",
    });
  });

  it("acepta trailing slash en la ruta del apartamento", () => {
    expect(parseUbicacion("/apartment/101/")).toEqual({
      tipo: "apartment",
      codigo: "101",
    });
  });

  it("un código inexistente sigue siendo ruta de apartamento (el nombre lo resuelve la BD)", () => {
    // /apartment/999 es sintácticamente un apartamento: la página mostrará
    // "no encontrado" y el breadcrumb, "Apto 999" (sin match en la BD).
    expect(parseUbicacion("/apartment/999")).toEqual({
      tipo: "apartment",
      codigo: "999",
    });
  });

  it("decodifica el código de la URL", () => {
    expect(parseUbicacion("/apartment/%31%30%31")).toEqual({
      tipo: "apartment",
      codigo: "101",
    });
  });

  it("/login y otras rutas son 'otra' con su ruta", () => {
    expect(parseUbicacion("/login")).toEqual({ tipo: "otra", ruta: "/login" });
    expect(parseUbicacion("/ajustes")).toEqual({
      tipo: "otra",
      ruta: "/ajustes",
    });
  });

  it("rutas de apartamento incompletas son 'otra'", () => {
    expect(parseUbicacion("/apartment")).toEqual({
      tipo: "otra",
      ruta: "/apartment",
    });
    expect(parseUbicacion("/apartment/")).toEqual({
      tipo: "otra",
      ruta: "/apartment/",
    });
  });

  it("segmentos de más son 'otra'", () => {
    expect(parseUbicacion("/apartment/101/cuotas")).toEqual({
      tipo: "otra",
      ruta: "/apartment/101/cuotas",
    });
  });
});
