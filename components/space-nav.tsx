import Link from "next/link";
import { SpaceSwitchInline } from "./space-switch-inline";
import { spaceTabs } from "./space-tab-items";
import type { MediaKind } from "@/lib/types";

/**
 * Liens vers toutes les pages d'un espace (films ou séries).
 * Sur ordinateur : les 5 liens en haut. Sur mobile : le choix Films / Séries en haut (les 5 pages sont dans la barre du bas).
 */
export function SpaceNav({
  kind,
  active,
  filmHref,
  tvHref,
}: {
  kind: MediaKind;
  active?: string;
  filmHref?: string;
  tvHref?: string;
}) {
  const label = kind === "film" ? "Espace films" : "Espace séries";
  return (
    <>
      <SpaceSwitchInline kind={kind} filmHref={filmHref} tvHref={tvHref} />
      <nav className="hidden flex-nowrap gap-1.5 sm:flex sm:flex-wrap" aria-label={label}>
        {spaceTabs(kind).map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={active === item.key ? "page" : undefined}
            className={`whitespace-nowrap px-3 py-1.5 text-xs transition-colors duration-200 ${
              active === item.key ? "chip chip-active" : "chip"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
