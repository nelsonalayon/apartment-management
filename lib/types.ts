/**
 * Tipos de la aplicación.
 * Definen la forma de los datos que usamos en todo el MVP.
 */

/** Apartamento con sus datos generales. */
export type Apartment = {
  /** Identificador único y clave de unión con las cuotas (referencia de la BD). */
  id: string;
  /** Código corto para mostrar, ej. "101" (como lo llama el negocio). */
  codigo: string;
  /** Nombre visible, ej. "Torre 1". */
  nombre: string;
  /** Valor total del apartamento en pesos. */
  valorTotal: number;
  /** Valor de la cuota inicial que se debe completar. */
  cuotaInicial: number;
  /** Número del apartamento en la ubicación (columna BD `apartamento.numeroInmueble`); sin valor si el negocio no lo registra. */
  numeroInmueble?: number;
  /** Vínculo de consignación guardado en la BD (columna `apartamento.link_consignacion`). */
  linkConsignacion?: string;
};

/** Usuario que realiza pagos. */
export type User = {
  id: string;
  nombre: string;
};

/** Estado de una cuota. */
export type InstallmentState = "pagada" | "pendiente";

/** Cuota de la cuota inicial. */
export type Installment = {
  id: string;
  /** Número de cuota dentro del apartamento (1, 2, 3...). */
  numero: number;
  /** Apartamento al que pertenece la cuota. */
  apartmentId: string;
  /** Valor de esta cuota en pesos. */
  valor: number;
  /** Fecha programada de pago (ISO "YYYY-MM-DD"). */
  fechaLimite: string;
  estado: InstallmentState;
  /** Usuario que pagó. Solo presente cuando estado === "pagada". */
  userId?: string;
  /** Usuario asignado a pagar la cuota (columna BD `quien_debe_pagar`); presente también en las pendientes. */
  deudorId?: string;
  /** Fecha en que se realizó el pago (ISO "YYYY-MM-DD"). Solo cuando está pagada. */
  fechaPago?: string;
};

/** Pago adicional que no es una cuota (separación, reformas, etc.). */
export type ExtraPayment = {
  id: string;
  /** Apartamento al que aporta. */
  apartmentId: string;
  /** Monto en pesos. */
  monto: number;
  /** Concepto del pago, ej. "separacion torre 1". */
  concepto?: string;
  /** true si este extra AUMENTA valorTotal y cuotaInicial del apartamento (concepto "reforma escriturable"); los demás (p. ej. "separación") solo cuentan como pagado. */
  aumentaPrecio?: boolean;
  /** Fecha en que se pagó (ISO "YYYY-MM-DD"). */
  fecha: string;
  /** Usuario que realizó el pago. */
  userId?: string;
};
