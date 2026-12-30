"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type CSSProperties, type MouseEvent } from "react";
import { SpaceTabIcon, spaceTabs } from "./space-tab-items";

export type SpaceKey = "film" | "tv";

const SPACE_PAGES = ["/vus", "/en-cours", "/a-l-arret", "/prochainement", "/stats", "/agenda", "/notes", "/sans-compte", "/exclues", "/profil"];

function activeSpace(pathname: string, type: string | null): SpaceKey | null {
  if (pathname.startsWith("/series")) return "tv";
  if (pathname.startsWith("/films")) return "film";
  if (pathname.startsWith("/en-cours") || pathname.startsWith("/a-l-arret") || pathname.startsWith("/prochainement")) return "tv";
  if (SPACE_PAGES.some((p) => pathname.startsWith(p)) || pathname.startsWith("/personnes")) {
    return type === "tv" || type === "series" ? "tv" : "film";
  }
  return null;
}

/** Onglet de l'espace en cours, pour la barre du bas sur mobile. */
function activeTabOf(pathname: string): string | undefined {
  if (
    pathname.startsWith("/vus") ||
    pathname.startsWith("/en-cours") ||
    pathname.startsWith("/a-l-arret") ||
    pathname.startsWith("/prochainement") ||
    pathname.startsWith("/exclues")
  )
    return "vus";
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
  if (pathname.startsWith("/stats")) return `/stats?type=${type}`;
  if (pathname.startsWith("/agenda")) return space === "tv" ? "/agenda?type=tv" : "/agenda";
  if (pathname.startsWith("/notes")) return `/notes?type=${type}`;
  if (pathname.startsWith("/sans-compte")) return `/sans-compte?type=${type}`;
  if (pathname.startsWith("/exclues")) return `/exclues?type=${type}`;
  if (pathname.startsWith("/profil")) return type === "tv" ? "/profil?type=tv" : "/profil";
  if (pathname.startsWith("/personnes")) return space === "tv" ? `${pathname}?type=tv` : pathname;
  return base;
}

/** Même page dans l'autre espace, sans les paramètres de la page (choix du haut sur mobile). */
export function spaceSwitchTarget(space: SpaceKey, pathname: string): string {
  return targetHref(space, pathname, new URLSearchParams());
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
  const tabs = spaceTabs(active).filter((tab) => tab.key !== "genres");
  const activeIndex = tabs.findIndex((tab) => tab.key === activeTab);
  const router = useRouter();
  // Barre repliée (icônes seules) quand on fait défiler la page vers le bas, comme sur plansommet.com.
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = Math.max(0, window.scrollY);
        const dy = y - last;
        if (y < 24) setCompact(false);
        else if (dy > 6) setCompact(true);
        else if (dy < -6) setCompact(false);
        last = y;
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Glisser vers la gauche ou la droite pour passer à l'onglet suivant ou précédent (mobile).
  useEffect(() => {
    if (activeIndex < 0) return;
    const links = spaceTabs(active).filter((tab) => tab.key !== "genres");
    let startX = 0;
    let startY = 0;
    let startedAt = 0;
    let tracking = false;
    const onStart = (e: TouchEvent) => {
      tracking = false;
      if (!window.matchMedia("(max-width: 639.98px)").matches || e.touches.length !== 1) return;
      const target = e.target instanceof Element ? e.target : null;
      const contenu = document.getElementById("contenu");
      if (!target || !contenu || !contenu.contains(target)) return;
      if (document.querySelector("[role='dialog']")) return;
      if (target.closest("nav.bottom-nav, input, textarea, select, [contenteditable='true']")) return;
      // Un carrousel ou une zone qui défile horizontalement garde son geste.
      for (let el: Element | null = target; el && el !== contenu; el = el.parentElement) {
        const s = getComputedStyle(el);
        if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 4) return;
      }
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      startedAt = Date.now();
      tracking = true;
    };
    const onEnd = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      if (Date.now() - startedAt > 700 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const next = links[activeIndex + (dx < 0 ? 1 : -1)];
      if (next) router.push(next.href);
    };
    const onCancel = () => {
      tracking = false;
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onCancel);
    };
  }, [active, activeIndex, router]);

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
    {/* Mobile : barre d'onglets flottante en bas de l'écran, avec un curseur qui glisse sous l'onglet actif. */}
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(4px_+_env(safe-area-inset-bottom))] sm:hidden">
      <nav
        aria-label={isTv ? "Espace séries" : "Espace films"}
        className={`bottom-nav pointer-events-auto${compact ? " is-compact" : ""}`}
        style={{ "--nav-index": activeIndex < 0 ? 0 : activeIndex } as CSSProperties}
      >
        <span
          aria-hidden="true"
          className={`bottom-nav-indicator${activeIndex < 0 ? " bottom-nav-indicator-off" : ""}`}
        />
        {tabs.map((tab) => {
          const on = activeTab === tab.key;
          return (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={on ? "page" : undefined}
              aria-label={tab.label}
              className={`bottom-nav-item${on ? " active" : ""}`}
            >
              <span className="bottom-nav-icon">
                <SpaceTabIcon name={tab.key} />
              </span>
              <span className="bottom-nav-label">{tab.short}</span>
            </Link>
          );
        })}
      </nav>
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
