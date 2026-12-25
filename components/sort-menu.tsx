"use client";

import Link from "next/link";
import { useRef } from "react";

export type SortMenuOption<T extends string> = { key: T; label: string };

/**
 * Menu déroulant de tri, avec l'habillage du menu du profil dans l'en-tête.
 * Deux modes : `hrefs` (liens déjà calculés côté serveur, tri dans l'URL) ou `onSelect` (tri dans la page).
 * Le menu se ferme au clic sur un choix, et au clic ailleurs (DetailsAutoClose).
 */
export function SortMenu<T extends string>({
  value,
  options,
  hrefs,
  onSelect,
  label = "Trier par",
  ariaLabel = "Trier",
  className = "",
}: {
  value: T;
  options: SortMenuOption<T>[];
  hrefs?: Partial<Record<T, string>>;
  onSelect?: (key: T) => void;
  label?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const active = options.find((o) => o.key === value) ?? options[options.length - 1];
  const close = () => ref.current?.removeAttribute("open");
  const itemClass = (on: boolean) =>
    `block w-full rounded-card px-3 py-2 text-left text-sm transition-colors duration-200 hover:bg-raised hover:text-accent ${
      on ? "bg-raised font-semibold text-accent" : "text-fg"
    }`;

  return (
    <details
      ref={ref}
      data-menu=""
      className={`group relative min-w-0 max-w-full shrink-0 ${className}`}
    >
      <summary
        className="chip max-w-full cursor-pointer list-none items-center gap-2 px-3 py-1.5 text-[12px] [&::-webkit-details-marker]:hidden"
        aria-label={`${label} : ${active?.label ?? ""}`}
      >
        <span className="truncate">
          {label} : {active?.label}
        </span>
        <span aria-hidden="true" className="text-faint transition-transform duration-200 group-open:rotate-180">
          ▾
        </span>
      </summary>
      <nav
        aria-label={ariaLabel}
        className="absolute left-0 z-30 mt-2 hidden max-h-64 w-56 max-w-[calc(100vw-2.5rem)] overflow-y-auto rounded-panel border border-line bg-panel-solid/95 p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl group-open:block"
      >
        <ul>
          {options.map((o) => {
            const on = o.key === value;
            return (
              <li key={o.key}>
                {hrefs ? (
                  <Link
                    href={hrefs[o.key] ?? "#"}
                    onClick={close}
                    aria-current={on ? "true" : undefined}
                    className={itemClass(on)}
                  >
                    {o.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onSelect?.(o.key);
                      close();
                    }}
                    aria-current={on ? "true" : undefined}
                    className={itemClass(on)}
                  >
                    {o.label}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </details>
  );
}
