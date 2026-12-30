"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { HeaderSearch } from "./header-search";
import { spaceTabs } from "./space-tab-items";

const SPACE_PAGES = ["/films", "/series", "/vus", "/en-cours", "/a-l-arret", "/prochainement", "/stats", "/agenda", "/notes", "/sans-compte", "/exclues", "/profil", "/watchlist", "/personnes"];

/** Espace et onglet en cours, pour la barre transparente de l'en-tête sur ordinateur. */
function headerSpace(pathname: string, search: string): { kind: "film" | "tv"; active?: string } | null {
  if (!SPACE_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;
  const type = new URLSearchParams(search).get("type");
  const kind: "film" | "tv" =
    pathname.startsWith("/series") ||
    pathname.startsWith("/watchlist/series") ||
    pathname.startsWith("/en-cours") ||
    pathname.startsWith("/a-l-arret") ||
    pathname.startsWith("/prochainement") ||
    type === "tv" ||
    type === "series"
      ? "tv"
      : "film";
  let active: string | undefined;
  if (pathname.startsWith("/watchlist")) active = "watchlist";
  else if (pathname.startsWith("/agenda")) active = "agenda";
  else if (pathname.startsWith("/notes")) active = "notes";
  else if (pathname.startsWith("/sans-compte")) active = "genres";
  else if (pathname.startsWith("/vus") || pathname.startsWith("/en-cours") || pathname.startsWith("/a-l-arret") || pathname.startsWith("/exclues") || pathname.startsWith("/prochainement") || pathname.startsWith("/stats")) active = "vus";
  else if (pathname === "/films" || pathname === "/series" || /^\/(films|series)\/(genre|pays|continent)\//.test(pathname)) {
    active = "reco";
  }
  return { kind, active };
}

function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="brand-faders" x1="7" y1="41" x2="41" y2="7" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: "var(--color-accent)" }} />
          <stop offset="1" style={{ stopColor: "var(--color-accent-2)" }} />
        </linearGradient>
      </defs>
      <g style={{ stroke: "var(--color-logo-track)" }} strokeWidth={2.4} strokeLinecap="round">
        <path d="M12 7v34" />
        <path d="M24 7v34" />
        <path d="M36 7v34" />
      </g>
      <g fill="url(#brand-faders)">
        <rect x="7" y="25" width="10" height="8" rx="4" />
        <rect x="19" y="10" width="10" height="8" rx="4" />
        <rect x="31" y="17.5" width="10" height="8" rx="4" />
      </g>
    </svg>
  );
}

