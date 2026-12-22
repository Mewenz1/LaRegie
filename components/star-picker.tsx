"use client";

import { useId, useRef, useState } from "react";

const STAR_PATH =
  "M12 2.5l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.57l-5.9 3.1 1.13-6.57L2.45 9.44l6.6-.96L12 2.5z";

type StarSize = "sm" | "md" | "lg" | "xl";

/**
 * Cinq étoiles cliquables par demi-étoile (0,5 à 5), sur ordinateur et sur mobile.
 * Clic ou appui sur la moitié gauche d'une étoile = demi-étoile, moitié droite = étoile entière.
 * Sur mobile, on peut poser le doigt puis glisser : les étoiles suivent le doigt et la note
 * est enregistrée au relâchement. Au survol, la note qui sera donnée se remplit en doré.
 * Les tailles (en pixels, indépendantes du texte) sont dans globals.css : les mêmes sur
 * ordinateur, plus grandes sur mobile pour viser facilement une demi-étoile.
 */
export function StarPicker({
  value,
  disabled = false,
  onSelect,
  label = "Ma note sur 5 étoiles",
  size = "md",
  className = "",
}: {
  /** Note actuelle, en étoiles (0 à 5, par pas de 0,5). */
  value: number;
  disabled?: boolean;
  onSelect: (stars: number) => void;
  label?: string;
  /** Taille fixe des étoiles : petite, moyenne, grande ou très grande. */
  size?: StarSize;
  className?: string;
}) {
  const [hover, setHover] = useState(0);
  const rowRef = useRef<HTMLDivElement>(null);
  const activePointer = useRef<number | null>(null);
  const shown = hover > 0 ? hover : value;
  const gradId = `star-grad-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  /** Note (0,5 à 5) correspondant à la position horizontale du doigt ou de la souris. */
  function ratingFromX(clientX: number): number {
    const row = rowRef.current;
    if (!row) return 0;
    const boxes = row.querySelectorAll<HTMLElement>("[data-star-box]");
    if (!boxes.length) return 0;
    const first = boxes[0].getBoundingClientRect();
    if (clientX <= first.left) return 0.5;
    for (let i = 0; i < boxes.length; i++) {
      const rect = boxes[i].getBoundingClientRect();
      if (clientX <= rect.right || i === boxes.length - 1) {
        const half = (clientX - rect.left) / rect.width < 0.5;
        return i + (half ? 0.5 : 1);
      }
    }
    return boxes.length;
  }

  function endDrag(e: React.PointerEvent<HTMLDivElement>, save: boolean) {
    if (activePointer.current !== e.pointerId) return;
    activePointer.current = null;
    const next = ratingFromX(e.clientX);
    setHover(0);
    if (save && next > 0 && !disabled) onSelect(next);
  }

  return (
    <div
      ref={rowRef}
      data-size={size}
      className={`star-picker inline-flex max-w-full flex-nowrap touch-pan-y select-none items-center ${className}`}
      role="group"
      aria-label={label}
      onPointerDown={(e) => {
        if (disabled || activePointer.current !== null) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        // Évite que le navigateur donne le focus au bouton pendant un appui au doigt.
        e.preventDefault();
        activePointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        setHover(ratingFromX(e.clientX));
      }}
      onPointerMove={(e) => {
        if (activePointer.current === e.pointerId) {
          setHover(ratingFromX(e.clientX));
        } else if (activePointer.current === null && e.pointerType === "mouse" && !disabled) {
          // Sur ordinateur, l'aperçu suit la souris sans clic.
          setHover(ratingFromX(e.clientX));
        }
      }}
      onPointerUp={(e) => endDrag(e, true)}
      onPointerCancel={(e) => endDrag(e, false)}
      onPointerLeave={(e) => {
        if (activePointer.current === null && e.pointerType === "mouse") setHover(0);
      }}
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
            data-star={n}
            disabled={disabled}
            onFocus={(e) => {
              // Aperçu au clavier seulement : au doigt, le focus ne doit pas changer la note visée.
              if (e.currentTarget.matches(":focus-visible")) setHover(n);
            }}
            onBlur={() => setHover(0)}
            onClick={(e) => {
              // Clavier uniquement : le clic souris et le toucher passent par le glisser.
              if (e.detail === 0 && !disabled) onSelect(n);
            }}
            aria-label={`Donner ${n - 0.5} ou ${n} étoile${n > 1 ? "s" : ""} sur 5`}
            title={`${n - 0.5} ou ${n} étoiles`}
            aria-pressed={value >= n}
            className="group star-btn relative inline-flex shrink-0 touch-manipulation items-center justify-center rounded-full leading-none transition-transform duration-150 ease-out hover:-translate-y-0.5 hover:scale-110 active:scale-95 focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:scale-100"
          >
            <span data-star-box className="star-box relative block shrink-0">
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
                <svg
                  viewBox="0 0 24 24"
                  className="block h-full"
                  style={{ width: "var(--star-size)", maxWidth: "none" }}
                >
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
