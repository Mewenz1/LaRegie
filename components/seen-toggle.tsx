"use client";

/**
 * Bouton « vu » avec un œil animé : œil ouvert = vu, œil fermé = pas vu.
 * Utilisé sur la fiche d'un titre et dans le panneau Détail des suggestions.
 */
export function SeenToggle({
  seen,
  disabled = false,
  onToggle,
  label,
  title,
  ariaLabel,
  className = "",
}: {
  seen: boolean;
  disabled?: boolean;
  onToggle: () => void;
  /** Texte à côté de l'œil : « Vu », « Vu sans note »… */
  label: string;
  title?: string;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={seen}
      disabled={disabled}
      onClick={onToggle}
      title={title}
      aria-label={ariaLabel}
      className={`seen-toggle inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors duration-200 disabled:cursor-default disabled:opacity-60 ${
        seen ? "border-accent/50 text-fg" : "border-line text-muted"
      } ${!disabled ? "hover:border-accent hover:text-fg" : ""} ${className}`}
    >
      <span className="seen-eye" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          className="seen-eye-svg h-[18px] w-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {seen ? (
            <>
              <path d="M2.5 12s3.6-6.2 9.5-6.2S21.5 12 21.5 12s-3.6 6.2-9.5 6.2S2.5 12 2.5 12Z" />
              <circle cx="12" cy="12" r="2.7" fill="currentColor" stroke="none" />
            </>
          ) : (
            <>
              <path d="M3 12.8c2.5 3.1 5.5 4.7 9 4.7s6.5-1.6 9-4.7" />
              <path d="M5.6 15.8 4.6 17.9M12 17.5v2.4M18.4 15.8l1 2.1" />
            </>
          )}
        </svg>
      </span>
      {label}
    </button>
  );
}
