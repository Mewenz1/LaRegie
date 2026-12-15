"use client";

import { useState } from "react";

/**
 * Cinq étoiles cliquables. Au survol (ou au focus clavier), les étoiles se
 * remplissent de 1 à n pour montrer la note qui sera donnée.
 */
export function StarPicker({
  value,
  disabled = false,
  onSelect,
  label = "Ma note sur 5 étoiles",
  sizeClass = "text-lg",
}: {
  /** Note actuelle, en étoiles (0 à 5). */
  value: number;
  disabled?: boolean;
  onSelect: (stars: number) => void;
  label?: string;
  sizeClass?: string;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover > 0 ? hover : value;

  return (
    <div
      className="flex items-center gap-0.5"
      role="group"
      aria-label={label}
      onMouseLeave={() => setHover(0)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          onMouseEnter={() => setHover(n)}
          onFocus={() => setHover(n)}
          onBlur={() => setHover(0)}
          onClick={() => {
            setHover(0);
            onSelect(n);
          }}
          aria-label={`${n} étoile${n > 1 ? "s" : ""} sur 5`}
          aria-pressed={value >= n}
          className={`px-0.5 leading-none transition-colors duration-150 disabled:opacity-50 ${sizeClass} ${
            shown >= n ? "text-accent" : "text-faint hover:text-accent"
          }`}
        >
          {shown >= n ? "★" : "☆"}
        </button>
      ))}
    </div>
  );
}
