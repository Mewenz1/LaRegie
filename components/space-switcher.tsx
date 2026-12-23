"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { MouseEvent } from "react";
import { SpaceTabIcon, spaceTabs } from "./space-nav";

export type SpaceKey = "film" | "tv";

const SPACE_PAGES = ["/vus", "/agenda", "/notes", "/sans-compte", "/exclues", "/profil"];

function activeSpace(pathname: string, type: string | null): SpaceKey | null {
  if (pathname.startsWith("/series")) return "tv";
  if (pathname.startsWith("/films")) return "film";
  if (SPACE_PAGES.some((p) => pathname.startsWith(p))) {
    return type === "tv" || type === "series" ? "tv" : "film";
  }
  return null;
}

/** Onglet de l'espace en cours, pour la barre du bas sur mobile. */
function activeTabOf(pathname: string): string | undefined {
  if (pathname.startsWith("/agenda")) return "agenda";
  if (pathname.startsWith("/notes")) return "notes";
  if (pathname.startsWith("/sans-compte")) return "genres";
  if (pathname.startsWith("/watchlist")) return "watchlist";
  if (/^\/(films|series)(\/(genre|pays|continent)\/|$)/.test(pathname)) return "reco";
  return undefined;
}

/** Même page, mais dans l'autre espace (films ↔ séries). */
function targetHref(space: SpaceKey, pathname: string, params: URLSearchParams): string {
  const type = space === "tv" ? "tv" : "film";
  const base = space === "film" ? "/films" : "/series";

  if (pathname.startsWith("/films") || pathname.startsWith("/series")) {
    if (/^\/(films|series)\/\d+/.test(pathname)) return base;
    const rest = pathname.replace(/^\/(films|series)/, "");
    if (rest.startsWith("/genre/") || rest.startsWith("/pays/") || rest.startsWith("/continent/")) {
      const q = params.toString();
      return `${base}${rest}${q ? `?${q}` : ""}`;
    }
    return base;
  }
  if (pathname.startsWith("/vus")) {
    const q = new URLSearchParams();
    const tri = params.get("tri");
    if (tri) q.set("tri", tri);
    if (space === "tv") q.set("type", "tv");
    const s = q.toString();
    return s ? `/vus?${s}` : "/vus";
  }
  if (pathname.startsWith("/agenda")) {
    const q = new URLSearchParams();
    if (space === "tv") q.set("type", "tv");
    const mois = params.get("mois");
    if (mois) q.set("mois", mois);
    const s = q.toString();
    return s ? `/agenda?${s}` : "/agenda";
  }
  if (pathname.startsWith("/notes")) return `/notes?type=${type}`;
  if (pathname.startsWith("/sans-compte")) return `/sans-compte?type=${type}`;
  if (pathname.startsWith("/exclues")) return `/exclues?type=${type}`;
  if (pathname.startsWith("/profil")) return type === "tv" ? "/profil?type=tv" : "/profil";
  return base;
}

function Icon({ kind }: { kind: SpaceKey }) {
  if (kind === "film") {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="7" width="18" height="12" rx="2" />
      <path d="M8 3l4 4 4-4" />
    </svg>
  );
}

/** Pastille de choix Films / Séries, fixée en bas de l'écran. */
export function SpaceSwitchPill({
  active,
  filmHref,
  tvHref,
  ariaLabel,
  activeTab,
  onSelect,
}: {
  active: SpaceKey;
  filmHref: string;
  tvHref: string;
  ariaLabel: string;
  /** Onglet de la barre du bas à mettre en avant (mobile) : reco, agenda, notes, genres ou watchlist. */
  activeTab?: string;
  onSelect?: (key: SpaceKey, event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const isTv = active === "tv";

  return (
    <>
    {/* Ordinateur : pastille flottante Films / Séries en bas de l'écran. */}
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 hidden justify-center px-4 sm:flex">
      <nav
        aria-label={ariaLabel}
        className="pointer-events-auto relative flex items-center gap-1 rounded-full border border-line bg-nav p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        <span
          aria-hidden="true"
          className="absolute bottom-1.5 left-1.5 top-1.5 w-[calc(50%-0.5rem)] rounded-full transition-transform duration-300 ease-out"
          style={{
            opacity: 1,
            transform: isTv ? "translateX(calc(100% + 0.25rem))" : "translateX(0)",
            backgroundImage: isTv
              ? "linear-gradient(90deg, #ff4fae 0%, #a56bff 100%)"
              : "linear-gradient(90deg, #3462f0 0%, #4fc9c4 100%)",
            boxShadow: isTv ? "0 0 24px rgba(255, 79, 174, 0.45)" : "0 0 24px rgba(79, 201, 196, 0.42)",
          }}
        />
        {(
          [
            ["film", "Films", filmHref],
            ["tv", "Séries", tvHref],
          ] as const
        ).map(([key, label, href]) => {
          const isActive = active === key;
          return (
            <Link
              key={key}
              href={href}
              aria-current={isActive ? "page" : undefined}
              onClick={(e) => onSelect?.(key, e)}
              className={`relative z-10 inline-flex min-w-[6.5rem] items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-300 ${
                isActive ? "text-ink" : "text-muted hover:text-fg"
              }`}
            >
              <Icon kind={key} />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
    {/* Mobile : barre fixée en bas, avec le choix Films / Séries au-dessus des onglets de l'espace. */}
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden">
      <div className="pointer-events-auto mx-auto flex w-full max-w-md flex-col gap-1.5 rounded-panel border border-line bg-nav p-1.5 shadow-[0_-10px_36px_rgba(0,0,0,0.5)] backdrop-blur-xl">
        <nav
          aria-label={ariaLabel}
          className="mx-auto flex items-center gap-0.5 rounded-pill border border-line bg-panel p-0.5"
        >
          {(
            [
              ["film", "Films", filmHref],
              ["tv", "Séries", tvHref],
            ] as const
          ).map(([key, label, href]) => {
            const isActive = active === key;
            return (
              <Link
                key={key}
                href={href}
                aria-current={isActive ? "page" : undefined}
                onClick={(e) => onSelect?.(key, e)}
                className={`inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-[11px] font-semibold transition-colors duration-200 ${
                  isActive ? "chip-active" : "text-muted hover:text-fg"
                }`}
              >
                <Icon kind={key} />
                {label}
              </Link>
            );
          })}
        </nav>
        <nav
          aria-label={isTv ? "Espace séries" : "Espace films"}
          className="flex items-stretch gap-1"
        >
          {spaceTabs(active).map((tab) => (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={activeTab === tab.key ? "page" : undefined}
              aria-label={tab.label}
              className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-pill px-1 py-1.5 text-[10px] leading-none transition-colors duration-200 ${
                activeTab === tab.key ? "chip-active" : "text-muted hover:text-fg"
              }`}
            >
              <SpaceTabIcon name={tab.key} />
              <span className="max-w-full truncate">{tab.short}</span>
            </Link>
          ))}
        </nav>
      </div>
    </div>
    </>
  );
}

/** Sélecteur flottant animé pour passer de l'espace films à l'espace séries. */
export function SpaceSwitcher() {
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const router = useRouter();
  const active = activeSpace(pathname, params.get("type"));
  if (!active) return null;

  const search = new URLSearchParams(params.toString());

  return (
    <SpaceSwitchPill
      active={active}
      filmHref={targetHref("film", pathname, search)}
      tvHref={targetHref("tv", pathname, search)}
      ariaLabel="Passer de l'espace films à l'espace séries"
      activeTab={activeTabOf(pathname)}
      onSelect={(key) => {
        if (key === active) router.refresh();
      }}
    />
  );
}
