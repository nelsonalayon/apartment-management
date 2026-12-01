import { describe, expect, it } from "vitest";
import {
  getApartmentSummary,
  getGeneralSummary,
  getNextPayment,
  getUserApartmentSummary,
  getUserSummary,
} from "@/lib/calculations";
import { buildPaymentRows } from "@/lib/installments";
import { apartments, installments, users } from "@/data/mock-data";
import type { Apartment, ExtraPayment, Installment } from "@/lib/types";

/** Pagos adicionales de prueba (regla: SÍ cuentan hacia la cuota inicial). */
const extras: ExtraPayment[] = [
  { id: "e1", apartmentId: "101", monto: 1_000_000, concepto: "separación", fecha: "2026-01-15", userId: "ana" },
  { id: "e2", apartmentId: "202", monto: 500_000, concepto: "reforma", fecha: "2026-02-10", userId: "carlos" },
];

const apto101 = apartments.find((a) => a.id === "101");
const apto202 = apartments.find((a) => a.id === "202");

describe("getApartmentSummary", () => {
  it("resumen del apartamento 101", () => {
    const s = getApartmentSummary(apto101!, installments);

    expect(s.totalCuotas).toBe(12);
    expect(s.cuotasPagadas).toBe(5);
    expect(s.cuotasPendientes).toBe(7);
    expect(s.valorTotal).toBe(180_000_000); // sin extras con aumento: el de BD
    expect(s.valorPagado).toBe(15_000_000);
    expect(s.valorPendiente).toBe(21_000_000);
    // 15.000.000 / 36.000.000 × 100 = 41,666...
    expect(s.avance).toBeCloseTo(41.67, 1);
  });

  it("resumen del apartamento 202", () => {
    const s = getApartmentSummary(apto202!, installments);

    expect(s.totalCuotas).toBe(8);
    expect(s.cuotasPagadas).toBe(3);
    expect(s.cuotasPendientes).toBe(5);
    expect(s.valorTotal).toBe(140_000_000); // sin extras con aumento: el de BD
    expect(s.valorPagado).toBe(10_500_000);
    expect(s.valorPendiente).toBe(17_500_000);
    // 10.500.000 / 28.000.000 × 100 = 37,5 (exacto)
    expect(s.avance).toBe(37.5);
  });

  it("las cuotas pendientes nunca suman al valor pagado", () => {
    const s = getApartmentSummary(apto101!, installments);

    // Solo las 5 pagadas: 5 × 3.000.000
    expect(s.valorPagado).toBe(
      installments
        .filter((c) => c.apartmentId === "101" && c.estado === "pagada")
        .reduce((total, c) => total + c.valor, 0)
    );
  });
});

describe("getGeneralSummary", () => {
  it("totales generales del dashboard", () => {
    const g = getGeneralSummary(apartments, installments);

    expect(g.totalApartamentos).toBe(2);
    expect(g.totalCuotaInicial).toBe(64_000_000);
    expect(g.totalPagado).toBe(25_500_000);
    expect(g.totalPendiente).toBe(38_500_000);
    expect(g.cuotasPagadas).toBe(8);
    expect(g.cuotasPendientes).toBe(12);
    // 25.500.000 / 64.000.000 × 100 = 39,84375
    expect(g.avance).toBeCloseTo(39.84, 1);
  });

  it("pagado + pendiente = cuota inicial", () => {
    const g = getGeneralSummary(apartments, installments);

    expect(g.totalPagado + g.totalPendiente).toBe(g.totalCuotaInicial);
  });
});

describe("getUserSummary", () => {
  it("Ana pagó en los dos apartamentos", () => {
    const ana = users.find((u) => u.id === "ana");
    const s = getUserSummary(ana!, installments);

    expect(s.cuotasPagadas).toBe(3); // 101-1, 101-3, 202-3
    expect(s.totalPagado).toBe(9_500_000); // 3.000.000 × 2 + 3.500.000
    expect(s.apartamentos).toEqual(["101", "202"]);
  });

  it("Carlos solo pagó en el 101", () => {
    const carlos = users.find((u) => u.id === "carlos");
    const s = getUserSummary(carlos!, installments);

    expect(s.cuotasPagadas).toBe(2);
    expect(s.totalPagado).toBe(6_000_000);
    expect(s.apartamentos).toEqual(["101"]);
  });

  it("Andrés solo pagó una cuota en el 202", () => {
    const andres = users.find((u) => u.id === "andres");
    const s = getUserSummary(andres!, installments);

    expect(s.cuotasPagadas).toBe(1);
    expect(s.totalPagado).toBe(3_500_000);
    expect(s.apartamentos).toEqual(["202"]);
  });

  it("la suma de lo pagado por todos los usuarios = total pagado", () => {
    const totalUsuarios = users.reduce(
      (total, user) => total + getUserSummary(user, installments).totalPagado,
      0
    );

    expect(totalUsuarios).toBe(getGeneralSummary(apartments, installments).totalPagado);
  });
});

