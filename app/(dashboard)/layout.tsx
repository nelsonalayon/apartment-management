import { Header } from "@/components/dashboard/header";

/**
 * Shell del dashboard (route group: no cambia las URLs).
 * El Header se monta UNA sola vez aquí; el contenido entra por streaming
 * detrás de <Suspense> que vive dentro de Header (Cache Components).
 * La promesa de apartamentos se crea DENTRO de ese límite y tras
 * await connection() (request time): el build no consulta la BD (CA-20.2).
 */
export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Header />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
        {children}
      </main>
    </>
  );
}
