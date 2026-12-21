"use client";

import { useId, useState } from "react";

const STAR_PATH =
  "M12 2.5l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.57l-5.9 3.1 1.13-6.57L2.45 9.44l6.6-.96L12 2.5z";

/**
 * Cinq étoiles cliquables par demi-étoile (0,5 à 5), sur ordinateur et sur mobile.
 * Clic ou appui sur la moitié gauche d'une étoile = demi-étoile, moitié droite = étoile entière.
 * Au survol, la note qui sera donnée se remplit en doré.
 */
export function StarPicker({
  value,
  disabled = false,
  onSelect,
  label = "Ma note sur 5 étoiles",
  sizeClass = "text-lg",
}: {
  /** Note actuelle, en étoiles (0 à 5, par pas de 0,5). */
  value: number;
  disabled?: boolean;
  onSelect: (stars: number) => void;
  label?: string;
  sizeClass?: string;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover > 0 ? hover : value;
  const gradId = `star-grad-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  function halfFromEvent(e: React.MouseEvent<HTMLButtonElement>, star: number): number {
    const rect = e.currentTarget.getBoundingClientRect();
    const leftHalf = e.clientX - rect.left < rect.width / 2;
    return leftHalf ? star - 0.5 : star;
  }

  return (
    <div
      className="star-picker inline-flex max-w-full flex-nowrap items-center gap-0.5"
      role="group"
      aria-label={label}
      onMouseLeave={() => setHover(0)}
    >
      <svg width="0" height="0" className="pointer-events-none absolute" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor="var(--color-star-hi)" />
            <stop offset="55%" stopColor="var(--color-star)" />
            <stop offset="100%" stopColor="var(--color-star-deep)" />
          </linearGradient>
        </defs>
      </svg>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = Math.max(0, Math.min(1, shown - (n - 1)));
        return (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onMouseEnter={(e) => setHover(halfFromEvent(e, n))}
            onMouseMove={(e) => setHover(halfFromEvent(e, n))}
            onFocus={() => setHover(n)}
            onBlur={() => setHover(0)}
            onClick={(e) => {
              const next = e.detail === 0 ? n : halfFromEvent(e, n);
              setHover(0);
              onSelect(next);
            }}
            aria-label={`Donner ${n - 0.5} ou ${n} étoile${n > 1 ? "s" : ""} sur 5`}
            title={`${n - 0.5} ou ${n} étoiles`}
            aria-pressed={value >= n}
            className={`group relative inline-flex shrink-0 touch-manipulation items-center justify-center rounded-full p-0.5 leading-none transition-transform duration-150 ease-out hover:-translate-y-0.5 hover:scale-110 active:scale-95 focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:scale-100 ${sizeClass}`}
          >
            <span className="relative block h-[1.08em] w-[1.08em]">
              <svg viewBox="0 0 24 24" className="absolute inset-0 h-full w-full" aria-hidden="true">
                <path
                  d={STAR_PATH}
                  fill="var(--color-star-empty)"
                  stroke="var(--color-star-empty-stroke)"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
              <span
                aria-hidden="true"
                className="star-fill pointer-events-none absolute inset-y-0 left-0 overflow-hidden transition-[width] duration-100 ease-out"
                style={{ width: `${fill * 100}%` }}
              >
                <svg viewBox="0 0 24 24" className="block h-full" style={{ width: "1.08em", maxWidth: "none" }}>
                  <path
                    d={STAR_PATH}
                    fill={`url(#${gradId})`}
                    stroke={`url(#${gradId})`}
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