describe("límites de avance", () => {
  const fakeApartment: Apartment = {
    id: "x",
    codigo: "x",
    nombre: "Apartamento de prueba",
    valorTotal: 100_000,
    cuotaInicial: 500_000,
  };

  it("el avance nunca supera 100%", () => {
    // Cuotas pagadas que suman MÁS que la cuota inicial (dato inconsistente)
    const cuotas: Installment[] = [
      { id: "c1", numero: 1, apartmentId: "x", valor: 400_000, fechaLimite: "2026-01-01", estado: "pagada", userId: "ana", fechaPago: "2026-01-01" },
      { id: "c2", numero: 2, apartmentId: "x", valor: 400_000, fechaLimite: "2026-02-01", estado: "pagada", userId: "ana", fechaPago: "2026-02-01" },
    ];

    const s = getApartmentSummary(fakeApartment, cuotas);

    expect(s.avance).toBe(100);
    expect(s.valorPendiente).toBe(0); // nunca negativo
  });

  it("con cuota inicial en 0 el avance es 0 (sin división por cero)", () => {
    const sinInicial: Apartment = { ...fakeApartment, cuotaInicial: 0 };
    const s = getApartmentSummary(sinInicial, []);

    expect(s.avance).toBe(0);
  });

  it("avance exacto al 100% → pendiente 0 (caso 6)", () => {
    // Pagado justo = cuota inicial (500.000), sin pasarse
    const cuotas: Installment[] = [
      { id: "c1", numero: 1, apartmentId: "x", valor: 500_000, fechaLimite: "2026-01-01", estado: "pagada", userId: "ana", fechaPago: "2026-01-01" },
    ];

    const s = getApartmentSummary(fakeApartment, cuotas);

    expect(s.valorPagado).toBe(500_000);
    expect(s.avance).toBe(100);
    expect(s.valorPendiente).toBe(0);
  });
});

