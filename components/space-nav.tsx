import Link from "next/link";
import type { MediaKind } from "@/lib/types";

type ItemKey = "reco" | "agenda" | "notes" | "genres" | "watchlist";

/** Icônes des onglets de la barre mobile (même trait que le reste du site). */
function TabIcon({ name }: { name: ItemKey }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "h-[18px] w-[18px]",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "reco") {
    return (
      <svg {...common}>
        <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z" />
        <path d="M18.5 15.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8.8-1.9z" />
      </svg>
    );
  }
  if (name === "agenda") {
    return (
      <svg {...common}>
        <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
        <path d="M3.5 9.5h17M8 3v4M16 3v4" />
      </svg>
    );
  }
  if (name === "notes") {
    return (
      <svg {...common}>
        <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5z" />
      </svg>
    );
  }
  if (name === "genres") {
    return (
      <svg {...common}>
        <path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z" />
        <circle cx="7.5" cy="7.5" r="1.4" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M6 3.5h12v17l-6-3.8-6 3.8v-17z" />
    </svg>
  );
}

/** Liens vers toutes les pages d'un espace (films ou séries). */
export function SpaceNav({ kind, active }: { kind: MediaKind; active?: string }) {
  const base = kind === "film" ? "/films" : "/series";
  const watchlistHref = kind === "film" ? "/watchlist" : "/watchlist/series";
  const label = kind === "film" ? "Espace films" : "Espace séries";
  const items: { key: ItemKey; href: string; label: string; short: string }[] = [
    { key: "reco", href: base, label: "Recommandations", short: "Recos" },
    { key: "agenda", href: `/agenda?type=${kind}`, label: "Agenda", short: "Agenda" },
    { key: "notes", href: `/notes?type=${kind}`, label: "Noter", short: "Noter" },
    { key: "genres", href: `/sans-compte?type=${kind}`, label: "Par genre", short: "Genres" },
    { key: "watchlist", href: watchlistHref, label: "Watchlist", short: "À voir" },
  ];
  return (
    <>
      {/* Mobile : barre d'onglets pleine largeur, une icône et un mot court par page. */}
      <nav
        className="flex items-stretch gap-1 rounded-pill border border-line bg-panel p-1 sm:hidden"
        aria-label={label}
      >
        {items.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={active === item.key ? "page" : undefined}
            aria-label={item.label}
            className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-pill px-1 py-1.5 text-[10px] leading-none transition-colors duration-200 ${
              active === item.key ? "chip-active" : "text-muted hover:text-fg"
            }`}
          >
            <TabIcon name={item.key} />
            <span className="max-w-full truncate">{item.short}</span>
          </Link>
        ))}
      </nav>
      {/* Ordinateur : les liens en pastilles, comme avant. */}
      <nav className={`hidden flex-nowrap gap-1.5 sm:flex sm:flex-wrap`} aria-label={label}>
        {items.map((item) => (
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
