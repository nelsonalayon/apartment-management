import { Header } from "@/components/dashboard/header";
import { getApartments } from "@/data/db";

/**
 * Shell del dashboard (route group: no cambia las URLs).
 * El Header se monta UNA sola vez aquí; el contenido entra por streaming
 * detrás de <Suspense> que vive dentro de Header (Cache Components).
 * La promesa de apartamentos se dispara SIN await (no se bloquea el
 * shell) y viaja al breadcrumb; si la BD está caída → [] (nunca rechaza).
 */
export default function DashboardLayout({ children }: LayoutProps<"/">) {
  const apartmentsPromise = getApartments().catch(() => []);

  return (
    <>
      <Header apartmentsPromise={apartmentsPromise} />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
        {children}
      </main>
    </>
  );
}