describe("pagos adicionales (extras)", () => {
  it("suman al valor pagado del apartamento y bajan el pendiente", () => {
    const s = getApartmentSummary(apto101!, installments, extras);

    // 15.000.000 (cuotas pagadas) + 1.000.000 (extra e1 del 101)
    expect(s.valorPagado).toBe(16_000_000);
    expect(s.valorPendiente).toBe(20_000_000); // 36.000.000 − 16.000.000
    // 16.000.000 / 36.000.000 × 100 = 44,444...
    expect(s.avance).toBeCloseTo(44.44, 1);
  });

  it("los extras del OTRO apartamento no cuentan", () => {
    const s = getApartmentSummary(apto202!, installments, extras);

    // 10.500.000 + solo el extra e2 del 202 (500.000); e1 (del 101) no suma
    expect(s.valorPagado).toBe(11_000_000);
    expect(s.valorPendiente).toBe(17_000_000); // 28.000.000 − 11.000.000
    // 11.000.000 / 28.000.000 × 100 = 39,2857...
    expect(s.avance).toBeCloseTo(39.29, 1);
  });

  it("el avance con extras nunca supera 100%", () => {
    const fakeApartment: Apartment = {
      id: "x",
      codigo: "x",
      nombre: "Apartamento de prueba",
      valorTotal: 100_000,
      cuotaInicial: 500_000,
    };
    const cuotas: Installment[] = [
      { id: "c1", numero: 1, apartmentId: "x", valor: 400_000, fechaLimite: "2026-01-01", estado: "pagada", userId: "ana", fechaPago: "2026-01-01" },
    ];
    const extraGrande: ExtraPayment[] = [
      { id: "e9", apartmentId: "x", monto: 900_000, fecha: "2026-01-02", userId: "ana" },
    ];

    const s = getApartmentSummary(fakeApartment, cuotas, extraGrande);

    expect(s.valorPagado).toBe(1_300_000); // sí suma el total real...
    expect(s.avance).toBe(100); // ...pero el avance se topa en 100
    expect(s.valorPendiente).toBe(0); // y el pendiente nunca es negativo
  });

  it("suman al total pagado del usuario", () => {
    const ana = users.find((u) => u.id === "ana");
    const s = getUserSummary(ana!, installments, extras);

    // 9.500.000 (cuotas) + 1.000.000 (extra e1 de ana) = 10.500.000
    expect(s.cuotasPagadas).toBe(3);
    expect(s.totalPagado).toBe(10_500_000);
    expect(s.apartamentos).toEqual(["101", "202"]);
  });

  it("un extra agrega el apartamento a la lista del usuario", () => {
    const carlos = users.find((u) => u.id === "carlos");
    const s = getUserSummary(carlos!, installments, extras);

    // 6.000.000 (cuotas, solo 101) + 500.000 (extra e2 en el 202)
    expect(s.cuotasPagadas).toBe(2); // los extras no son cuotas
    expect(s.totalPagado).toBe(6_500_000);
    expect(s.apartamentos).toEqual(["101", "202"]);
  });

  it("suman en el resumen general", () => {
    const g = getGeneralSummary(apartments, installments, extras);

    // 25.500.000 (cuotas) + 1.000.000 + 500.000 = 27.000.000
    expect(g.totalPagado).toBe(27_000_000);
    expect(g.totalPendiente).toBe(37_000_000); // 64.000.000 − 27.000.000
    // 27.000.000 / 64.000.000 × 100 = 42,1875
    expect(g.avance).toBeCloseTo(42.19, 1);
    expect(g.cuotasPagadas).toBe(8); // los extras no cambian el conteo
  });

  it("la suma de usuarios = total general (incluyendo extras)", () => {
    const totalUsuarios = users.reduce(
      (total, user) => total + getUserSummary(user, installments, extras).totalPagado,
      0
    );

    expect(totalUsuarios).toBe(getGeneralSummary(apartments, installments, extras).totalPagado);
  });
});