export function SiteHeader({ upcomingCount = 0 }: { upcomingCount?: number }) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [isAccount, setIsAccount] = useState(false);
  const [pseudo, setPseudo] = useState("");
  const [email, setEmail] = useState("");
  const [statusVersion, setStatusVersion] = useState(0);
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Après un changement de profil (titre, badge…), recharge l'état du compte sans changer de page.
  useEffect(() => {
    const refresh = () => setStatusVersion((v) => v + 1);
    window.addEventListener("regie:account-updated", refresh);
    return () => window.removeEventListener("regie:account-updated", refresh);
  }, []);

  // Bouton de compte : « Créer un compte » pour un invité, menu « Mon profil » une fois connecté.
  useEffect(() => {
    let alive = true;
    fetch("/api/account/status")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (json: {
          viewer?: {
            kind?: string;
            displayName?: string | null;
            email?: string | null;
          } | null;
        } | null) => {
          if (!alive) return;
          setIsAccount(json?.viewer?.kind === "account");
          setPseudo(json?.viewer?.displayName?.trim() ?? "");
          setEmail(json?.viewer?.email ?? "");
        },
      )
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pathname, statusVersion]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Le type d'espace (film ou série) peut changer sans changer de page : on suit la barre d'adresse.
  useEffect(() => {
    const sync = () => {
      const current = window.location.search;
      setSearch((prev) => (prev === current ? prev : current));
    };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  });

  useEffect(() => {
    if (!menuOpen) return;
    function onDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  function currentSpaceType(): "tv" | "film" {
    if (pathname.startsWith("/series") || pathname.startsWith("/watchlist/series") || pathname.startsWith("/en-cours") || pathname.startsWith("/a-l-arret") || pathname.startsWith("/prochainement")) return "tv";
    if (pathname.startsWith("/films")) return "film";
    if (typeof window !== "undefined") {
      const type = new URLSearchParams(window.location.search).get("type");
      if (type === "tv" || type === "series") return "tv";
    }
    return "film";
  }

  const spaceKind = currentSpaceType();
  const profileHref = spaceKind === "tv" ? "/profil?type=tv" : "/profil";
  const statsHref = spaceKind === "tv" ? "/stats?type=tv" : "/stats";
  const watchlistHref = spaceKind === "tv" ? "/watchlist/series" : "/watchlist";
  const recoHref = spaceKind === "tv" ? "/series" : "/films";
  const space = headerSpace(pathname, search);

  function goEdit() {
    const suffix = spaceKind === "tv" ? "?type=tv" : "";
    setMenuOpen(false);
    router.push(`/profil/modifier${suffix}`);
  }

  async function logout() {
    setMenuOpen(false);
    await fetch("/api/account/logout", { method: "POST" }).catch(() => undefined);
    setIsAccount(false);
    setPseudo("");
    setEmail("");
    router.push("/");
    router.refresh();
  }

  return (
    <header className="relative z-40">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-5">
        <Link href="/" className="flex shrink-0 items-center gap-2 sm:gap-2.5" aria-label="La Régie, accueil">
          <LogoMark className="h-5 w-5 shrink-0 sm:h-7 sm:w-7" />
          {/* Sous 360 px, seul le logo reste : la place manque pour le nom et les deux boutons de compte. */}
          <span className="hidden whitespace-nowrap font-display text-[19px] uppercase leading-none tracking-[0.01em] text-fg min-[360px]:inline sm:text-[25px]">
            La Régie
          </span>
          <span className="hidden text-[10px] uppercase tracking-[0.14em] text-faint sm:inline lg:hidden xl:inline">
            films &amp; séries
          </span>
        </Link>
        {space && (
          <nav
            aria-label={space.kind === "film" ? "Espace films" : "Espace séries"}
            className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 lg:flex"
          >
            {spaceTabs(space.kind).map((item) => {
              const on = space.active === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  prefetch={false}
                  aria-current={on ? "page" : undefined}
                  className={`relative whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors duration-200 [text-shadow:0_1px_10px_rgba(0,0,0,0.65)] ${
                    on ? "text-fg" : "text-fg/70 hover:text-accent"
                  }`}
                >
                  {item.label}
                  {on && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 -bottom-0.5 h-[2px] rounded-full bg-gradient-to-r from-accent to-accent-2"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        )}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {upcomingCount > 0 && (
            <Link
              href="/prochainement?type=tv"
              title={`${upcomingCount} série${upcomingCount > 1 ? "s" : ""} avec une sortie cette semaine`}
              className="hidden items-center gap-1.5 rounded-full border border-line bg-nav px-2.5 py-1.5 text-[11px] font-semibold text-fg shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-xl transition-colors duration-200 hover:border-accent hover:text-accent sm:inline-flex"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
                <path d="M3.5 9.5h17M8 3v4M16 3v4" />
              </svg>
              <span className="tabular-nums">{upcomingCount}</span>
              <span className="hidden xl:inline">cette semaine</span>
              <span className="sr-only">Prochainement</span>
            </Link>
          )}
          <HeaderSearch />
        {isAccount ? (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-nav py-1 pl-1.5 pr-2.5 text-sm font-semibold text-fg shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-xl transition-colors duration-200 hover:border-accent hover:text-accent sm:pr-3.5"
            >
              <span
                aria-hidden="true"
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent to-accent-2 text-[11px] font-bold text-ink"
              >
                {(pseudo || "M").slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-[5.5rem] truncate sm:max-w-[9rem]">{pseudo || "Mon profil"}</span>
              <span className="sr-only">Mon profil</span>
              <svg
                viewBox="0 0 24 24"
                className={`h-3.5 w-3.5 transition-transform duration-200 ${menuOpen ? "rotate-180" : ""}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-panel border border-line bg-panel-solid/95 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/80 to-transparent"
                />
                <div className="flex items-center gap-2.5 border-b border-line-soft px-3.5 pb-3 pt-3">
                  <span
                    aria-hidden="true"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent to-accent-2 font-display text-base text-ink"
                  >
                    {(pseudo || "M").slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-display text-lg uppercase leading-none tracking-wide text-fg">
                      {pseudo || "Mon profil"}
                    </span>
                    {email && <span className="mt-1 block truncate text-[11px] text-faint">{email}</span>}
                  </span>
                </div>
                <div className="p-1.5">
                  <Link
                    href={profileHref}
                    role="menuitem"
                    className="group flex items-center gap-2.5 rounded-card px-3 py-2 text-sm text-fg transition-colors duration-200 hover:bg-raised hover:text-accent"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-faint transition-colors duration-200 group-hover:text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4 21a8 8 0 0116 0" />
                    </svg>
                    Mon profil
                  </Link>
                  <Link
                    href={statsHref}
                    role="menuitem"
                    className="group flex items-center gap-2.5 rounded-card px-3 py-2 text-sm text-fg transition-colors duration-200 hover:bg-raised hover:text-accent"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-faint transition-colors duration-200 group-hover:text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
                    </svg>
                    Mes statistiques
                  </Link>
                  <Link
                    href={watchlistHref}
                    role="menuitem"
                    className="group flex items-center gap-2.5 rounded-card px-3 py-2 text-sm text-fg transition-colors duration-200 hover:bg-raised hover:text-accent"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-faint transition-colors duration-200 group-hover:text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 4h12a1 1 0 011 1v15l-7-4-7 4V5a1 1 0 011-1z" />
                    </svg>
                    Watchlist
                  </Link>
                  <Link
                    href={recoHref}
                    role="menuitem"
                    className="group flex items-center gap-2.5 rounded-card px-3 py-2 text-sm text-fg transition-colors duration-200 hover:bg-raised hover:text-accent"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-faint transition-colors duration-200 group-hover:text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.2 9.4l6.1-.9z" />
                    </svg>
                    Recommandations
                  </Link>
                  <Link
                    href={`/sans-compte${spaceKind === "tv" ? "?type=tv" : ""}`}
                    className="group flex items-center gap-2.5 rounded-card px-3 py-2 text-sm text-fg transition-colors duration-200 hover:bg-raised hover:text-accent sm:hidden"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-faint transition-colors duration-200 group-hover:text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z" />
                      <circle cx="7.5" cy="7.5" r="1.2" />
                    </svg>
                    Par genre
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={goEdit}
                    className="group flex w-full items-center gap-2.5 rounded-card px-3 py-2 text-left text-sm text-fg transition-colors duration-200 hover:bg-raised hover:text-accent"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-faint transition-colors duration-200 group-hover:text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
                    </svg>
                    Modifier mon profil
                  </button>
                </div>
                <div className="border-t border-line-soft p-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void logout()}
                    className="group flex w-full items-center gap-2.5 rounded-card px-3 py-2 text-left text-sm text-accent-2 transition-colors duration-200 hover:bg-accent-2/10"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 opacity-75" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
                      <path d="M16 17l5-5-5-5" />
                      <path d="M21 12H9" />
                    </svg>
                    Se déconnecter
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/compte?mode=login"
              className="whitespace-nowrap rounded-full border border-line px-2.5 py-1.5 text-[11px] text-muted transition-colors duration-200 hover:border-accent hover:text-fg sm:px-3.5 sm:text-sm"
            >
              Se connecter
            </Link>
            <Link
              href="/compte"
              className="whitespace-nowrap rounded-full bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 sm:px-3.5 sm:text-sm"
            >
              Créer un compte
            </Link>
          </div>
        )}
        </div>
      </div>
    </header>
  );
}
