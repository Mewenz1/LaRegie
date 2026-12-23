import Link from "next/link";
import type { MediaKind } from "@/lib/types";

/** Liens vers toutes les pages d'un espace (films ou séries). */
export function SpaceNav({ kind, active }: { kind: MediaKind; active?: string }) {
  const base = kind === "film" ? "/films" : "/series";
  const items = [
    { key: "reco", href: base, label: "Recommandations" },
    { key: "vus", href: `/vus?type=${kind}`, label: "Vus" },
    { key: "agenda", href: `/agenda?type=${kind}`, label: "Agenda" },
    { key: "notes", href: `/notes?type=${kind}`, label: "Noter" },
    { key: "genres", href: `/sans-compte?type=${kind}`, label: "Par genre" },
    { key: "exclus", href: `/exclues?type=${kind}`, label: "Exclus" },
  ];
  return (
    <nav
      className="flex flex-nowrap gap-1 sm:flex-wrap sm:gap-1.5"
      aria-label={kind === "film" ? "Espace films" : "Espace séries"}
    >
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          aria-current={active === item.key ? "page" : undefined}
          className={`whitespace-nowrap px-1.5 py-1.5 text-[10px] transition-colors duration-200 sm:px-3 sm:text-xs ${
            active === item.key ? "chip chip-active" : "chip"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