describe("extras que aumentan el precio (aumentaPrecio)", () => {
  // Regla de negocio: los extras con `aumentaPrecio: true` ("reforma
  // escriturable") AUMENTAN valorTotal y cuotaInicial (el objetivo) del
  // apartamento. Todos los extras (con o sin flag) cuentan como pagado;
  // los que no llevan flag (separación) no cambian ningún precio.

  const torre1: Apartment = {
    id: "t1",
    codigo: "t1",
    nombre: "Torre 1 de prueba",
    valorTotal: 1_000_000,
    cuotaInicial: 400_000,
  };
  const cuotasPagadas: Installment[] = [
    { id: "c1", numero: 1, apartmentId: "t1", valor: 100_000, fechaLimite: "2026-01-01", estado: "pagada", userId: "ana", fechaPago: "2026-01-01" },
  ];
  const separacion: ExtraPayment = { id: "e-sep", apartmentId: "t1", monto: 50_000, concepto: "separación", fecha: "2026-01-05", userId: "ana" };
  const reforma: ExtraPayment = { id: "e-ref", apartmentId: "t1", monto: 60_000, concepto: "reforma escriturable", fecha: "2026-01-06", userId: "ana", aumentaPrecio: true };

  it("con aumentaPrecio crecen valorTotal y el objetivo (cuotaInicial)", () => {
    const s = getApartmentSummary(torre1, cuotasPagadas, [reforma]);

    expect(s.valorTotal).toBe(1_060_000); // 1_000_000 + 60_000
    expect(s.valorPagado).toBe(160_000); // 100_000 cuota + 60_000 extra (siempre pagado)
    expect(s.valorPendiente).toBe(300_000); // 460_000 (objetivo) − 160_000
    // 160_000 / 460_000 × 100 = 34,78...
    expect(s.avance).toBeCloseTo(34.78, 1);
  });

  it("sin aumentaPrecio: valorTotal y objetivo SIN cambios (solo cuenta como pagado)", () => {
    const s = getApartmentSummary(torre1, cuotasPagadas, [separacion]);

    expect(s.valorTotal).toBe(1_000_000); // igual que el de BD
    expect(s.valorPagado).toBe(150_000); // sí incluye la separación
    expect(s.valorPendiente).toBe(250_000); // 400_000 (cuotaInicial intacta) − 150_000
    expect(s.avance).toBe(37.5); // 150_000 / 400_000 × 100
  });

  it("con aumento el avance es menor que sin él (denominador mayor)", () => {
    const conAumento = getApartmentSummary(torre1, cuotasPagadas, [reforma]);
    const sinAumento = getApartmentSummary(torre1, cuotasPagadas, [
      { ...reforma, aumentaPrecio: false },
    ]);

    // Mismo dinero pagado (160_000): solo cambia el denominador
    expect(conAumento.valorPagado).toBe(sinAumento.valorPagado);
    expect(conAumento.avance).toBeLessThan(sinAumento.avance);
  });

  it("el tope del 100% sigue respetado con aumentos", () => {
    const apuro: Apartment = { ...torre1, cuotaInicial: 500_000 };
    const cuotas: Installment[] = [
      { id: "c1", numero: 1, apartmentId: "t1", valor: 600_000, fechaLimite: "2026-01-01", estado: "pagada", userId: "ana", fechaPago: "2026-01-01" },
    ];
    const extra: ExtraPayment[] = [
      { id: "e-ref", apartmentId: "t1", monto: 100_000, fecha: "2026-01-06", userId: "ana", aumentaPrecio: true },
    ];

    const s = getApartmentSummary(apuro, cuotas, extra);

    expect(s.valorPagado).toBe(700_000); // 600_000 + 100_000 (por encima del objetivo)
    expect(s.avance).toBe(100); // topado
    expect(s.valorPendiente).toBe(0); // nunca negativo
  });

  it("los extras de OTRO apartamento no cambian precios ni pendiente", () => {
    const extraAjeno: ExtraPayment[] = [
      { id: "e-202", apartmentId: "202", monto: 1_000_000, concepto: "reforma escriturable", fecha: "2026-01-06", userId: "carlos", aumentaPrecio: true },
    ];

    const en101 = getApartmentSummary(apto101!, installments, extraAjeno);
    const en202 = getApartmentSummary(apto202!, installments, extraAjeno);

    // El 101 no se entera del aumento del 202
    expect(en101.valorTotal).toBe(180_000_000);
    expect(en101.valorPagado).toBe(15_000_000);
    expect(en101.valorPendiente).toBe(21_000_000);
    // ...pero el 202 sí lo sufre (objetivo 28M + 1M)
    expect(en202.valorTotal).toBe(141_000_000);
    expect(en202.valorPagado).toBe(11_500_000); // 10_500_000 + 1_000_000 extra
    expect(en202.valorPendiente).toBe(17_500_000); // 29_000_000 − 11_500_000
  });

  it("getGeneralSummary suma los aumentos UNA sola vez por apartamento", () => {
    const extrasAumento: ExtraPayment[] = [
      { id: "a1", apartmentId: "101", monto: 1_000_000, fecha: "2026-01-01", userId: "ana", aumentaPrecio: true },
      { id: "a2", apartmentId: "101", monto: 300_000, fecha: "2026-01-02", userId: "ana", aumentaPrecio: true },
      { id: "s1", apartmentId: "202", monto: 500_000, concepto: "separación", fecha: "2026-01-03", userId: "carlos" },
    ];

    const g = getGeneralSummary(apartments, installments, extrasAumento);

    // Objetivos: 101 → 36_000_000 + 1_300_000; 202 → 28_000_000 (su extra no tiene flag)
    expect(g.totalCuotaInicial).toBe(65_300_000);
    // Pagado sin duplicar extras: 25_500_000 cuotas + 1_800_000 extras
    expect(g.totalPagado).toBe(27_300_000);
    expect(g.totalPendiente).toBe(38_000_000); // 65_300_000 − 27_300_000
    // 27_300_000 / 65_300_000 × 100 = 41,79...
    expect(g.avance).toBeCloseTo(41.79, 1);
    // Coincide con la suma de los resúmenes por apartamento (sin dobles)
    const porApto = apartments.reduce((total, apartment) => {
      const s = getApartmentSummary(apartment, installments, extrasAumento);
      return total + s.valorPagado + s.valorPendiente;
    }, 0);
    expect(g.totalCuotaInicial).toBe(porApto);
    expect(g.totalPagado).toBe(
      apartments.reduce(
        (total, apartment) =>
          total + getApartmentSummary(apartment, installments, extrasAumento).valorPagado,
        0
      )
    );
  });

  it("regresión: números reales de Torre 1 (8 extras en BD)", () => {
    const torre1Real: Apartment = {
      id: "t1",
      codigo: "101",
      nombre: "Torre 1",
      valorTotal: 349_070_000,
      cuotaInicial: 101_880_000,
    };
    // 24 cuotas pagadas = 77_713_560 (3_238_065 × 24)
    const cuotas: Installment[] = Array.from({ length: 24 }, (_, i) => ({
      id: `c${i + 1}`,
      numero: i + 1,
      apartmentId: "t1",
      valor: 3_238_065,
      fechaLimite: "2026-01-01",
      estado: "pagada" as const,
      userId: "ana",
      fechaPago: "2026-01-01",
    }));
    const extrasReales: ExtraPayment[] = [
      { id: "sep", apartmentId: "t1", monto: 1_500_000, concepto: "separación torre 1", fecha: "2026-01-05", userId: "ana" },
      // 7 × 1_352_857 = 9_469_999 (reforma escriturable, aumentaPrecio)
      ...Array.from({ length: 7 }, (_, i) => ({
        id: `ref${i + 1}`,
        apartmentId: "t1",
        monto: 1_352_857,
        concepto: "reforma escriturable",
        fecha: "2026-01-06",
        userId: "ana",
        aumentaPrecio: true,
      })),
    ];

    const s = getApartmentSummary(torre1Real, cuotas, extrasReales);

    expect(s.valorTotal).toBe(358_539_999); // 349_070_000 + 9_469_999
    expect(s.cuotaInicial).toBe(111_349_999); // 101_880_000 + 9_469_999
    expect(s.valorPagado).toBe(88_683_559); // 77_713_560 cuotas + 10_969_999 extras
    // Objetivo nuevo = 101_880_000 + 9_469_999 = 111_349_999
    expect(s.valorPendiente).toBe(22_666_440);
    // 88_683_559 / 111_349_999 × 100 = 79,64...
    expect(s.avance).toBeCloseTo(79.6, 0);
  });

  it("expone la cuotaInicial efectiva aunque el pendiente esté topado a 0", () => {
    // Con sobre-pago, valorPagado + valorPendiente NO da el objetivo
    // (700_000 + 0 = 700_000 ≠ 600_000): por eso el summary expone
    // `cuotaInicial` directamente.
    const apuro: Apartment = { ...torre1, cuotaInicial: 500_000 };
    const cuotas: Installment[] = [
      { id: "c1", numero: 1, apartmentId: "t1", valor: 600_000, fechaLimite: "2026-01-01", estado: "pagada", userId: "ana", fechaPago: "2026-01-01" },
    ];
    const extras: ExtraPayment[] = [
      { id: "e-ref", apartmentId: "t1", monto: 100_000, fecha: "2026-01-06", userId: "ana", aumentaPrecio: true },
    ];

    const s = getApartmentSummary(apuro, cuotas, extras);

    expect(s.cuotaInicial).toBe(600_000); // 500_000 + 100_000 (objetivo real)
    expect(s.valorPagado + s.valorPendiente).toBe(700_000); // ≠ objetivo
    expect(s.avance).toBe(100); // topado
  });
});

