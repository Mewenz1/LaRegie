"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { HeaderSearch } from "./header-search";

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
  const router = useRouter();
  const [isAccount, setIsAccount] = useState(false);
  const [pseudo, setPseudo] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Bouton de compte : « Créer un compte » pour un invité, menu « Mon profil » une fois connecté.
  useEffect(() => {
    let alive = true;
    fetch("/api/account/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { viewer?: { kind?: string; displayName?: string | null } | null } | null) => {
        if (!alive) return;
        setIsAccount(json?.viewer?.kind === "account");
        setPseudo(json?.viewer?.displayName?.trim() ?? "");
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pathname]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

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
    if (pathname.startsWith("/series") || pathname.startsWith("/watchlist/series")) return "tv";
    if (pathname.startsWith("/films")) return "film";
    if (typeof window !== "undefined") {
      const type = new URLSearchParams(window.location.search).get("type");
      if (type === "tv" || type === "series") return "tv";
    }
    return "film";
  }

  const profileHref = currentSpaceType() === "tv" ? "/profil?type=tv" : "/profil";

  function goEdit() {
    const suffix = currentSpaceType() === "tv" ? "?type=tv" : "";
    setMenuOpen(false);
    router.push(`/profil/modifier${suffix}`);
  }

  async function logout() {
    setMenuOpen(false);
    await fetch("/api/account/logout", { method: "POST" }).catch(() => undefined);
    setIsAccount(false);
    setPseudo("");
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
          <span className="hidden text-[10px] uppercase tracking-[0.14em] text-faint sm:inline">
            films &amp; séries
          </span>
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-2">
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
                className="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-panel border border-line bg-panel-solid p-1.5 shadow-2xl"
              >
                <Link
                  href={`/sans-compte${currentSpaceType() === "tv" ? "?type=tv" : ""}`}
                  role="menuitem"
                  className="block rounded-lg px-3 py-2 text-sm text-fg transition-colors duration-200 hover:bg-raised hover:text-accent sm:hidden"
                >
                  Par genre
                </Link>
                <Link
                  href={profileHref}
                  role="menuitem"
                  className="block rounded-lg px-3 py-2 text-sm text-fg transition-colors duration-200 hover:bg-raised hover:text-accent"
                >
                  Mon profil
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={goEdit}
                  className="block w-full rounded-lg px-3 py-2 text-left text-sm text-fg transition-colors duration-200 hover:bg-raised hover:text-accent"
                >
                  Modifier mon profil
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void logout()}
                  className="block w-full rounded-lg px-3 py-2 text-left text-sm text-accent-2 transition-colors duration-200 hover:bg-raised"
                >
                  Se déconnecter
                </button>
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
