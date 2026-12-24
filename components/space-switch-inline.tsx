"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { spaceSwitchTarget } from "./space-switcher";
import type { SpaceKey } from "./space-switcher";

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

/** Choix Films / Séries en haut de la page, sur mobile seulement. */
export function SpaceSwitchInline({
  kind,
  filmHref,
  tvHref,
  ariaLabel = "Passer de l'espace films à l'espace séries",
}: {
  kind: SpaceKey;
  filmHref?: string;
  tvHref?: string;
  ariaLabel?: string;
}) {
  const pathname = usePathname() ?? "";
  const film = filmHref ?? spaceSwitchTarget("film", pathname);
  const tv = tvHref ?? spaceSwitchTarget("tv", pathname);
  return (
    <nav
      aria-label={ariaLabel}
      className="mx-auto flex w-fit items-center gap-1 rounded-full border border-line bg-panel p-1 shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:hidden"
    >
      {(
        [
          ["film", "Films", film],
          ["tv", "Séries", tv],
        ] as const
      ).map(([key, label, href]) => {
        const isActive = kind === key;
        return (
          <Link
            key={key}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold transition-all duration-200 ${
              isActive ? "chip-active shadow-[0_4px_16px_rgba(0,0,0,0.35)]" : "text-muted hover:text-fg"
            }`}
          >
            <Icon kind={key} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
