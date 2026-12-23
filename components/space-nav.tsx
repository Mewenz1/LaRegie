import Link from "next/link";
import type { MediaKind } from "@/lib/types";

/** Liens vers toutes les pages d'un espace (films ou séries). */
export function SpaceNav({ kind, active }: { kind: MediaKind; active?: string }) {
  const base = kind === "film" ? "/films" : "/series";
  const watchlistHref = kind === "film" ? "/watchlist" : "/watchlist/series";
  const items = [
    { key: "reco", href: base, label: "Recommandations" },
    { key: "agenda", href: `/agenda?type=${kind}`, label: "Agenda" },
    { key: "notes", href: `/notes?type=${kind}`, label: "Noter" },
    { key: "genres", href: `/sans-compte?type=${kind}`, label: "Par genre" },
    { key: "watchlist", href: watchlistHref, label: "Watchlist" },
  ];
  return (
    <nav
      className="flex flex-nowrap gap-1 overflow-x-auto sm:flex-wrap sm:gap-1.5 sm:overflow-visible"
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
