import { buttonVariants } from "@/components/ui/button";

/** Links externos de documentación del proyecto (fuente única de las URLs). */
const PROJECT_LINKS = [
  {
    label: "Avance del proyecto",
    href: "https://360filmico.com/apiros/elemental/",
  },
  {
    label: "descripcion del proyecto",
    href: "https://www.elementalbogota.com/#/",
  },
] as const;

/**
 * Fila con los 2 links externos del proyecto, bajo el título del dashboard,
 * renderizados como botones (variant outline). Se abren en pestaña nueva
 * (Server Component).
 */
export function ProjectLinks() {
  return (
    <nav
      aria-label="Documentación del proyecto"
      className="flex flex-wrap gap-2"
    >
      {PROJECT_LINKS.map((link) => (
        <a
          key={link.href}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "default", size: "sm" })}
        >
          {link.label}
        </a>
      ))}
    </nav>
  );
}
