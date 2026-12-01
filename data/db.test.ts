/**
 * Tests de la capa de datos: `getApartments` con los campos de la
 * consignación (`link_consignacion`, `numeroInmueble`) añadidos en T01.
 *
 * El nombre de la columna de la BD es `apartamento.numeroInmueble`
 * (verificado con `node scripts/db-diagnostic.mjs`).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Apartment, ExtraPayment } from "@/lib/types";

const { queryMock } = vi.hoisted(() => ({
  queryMock: vi.fn(),
}));

vi.mock("mysql2/promise", () => ({
  default: {
    createPool: () => ({ query: queryMock }),
  },
}));

import { getApartments, getExtraPayments, getInstallments } from "@/data/db";

/** Apartamento con los campos de consignación que se esperan (T02). */
type ApartamentoConVinculos = Apartment & {
  linkConsignacion?: string;
  numeroInmueble?: number;
};

describe("getApartments — link_consignacion y numeroInmueble", () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it("el SELECT pide link_consignacion y numeroInmueble de apartamento", async () => {
    queryMock.mockResolvedValue([[]]);
    await getApartments();

    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).toContain("apartamento.link_consignacion AS linkConsignacion");
    expect(sql).toContain("apartamento.numeroInmueble");
  });

  it("devuelve linkConsignacion y numeroInmueble leídos de la BD", async () => {
    queryMock.mockResolvedValue([
      [
        {
          id: "Torre 1",
          nombre: "Torre 1",
          valorTotal: 100,
          cuotaInicial: 50,
          linkConsignacion: "https://ejemplo.local/pagos/101",
          numeroInmueble: 101,
        },
      ],
    ]);

    const a = (await getApartments())[0] as ApartamentoConVinculos;
    expect(a.linkConsignacion).toBe("https://ejemplo.local/pagos/101");
    expect(a.numeroInmueble).toBe(101);
  });

  it("los campos quedan sin null (null → undefined, como en getInstallments)", async () => {
    queryMock.mockResolvedValue([
      [
        {
          id: "Torre 1",
          nombre: "Torre 1",
          valorTotal: 0,
          cuotaInicial: 0,
          linkConsignacion: null,
          numeroInmueble: null,
        },
      ],
    ]);

    const a = (await getApartments())[0] as ApartamentoConVinculos;
    expect(a.linkConsignacion).toBeUndefined();
    expect(a.numeroInmueble).toBeUndefined();
  });
});

describe("getInstallments — deudorId", () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it("el SELECT incluye c.quien_debe_pagar", async () => {
    queryMock.mockResolvedValue([[]]);
    await getInstallments();

    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).toContain("c.quien_debe_pagar");
  });

  it("una cuota pendiente expone deudorId y no userId", async () => {
    queryMock.mockResolvedValue([
      [
        {
          idcuota: 10,
          numero_cuota: 3,
          referenciaApto: "Torre 1",
          valor_cuota: 5000000,
          fecha_vencimiento: "2026-03-01",
          estado: "pendiente",
          quien_debe_pagar: 2,
          fecha_pago: null,
        },
      ],
    ]);

    const cuota = (await getInstallments())[0];
    expect(cuota.deudorId).toBe("2");
    expect(cuota.userId).toBeUndefined();
  });

  it("una cuota pagada conserva userId y además expone deudorId", async () => {
    queryMock.mockResolvedValue([
      [
        {
          idcuota: 11,
          numero_cuota: 4,
          referenciaApto: "Torre 1",
          valor_cuota: 5000000,
          fecha_vencimiento: "2026-04-01",
          estado: "pagada",
          quien_debe_pagar: 1,
          fecha_pago: "2026-01-10",
        },
      ],
    ]);

    const cuota = (await getInstallments())[0];
    expect(cuota.deudorId).toBe("1");
    expect(cuota.userId).toBe("1");
  });
});

describe("getExtraPayments — aumentaPrecio", () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it("el SELECT incluye concepto", async () => {
    queryMock.mockResolvedValue([[]]);
    await getExtraPayments();

    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).toContain("concepto");
  });

  it('concepto "reforma escriturable 3" → aumentaPrecio true', async () => {
    queryMock.mockResolvedValue([
      [
        {
          id_pago_extra: 1,
          referenciaApto: "Torre 1",
          monto: 1_352_857,
          concepto: "reforma escriturable 3",
          fecha_pago: "2026-01-15",
          quien_pago: 1,
        },
      ],
    ]);

    const extra = (await getExtraPayments())[0] as ExtraPayment;
    expect(extra.aumentaPrecio).toBe(true);
  });

  it('concepto "separacion torre 1" (sin tilde) → aumentaPrecio false', async () => {
    queryMock.mockResolvedValue([
      [
        {
          id_pago_extra: 2,
          referenciaApto: "Torre 1",
          monto: 500_000,
          concepto: "separacion torre 1",
          fecha_pago: "2026-02-01",
          quien_pago: 2,
        },
      ],
    ]);

    const extra = (await getExtraPayments())[0] as ExtraPayment;
    expect(extra.aumentaPrecio).toBe(false);
  });

  it("concepto null → aumentaPrecio false (no rompe)", async () => {
    queryMock.mockResolvedValue([
      [
        {
          id_pago_extra: 3,
          referenciaApto: "Torre 2",
          monto: 100_000,
          concepto: null,
          fecha_pago: "2026-03-01",
          quien_pago: null,
        },
      ],
    ]);

    const extra = (await getExtraPayments())[0] as ExtraPayment;
    expect(extra.aumentaPrecio).toBe(false);
  });
});
