import { Suspense } from "react";
import { ThemeToggle } from "./theme-toggle";
import { SessionInfo } from "./session-info";

/** Encabezado principal del dashboard. */
export function Header() {
  return (
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-semibold tracking-tight">
            Proyecto Elemental
          </span>
        </div>
        <div className="flex items-center gap-2">
          {/* Lee cookies() → debe ir detrás de <Suspense> (Cache Components). */}
          <Suspense
            fallback={
              <div
                aria-busy="true"
                className="h-7 w-32 animate-pulse rounded-lg bg-muted motion-reduce:animate-none"
              />
            }
          >
            <SessionInfo />
          </Suspense>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