describe("getUserApartmentSummary", () => {
  const ana = users.find((u) => u.id === "ana")!;
  const carlos = users.find((u) => u.id === "carlos")!;
  const andres = users.find((u) => u.id === "andres")!;

  it("suma solo los pagos del apartamento indicado (caso 5)", () => {
    const en101 = getUserApartmentSummary(ana, apto101!, installments, extras);
    const en202 = getUserApartmentSummary(ana, apto202!, installments, extras);

    // 101: cuotas 1 y 3 (6.000.000) + extra e1 (1.000.000)
    expect(en101.cuotasPagadas).toBe(2);
    expect(en101.totalPagado).toBe(7_000_000);
    // 202: solo su cuota 3 (3.500.000); nada del 101 se mezcla
    expect(en202.cuotasPagadas).toBe(1);
    expect(en202.totalPagado).toBe(3_500_000);
  });

  it("usuario solo con extras en el apartamento → tienePagos true (CA-7.1)", () => {
    // Carlos no tiene cuotas pagadas en el 202, solo el extra e2
    const en202 = getUserApartmentSummary(carlos, apto202!, installments, extras);

    expect(en202.cuotasPagadas).toBe(0);
    expect(en202.totalPagado).toBe(500_000);
    expect(en202.tienePagos).toBe(true);
  });

  it("sin pagos en el apartamento → tienePagos false (caso 13)", () => {
    // Andrés no pagó nada en el 101 (ni cuotas ni extras)
    const andresEn101 = getUserApartmentSummary(andres, apto101!, installments, extras);
    expect(andresEn101.cuotasPagadas).toBe(0);
    expect(andresEn101.totalPagado).toBe(0);
    expect(andresEn101.tienePagos).toBe(false);

    // ...pero sí tiene pago en el 202 (su cuota 2)
    const andresEn202 = getUserApartmentSummary(andres, apto202!, installments, extras);
    expect(andresEn202.tienePagos).toBe(true);
    expect(andresEn202.totalPagado).toBe(3_500_000);
  });
});

