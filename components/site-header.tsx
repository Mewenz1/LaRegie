"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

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

export function SiteHeader() {
  const pathname = usePathname() ?? "";
  const isSeries = pathname.startsWith("/series");
  const isFilms = pathname.startsWith("/films");
  const isWatched = pathname.startsWith("/vus");
  const isExcluded = pathname.startsWith("/exclues");
  const [accountLabel, setAccountLabel] = useState("Créer un compte");

  // Bouton de compte : « Créer un compte » pour un invité, « Mon compte » une fois connecté.
  useEffect(() => {
    let alive = true;
    fetch("/api/account/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { viewer?: { kind?: string } | null } | null) => {
        if (!alive) return;
        setAccountLabel(json?.viewer?.kind === "account" ? "Mon profil" : "Créer un compte");
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pathname]);

  const tab = (active: boolean) =>
    `relative inline-flex h-16 items-center px-3 text-sm transition-colors duration-200 sm:px-4 ${
      active ? "text-fg" : "text-muted hover:text-fg"
    }`;

  return (
    <header className="nav-glass sticky top-0 z-40">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
        <Link href="/" className="flex items-center gap-2.5" aria-label="La Régie, accueil">
          <LogoMark className="h-6 w-6 shrink-0 sm:h-7 sm:w-7" />
          <span className="font-display text-[22px] uppercase leading-none tracking-[0.01em] text-fg sm:text-[25px]">
            La Régie
          </span>
          <span className="hidden text-[10px] uppercase tracking-[0.14em] text-faint sm:inline">
            films &amp; séries
          </span>
        </Link>
        <nav aria-label="Navigation principale" className="flex items-center gap-1">
          <Link href="/films" className={tab(isFilms)} aria-current={isFilms ? "page" : undefined}>
            Films
            {isFilms && <span aria-hidden="true" className="tab-underline" />}
          </Link>
          <Link href="/vus" className={tab(isWatched)} aria-current={isWatched ? "page" : undefined}>
            Vus
            {isWatched && <span aria-hidden="true" className="tab-underline" />}
          </Link>
          <Link href="/series" className={tab(isSeries)} aria-current={isSeries ? "page" : undefined}>
            Séries
            {isSeries && <span aria-hidden="true" className="tab-underline" />}
          </Link>
          <span className="hidden sm:inline-flex">
            <Link href="/exclues" className={tab(isExcluded)} aria-current={isExcluded ? "page" : undefined}>
              Exclus
              {isExcluded && <span aria-hidden="true" className="tab-underline" />}
            </Link>
          </span>
          <Link
            href="/compte"
            className="ml-2 hidden rounded-full border border-line px-3.5 py-1.5 text-sm text-muted transition-colors duration-200 hover:border-accent hover:text-fg sm:inline-flex"
          >
            {accountLabel}
          </Link>
          <Link
            href="/#analyser"
            className="ml-2 hidden rounded-full border border-line px-3.5 py-1.5 text-sm text-muted transition-colors duration-200 hover:border-accent hover:text-fg sm:inline-flex"
          >
            Analyser
          </Link>
        </nav>
      </div>
    </header>
  );
}
