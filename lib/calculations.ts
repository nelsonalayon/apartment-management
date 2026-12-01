import type { Apartment, ExtraPayment, Installment, User } from "./types";

/**
 * Cálculos automáticos del MVP.
 *
 * Todas las funciones son puras: reciben datos y devuelven resultados.
 * Todo se deriva de las cuotas (installments) y de los pagos
 * adicionales (extras), así que si los datos cambian, los resúmenes
 * se actualizan solos.
 */

/** Resumen de un apartamento. */
export type ApartmentSummary = {
  apartment: Apartment;
  totalCuotas: number;
  cuotasPagadas: number;
  cuotasPendientes: number;
  /**
   * Valor total MOSTRADO del apartamento: `apartment.valorTotal` + la
   * suma de los pagos adicionales con `aumentaPrecio: true` (p. ej.
   * "reforma escriturable"), que aumentan el precio del inmueble.
   * Los extras sin ese flag (separación) no lo modifican.
   */
  valorTotal: number;
  /**
   * Cuota inicial MOSTRADA (objetivo efectivo): `apartment.cuotaInicial`
   * + los extras con `aumentaPrecio: true`. Es el denominador real del
   * avance y el objetivo de la UI; no es `valorPagado + valorPendiente`
   * porque el pendiente está topado a 0 (con sobre-pago esa suma falla).
   */
  cuotaInicial: number;
  valorPagado: number;
  valorPendiente: number;
  /** Porcentaje de avance (0 a 100, nunca mayor a 100). */
  avance: number;
};

/** Resumen de un usuario. */
export type UserSummary = {
  user: User;
  cuotasPagadas: number;
  totalPagado: number;
  /** Ids de los apartamentos a los que ha pagado. */
  apartamentos: string[];
};

/** Resumen general del dashboard. */
export type GeneralSummary = {
  totalApartamentos: number;
  totalCuotaInicial: number;
  totalPagado: number;
  totalPendiente: number;
  cuotasPagadas: number;
  cuotasPendientes: number;
  /** Porcentaje de avance general (0 a 100). */
  avance: number;
};

/**
 * Suma de los pagos adicionales del apartamento que AUMENTAN el precio
 * (`aumentaPrecio: true`). Los extras sin ese flag (separación) no
 * modifican precios; solo cuentan como dinero pagado.
 */
function aumentoDePrecio(
  apartment: Apartment,
  extras: ExtraPayment[]
): number {
  return extras
    .filter((extra) => extra.apartmentId === apartment.id && extra.aumentaPrecio)
    .reduce((total, extra) => total + extra.monto, 0);
}

/**
 * Calcula el resumen de un apartamento a partir de sus cuotas.
 * - valorTotal = apartment.valorTotal + los extras con `aumentaPrecio`
 *   (los extras "con aumento" encarecen el inmueble).
 * - valorPagado = suma de las cuotas PAGADAS + TODOS los pagos
 *   adicionales del apartamento (los pendientes no cuentan).
 * - cuotaInicial efectiva (objetivo) = apartment.cuotaInicial + los
 *   extras con `aumentaPrecio`; sobre ella se calcula el pendiente.
 * - valorPendiente = cuotaInicial efectiva - valorPagado (nunca negativo).
 * - avance = valorPagado / cuotaInicial efectiva * 100 (máximo 100%).
 */
export function getApartmentSummary(
  apartment: Apartment,
  installments: Installment[],
  extras: ExtraPayment[] = []
): ApartmentSummary {
  const cuotas = installments.filter(
    (cuota) => cuota.apartmentId === apartment.id
  );
  const pagadas = cuotas.filter((cuota) => cuota.estado === "pagada");

  const valorCuotasPagadas = pagadas.reduce(
    (total, cuota) => total + cuota.valor,
    0
  );
  const extrasDelApartamento = extras.filter(
    (extra) => extra.apartmentId === apartment.id
  );
  const valorPagado =
    valorCuotasPagadas +
    extrasDelApartamento.reduce((total, extra) => total + extra.monto, 0);
  const aumentos = aumentoDePrecio(apartment, extras);
  const valorTotal = apartment.valorTotal + aumentos;
  const cuotaInicial = apartment.cuotaInicial + aumentos;
  const valorPendiente = Math.max(0, cuotaInicial - valorPagado);
  const avance =
    cuotaInicial > 0 ? Math.min(100, (valorPagado / cuotaInicial) * 100) : 0;

  return {
    apartment,
    totalCuotas: cuotas.length,
    cuotasPagadas: pagadas.length,
    cuotasPendientes: cuotas.length - pagadas.length,
    valorTotal,
    cuotaInicial,
    valorPagado,
    valorPendiente,
    avance,
  };
}

/**
 * Calcula el resumen de un usuario a partir de las cuotas que pagó
 * y los pagos adicionales que realizó.
 * No es necesario que todos los usuarios paguen lo mismo.
 */