describe("estados vacíos (defensa, RF-10)", () => {
  const aptoVacio: Apartment = {
    id: "vacio",
    codigo: "vacio",
    nombre: "Apartamento vacío",
    valorTotal: 1_000_000,
    cuotaInicial: 1_000_000,
  };

  it("apartamento sin ningún pago → resumen en 0, avance 0 (caso 13)", () => {
    const s = getApartmentSummary(aptoVacio, [], []);

    expect(s.totalCuotas).toBe(0);
    expect(s.cuotasPagadas).toBe(0);
    expect(s.valorPagado).toBe(0);
    expect(s.valorPendiente).toBe(1_000_000); // todo sigue pendiente
    expect(s.avance).toBe(0);
  });

  it("sin cuotas pero con extras → avance > 0 (caso 12)", () => {
    const extrasVacio: ExtraPayment[] = [
      { id: "ev1", apartmentId: "vacio", monto: 100_000, concepto: "separación", fecha: "2026-01-10", userId: "ana" },
    ];
    const s = getApartmentSummary(aptoVacio, [], extrasVacio);

    expect(s.totalCuotas).toBe(0); // "sin cuotas registradas"
    expect(s.valorPagado).toBe(100_000);
    expect(s.valorPendiente).toBe(900_000);
    expect(s.avance).toBe(10); // 100.000 / 1.000.000 × 100
  });
});

