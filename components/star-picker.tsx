"use client";

import { useState } from "react";

/**
 * Cinq étoiles cliquables par demi-étoile (0,5 à 5), sur ordinateur et sur mobile.
 * Clic ou appui sur la moitié gauche d'une étoile = demi-étoile, moitié droite = étoile entière.
 * Au survol, la note qui sera donnée se remplit.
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

  function halfFromEvent(e: React.MouseEvent<HTMLButtonElement>, star: number): number {
    const rect = e.currentTarget.getBoundingClientRect();
    const leftHalf = e.clientX - rect.left < rect.width / 2;
    return leftHalf ? star - 0.5 : star;
  }

  return (
    <div
      className="flex min-w-0 items-center gap-0.5"
      role="group"
      aria-label={label}
      onMouseLeave={() => setHover(0)}
    >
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
            className={`relative inline-flex touch-manipulation items-center justify-center px-0.5 py-0.5 leading-none transition-colors duration-150 disabled:opacity-50 ${sizeClass}`}
          >
            <span className="relative inline-block w-[1.05em] scale-[1.3] text-center">
              <span className="block text-faint" aria-hidden="true">
                ★
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 overflow-hidden text-accent"
                style={{ width: `${fill * 100}%` }}
              >
                <span className="block w-[1.05em] text-center">★</span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