export function getUserSummary(
  user: User,
  installments: Installment[],
  extras: ExtraPayment[] = []
): UserSummary {
  const pagadas = installments.filter(
    (cuota) => cuota.estado === "pagada" && cuota.userId === user.id
  );

  const extrasDelUsuario = extras.filter((extra) => extra.userId === user.id);
  const totalPagado =
    pagadas.reduce((total, cuota) => total + cuota.valor, 0) +
    extrasDelUsuario.reduce((total, extra) => total + extra.monto, 0);
  const apartamentos = [
    ...new Set([
      ...pagadas.map((cuota) => cuota.apartmentId),
      ...extrasDelUsuario.map((extra) => extra.apartmentId),
    ]),
  ];

  return {
    user,
    cuotasPagadas: pagadas.length,
    totalPagado,
    apartamentos,
  };
}

/**
 * Resumen de un usuario dentro de UN apartamento (página del
 * apartamento): suma solo sus cuotas pagadas y sus pagos adicionales
 * de ese apartamento. Si solo tiene extras, también aparece.
 */
export type UserApartmentSummary = {
  user: User;
  /** Cuotas pagadas por este usuario en este apartamento. */
  cuotasPagadas: number;
  /** Total pagado en este apartamento: sus cuotas + sus extras. */
  totalPagado: number;
  /** true si tiene al menos un pago (cuota o extra) en este apartamento. */
  tienePagos: boolean;
};

/**
 * Calcula lo que un usuario ha pagado en un apartamento concreto.
 * Nunca mezcla montos de otro apartamento (spec RF-4/CA-4.2).
 */
export function getUserApartmentSummary(
  user: User,
  apartment: Apartment,
  installments: Installment[],
  extras: ExtraPayment[]
): UserApartmentSummary {
  const pagadas = installments.filter(
    (cuota) =>
      cuota.apartmentId === apartment.id &&
      cuota.estado === "pagada" &&
      cuota.userId === user.id
  );
  const extrasDelUsuario = extras.filter(
    (extra) => extra.apartmentId === apartment.id && extra.userId === user.id
  );

  const totalPagado =
    pagadas.reduce((total, cuota) => total + cuota.valor, 0) +
    extrasDelUsuario.reduce((total, extra) => total + extra.monto, 0);

  return {
    user,
    cuotasPagadas: pagadas.length,
    totalPagado,
    tienePagos: pagadas.length > 0 || extrasDelUsuario.length > 0,
  };
}

/**
 * Calcula el resumen general de todos los apartamentos, cuotas
 * y pagos adicionales.
 * - totalCuotaInicial = suma de (cuotaInicial + extras con
 *   `aumentaPrecio`) de cada apartamento: los aumentos se suman UNA
 *   sola vez por apartamento.
 * - totalPagado = cuotas pagadas de todos + TODOS los extras (sin
 *   duplicarlos: cada extra cuenta una vez).
 */
export function getGeneralSummary(
  apartments: Apartment[],
  installments: Installment[],
  extras: ExtraPayment[] = []
): GeneralSummary {
  const totalCuotaInicial = apartments.reduce(
    (total, apartment) => total + apartment.cuotaInicial + aumentoDePrecio(apartment, extras),
    0
  );

  const pagadas = installments.filter((cuota) => cuota.estado === "pagada");
  const totalPagado =
    pagadas.reduce((total, cuota) => total + cuota.valor, 0) +
    extras.reduce((total, extra) => total + extra.monto, 0);
  const totalPendiente = Math.max(0, totalCuotaInicial - totalPagado);

  const avance =
    totalCuotaInicial > 0
      ? Math.min(100, (totalPagado / totalCuotaInicial) * 100)
      : 0;

  return {
    totalApartamentos: apartments.length,
    totalCuotaInicial,
    totalPagado,
    totalPendiente,
    cuotasPagadas: pagadas.length,
    cuotasPendientes: installments.length - pagadas.length,
    avance,
  };
}

/** Próxima cuota a pagar de un apartamento (la pendiente con fecha de vencimiento más próxima). */
export type NextPayment = {
  /** Installment.id de la cuota elegida (para resaltarla en la tabla). */
  id: string;
  valor: number;
  /** Fecha programada de pago (ISO "YYYY-MM-DD"). */
  fechaLimite: string;
  /** Usuario asignado a pagar (Installment.deudorId). */
  deudorId?: string;
};

/**
 * Devuelve la próxima cuota PENDIENTE por fecha de vencimiento
 * ascendente; undefined si no hay pendientes.
 *
 * No depende del calendario actual: simplemente toma la pendiente
 * con `fechaLimite` más próxima (en empate, la de menor `numero`).
 */
export function getNextPayment(
  cuotas: Installment[]
): NextPayment | undefined {
  const pendientes = cuotas
    .filter((cuota) => cuota.estado === "pendiente")
    .sort(
      (a, b) =>
        a.fechaLimite.localeCompare(b.fechaLimite) || a.numero - b.numero
    );

  const proxima = pendientes[0];
  if (!proxima) return undefined;

  return {
    id: proxima.id,
    valor: proxima.valor,
    fechaLimite: proxima.fechaLimite,
    deudorId: proxima.deudorId,
  };
}
