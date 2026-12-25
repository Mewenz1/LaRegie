import type { ScoreBreakdown } from "@/lib/recommend";

/** Détail repliable du calcul d'un pourcentage de correspondance. */
export function ScoreBreakdownPanel({
  breakdown,
  className = "",
}: {
  breakdown: ScoreBreakdown | null;
  className?: string;
}) {
  return (
    <details className={`group/breakdown mt-3 border-t border-line-soft pt-3 ${className}`}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs text-muted transition-colors duration-200 hover:text-fg">
        <span>Pourquoi ce % ?</span>
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-open/breakdown:rotate-180"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      {breakdown ? (
        <>
          <ul className="mt-3 space-y-2.5">
            {breakdown.parts.map((part) => {
              const pct = Math.round(Math.min(1, Math.max(0, part.value)) * 100);
              return (
                <li key={part.key}>
                  <div className="flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="text-fg">
                      {part.label} <span className="text-faint">{Math.round(part.weight * 100)} %</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted">{pct}/100</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-raised">
                    <span
                      aria-hidden="true"
                      className="block h-full rounded-full bg-accent"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-faint">{part.detail}</p>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[10px] leading-relaxed text-faint">
            Chaque critère est noté de 0 à 100. Le pourcentage final applique ces poids, puis la courbe du site
            (50 % = seuil de recommandation).
          </p>
        </>
      ) : (
        <p className="mt-2 text-[11px] text-faint">Calcul du détail…</p>
      )}
    </details>
  );
}
