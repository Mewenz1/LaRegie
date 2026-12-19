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
  const [accountLabel, setAccountLabel] = useState("Créer un compte");

  // Bouton de compte : « Créer un compte » pour un invité, « Mon profil » une fois connecté.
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
        <Link
          href="/compte"
          className="rounded-full border border-line px-3.5 py-1.5 text-sm text-muted transition-colors duration-200 hover:border-accent hover:text-fg"
        >
          {accountLabel}
        </Link>
      </div>
    </header>
  );
}
