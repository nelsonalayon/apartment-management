import { Suspense } from "react";
import { ApartmentCard } from "@/components/dashboard/apartment-card";
import { Header } from "@/components/dashboard/header";
import { ProjectLinks } from "@/components/dashboard/project-links";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { SummaryHero } from "@/components/dashboard/summary-hero";
import { UsersSummary } from "@/components/dashboard/users-summary";
import {
  getApartments,
  getExtraPayments,
  getInstallments,
  getUsers,
} from "@/data/db";
import { requireUser } from "@/lib/session";
import {
  getApartmentSummary,
  getGeneralSummary,
  getNextPayment,
  getUserSummary,
} from "@/lib/calculations";

/**
 * Dashboard principal (Server Component).
 * Los datos reales se leen de MySQL en cada request: el shell (Header)
 * se sirve al instante y el contenido entra por streaming detrás de
 * <Suspense> (patrón de Cache Components para datos frescos).
 */
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
      <Header />
        <div className="flex flex-col gap-1.5">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Proyecto Elemental
        </h1>
        <p className="text-muted-foreground">
          Estado de los pagos de los apartamentos 
        </p>
        <ProjectLinks />
      </div>

      <Suspense fallback={<DashboardLoading />}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

/** Mientras la BD responde, el shell ya está en pantalla. */
function DashboardLoading() {
  return (
    <section
      className="flex flex-col gap-8"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Cargando datos de la base de datos...</span>
      <div className="h-44 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
      <div className="h-24 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-56 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
        <div className="h-56 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
      </div>
    </section>
  );
}

/** Consulta la BD y arma los resúmenes con cálculos puros. */
async function DashboardContent() {
  // Sin sesión válida no hay dashboard (detrás de <Suspense>, como
  // exige Cache Components para leer cookies()).
  await requireUser();

  const [apartments, users, installments, extras] = await Promise.all([
    getApartments(),
    getUsers(),
    getInstallments(),
    getExtraPayments(),
  ]);

  const general = getGeneralSummary(apartments, installments, extras);
  const apartmentSummaries = apartments.map((apartment) =>
    getApartmentSummary(apartment, installments, extras)
  );

  // Para resolver el deudor de la próxima cuota → nombre visible.
  const nombresById = new Map(users.map((u) => [u.id, u.nombre]));

  const userSummaries = users.map((user) =>
    getUserSummary(user, installments, extras)
  );

  return (
    <>
      {/* ---------- Resumen general (hero + franja de stats) ---------- */}
      <section className="flex flex-col gap-4" aria-label="Resumen general">
        <SummaryHero summary={general} />
        <SummaryCards summary={general} />
      </section>

      {/* ---------- Apartamentos ---------- */}
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold tracking-tight">Apartamentos</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {apartmentSummaries.map((summary) => {
            const proxima = getNextPayment(
              installments.filter((i) => i.apartmentId === summary.apartment.id)
            );
            return (
              <ApartmentCard
                key={summary.apartment.id}
                summary={summary}
                proximoPago={
                  proxima && {
                    valor: proxima.valor,
                    fechaLimite: proxima.fechaLimite,
                    usuarioNombre: proxima.deudorId
                      ? nombresById.get(proxima.deudorId)
                      : undefined,
                  }
                }
              />
            );
          })}
        </div>
      </section>

      {/* ---------- Usuarios ---------- */}
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold tracking-tight">Usuarios</h2>
        <UsersSummary summaries={userSummaries} apartments={apartments} />
      </section>
    </>
  );
}
