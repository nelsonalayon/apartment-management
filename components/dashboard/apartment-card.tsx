import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ApartmentSummary } from "@/lib/calculations";
import { formatCOP, formatPercent, formatDate } from "@/lib/format";
import { ProgressBar } from "./progress-bar";
import { cn } from "cn";

/** Dato pequeño (etiqueta + valor) usado dentro de la tarjeta. */
function Info({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn("font-medium tabular-nums", className)}>{value}</span>
    </div>
  );
}

/** Tarjeta de apartamento: el porcentaje de avance es el protagonista. */
export function ApartmentCard({
  summary,
  proximoPago,
}: {
  summary: ApartmentSummary;
  /** Próxima cuota pendiente; sin ella se muestran guiones en los 3 campos. */
  proximoPago?: {
    valor: number;
    /** Fecha programada de pago (ISO "YYYY-MM-DD"). */
    fechaLimite: string;
    /** Nombre del usuario asignado a pagar; sin coincidencia → guion. */
    usuarioNombre?: string;
  };
}) {
  const { apartment } = summary;

  return (
    <Link
      href={`/apartment/${apartment.codigo}`}
      className="group block w-full rounded-xl border border-transparent transition-transform duration-200 hover:scale-105 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Card className="h-full">
      <CardHeader>
        <CardTitle>{apartment.nombre}</CardTitle>
        <CardDescription>{summary.totalCuotas} cuotas en total</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-4xl font-semibold tracking-tight tabular-nums">
              {formatPercent(summary.avance)}
            </span>
            <span className="text-sm tabular-nums text-muted-foreground">
              {summary.cuotasPagadas} de {summary.totalCuotas} pagadas
            </span>
          </div>
          <ProgressBar value={summary.avance} className="h-3" />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Info label="Valor total" value={formatCOP(apartment.valorTotal)} />
          <Info
            label="Cuota inicial"
            value={formatCOP(apartment.cuotaInicial)}
          />
          <Info
            label="Valor pagado"
            value={formatCOP(summary.valorPagado)}
            className="text-primary"
          />
          <Info
            label="Valor pendiente"
            value={formatCOP(summary.valorPendiente)}
            className="text-amber-600 dark:text-amber-400"
          />
          <Info label="Cuotas pagadas" value={String(summary.cuotasPagadas)} />
          <Info
            label="Cuotas pendientes"
            value={String(summary.cuotasPendientes)}
          />
          <Info
            label="Próximo pago"
            value={proximoPago ? formatCOP(proximoPago.valor) : "—"}
          />
          <Info
            label="Usuario a pagar"
            value={proximoPago?.usuarioNombre ?? "—"}
          />
          <Info
            label="Fecha límite de pago"
            value={proximoPago ? formatDate(proximoPago.fechaLimite) : "—"}
          />
        </div>
      </CardContent>
    </Card>
    </Link>
  );
}
