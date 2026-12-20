"use client";

import { useState } from "react";

/**
 * Cinq étoiles cliquables par demi-étoile (0,5 à 5) sur ordinateur.
 * Clic sur la moitié gauche d'une étoile = demi-étoile, moitié droite = étoile entière.
 * Sur mobile (écran étroit), un curseur de 0 à 5 par pas de 0,5 est plus facile au doigt.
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
  const steps = Math.max(0, Math.min(10, Math.round(value * 2)));

  function halfFromEvent(e: React.MouseEvent<HTMLButtonElement>, star: number): number {
    const rect = e.currentTarget.getBoundingClientRect();
    const leftHalf = e.clientX - rect.left < rect.width / 2;
    return leftHalf ? star - 0.5 : star;
  }

  return (
    <div className="flex w-full min-w-0 flex-col items-stretch sm:w-auto sm:flex-row sm:items-center">
      <div
        className="hidden items-center gap-0.5 sm:flex"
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
              className={`relative inline-flex items-center justify-center px-0.5 leading-none transition-colors duration-150 disabled:opacity-50 ${sizeClass}`}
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

      {/* Mobile : curseur simple, par demi-étoile. */}
      <div className="flex w-full min-w-0 items-center gap-2 sm:hidden">
        <input
          type="range"
          min={0}
          max={10}
          step={1}
          value={steps}
          disabled={disabled}
          onChange={(e) => onSelect(Number(e.target.value) / 2)}
          aria-label={label}
          aria-valuetext={steps === 0 ? "Pas de note" : `${(steps / 2).toLocaleString("fr-FR")} étoiles sur 5`}
          className="range-pref min-w-0 flex-1 disabled:opacity-50"
        />
        <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted" aria-hidden="true">
          {steps === 0 ? "—" : `${(steps / 2).toLocaleString("fr-FR")}/5`}
        </span>
      </div>
    </div>
  );
}