describe("flujo de la página del apartamento", () => {
  // Reproduce el orden de la página: alcance → resumen → filas → usuarios.

  it("el código exacto 101/202 se encuentra; direcciones inválidas no (RF-9)", () => {
    const buscar = (codigo: string) => apartments.find((a) => a.codigo === codigo);

    expect(buscar("101")).toBeDefined();
    expect(buscar("202")).toBeDefined();
    expect(buscar("101 ")).toBeUndefined(); // espacio sobrante
    expect(buscar("")).toBeUndefined(); // vacío
    expect(buscar("303")).toBeUndefined(); // no existe
    expect(buscar("abc")).toBeUndefined(); // letras
  });

  it("101: resumen, filas (extras arriba) y lista de usuarios", () => {
    const apto = apartments.find((a) => a.codigo === "101")!;
    const extras101 = extras.filter((e) => e.apartmentId === apto.id);
    const cuotas101 = installments.filter((c) => c.apartmentId === apto.id);

    // 1) Resumen (RF-5): 16.000.000 pagados (15.000.000 cuotas + 1.000.000 extra)
    const resumen = getApartmentSummary(apto, installments, extras101);
    expect(resumen.valorPagado).toBe(16_000_000);
    expect(resumen.valorPendiente).toBe(20_000_000);
    expect(resumen.avance).toBeCloseTo(44.44, 1);

    // 2) Filas (RF-6/RF-8): el extra e1 primero, luego las 12 cuotas 1..12
    const filas = buildPaymentRows(cuotas101, extras101);
    expect(filas).toHaveLength(13);
    expect(filas[0]).toMatchObject({ tipo: "extra", id: "e1" });
    expect(
      filas.slice(1).map((fila) => (fila.tipo === "cuota" ? fila.numero : -1))
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

    // 3) Usuarios (RF-7): ana, carlos y laura; Andrés no pagó nada en el 101
    const usuarios = users
      .map((user) => getUserApartmentSummary(user, apto, installments, extras101))
      .filter((s) => s.tienePagos);

    expect(usuarios.map((s) => s.user.id)).toEqual(["ana", "carlos", "laura"]);

    // 4) La suma de lo pagado por cada usuario = valorPagado del resumen
    const sumaUsuarios = usuarios.reduce((total, s) => total + s.totalPagado, 0);
    expect(sumaUsuarios).toBe(resumen.valorPagado); // 7M + 6M + 3M = 16M
  });
});

describe("getNextPayment", () => {
  /** Cuota de prueba con los campos mínimos. */
  const cuota = (
    overrides: Partial<Installment> & Pick<Installment, "id" | "numero" | "fechaLimite" | "estado">
  ): Installment => ({
    apartmentId: "101",
    valor: 3_000_000,
    ...overrides,
  });

  it("devuelve la pendiente con fecha más próxima aunque no sea la de menor número", () => {
    const cuotas: Installment[] = [
      cuota({ id: "c1", numero: 1, fechaLimite: "2026-03-01", estado: "pendiente" }),
      cuota({ id: "c2", numero: 2, fechaLimite: "2026-01-15", estado: "pendiente" }),
      cuota({ id: "c3", numero: 3, fechaLimite: "2026-06-01", estado: "pendiente" }),
    ];

    const proxima = getNextPayment(cuotas);

    expect(proxima).toBeDefined();
    expect(proxima!.fechaLimite).toBe("2026-01-15"); // no gana la de menor número
    expect(proxima!.valor).toBe(3_000_000);
    expect(proxima!.id).toBe("c2"); // el id de la cuota elegida (resalte en la tabla)
  });

  it("una cuota pagada con fecha anterior no gana (se filtra)", () => {
    const cuotas: Installment[] = [
      cuota({ id: "c1", numero: 1, fechaLimite: "2026-01-01", estado: "pagada", userId: "ana", fechaPago: "2026-01-01" }),
      cuota({ id: "c2", numero: 2, fechaLimite: "2026-02-01", estado: "pendiente" }),
    ];

    const proxima = getNextPayment(cuotas);

    expect(proxima!.fechaLimite).toBe("2026-02-01");
  });

  it("sin pendientes → undefined", () => {
    expect(getNextPayment([])).toBeUndefined();

    const pagadas: Installment[] = [
      cuota({ id: "c1", numero: 1, fechaLimite: "2026-01-01", estado: "pagada", userId: "ana", fechaPago: "2026-01-01" }),
    ];
    expect(getNextPayment(pagadas)).toBeUndefined();
  });

  it("empate de fecha → gana la de menor numero", () => {
    const cuotas: Installment[] = [
      cuota({ id: "c2", numero: 2, fechaLimite: "2026-02-01", estado: "pendiente" }),
      cuota({ id: "c1", numero: 1, fechaLimite: "2026-02-01", estado: "pendiente" }),
    ];

    const proxima = getNextPayment(cuotas);

    expect(proxima!.fechaLimite).toBe("2026-02-01");
    // La de menor número (c1, número 1) gana el empate
    expect(getNextPayment(cuotas)).toEqual({
      id: "c1",
      valor: 3_000_000,
      fechaLimite: "2026-02-01",
      deudorId: undefined,
    });
  });

  it("el resultado expone id, valor, fechaLimite y deudorId (undefined si la cuota no lo trae)", () => {
    const conDeudor = getNextPayment([
      cuota({ id: "c1", numero: 1, fechaLimite: "2026-04-01", estado: "pendiente", deudorId: "ana" }),
    ]);

    expect(conDeudor).toEqual({
      id: "c1",
      valor: 3_000_000,
      fechaLimite: "2026-04-01",
      deudorId: "ana",
    });

    const sinDeudor = getNextPayment([
      cuota({ id: "c1", numero: 1, fechaLimite: "2026-04-01", estado: "pendiente" }),
    ]);

    expect(sinDeudor).toEqual({
      id: "c1",
      valor: 3_000_000,
      fechaLimite: "2026-04-01",
      deudorId: undefined,
    });
    expect(sinDeudor).toHaveProperty("deudorId", undefined);
    // El id es el Installment.id (no el número): la tabla lo usa para resaltar.
    expect(sinDeudor).toHaveProperty("id", "c1");
  });
});
