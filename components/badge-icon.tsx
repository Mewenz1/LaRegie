/** Icônes, couleurs et médailles des badges. */

export function badgeColor(id: string): string {
  switch (id) {
    case "goal":
      return "text-accent";
    case "mois-charge":
      return "text-accent";
    case "record-12":
      return "text-accent";
    case "record-24":
      return "text-accent-2";
    case "tv-12":
      return "text-accent-2";
    case "tv-24":
      return "text-accent";
    case "series-10":
      return "text-accent-2";
    case "cinema-10":
      return "text-accent-2";
    case "cinema-50":
      return "text-accent";
    case "cinema-100":
      return "text-accent-2";
    case "saisons-10":
      return "text-accent";
    case "tv-50":
      return "text-accent-2";
    default:
      return "text-accent-2";
  }
}

/** Couleur de remplissage douce (mêmes teintes que la couleur du badge). */
function badgeTint(id: string): string {
  return id === "goal" ||
    id === "mois-charge" ||
    id === "record-12" ||
    id === "cinema-50" ||
    id === "saisons-10" ||
    id === "tv-24"
    ? "var(--color-accent-soft)"
    : "color-mix(in srgb, var(--color-accent-2) 18%, transparent)";
}

/**
 * Médaille d'un badge : anneau dégradé (ou pointillés si à débloquer),
 * fond lumineux, liseré intérieur, éclat et petits points décoratifs.
 */
export function BadgeMedal({
  id,
  earned,
  size = "md",
  ribbon = false,
}: {
  id: string;
  earned: boolean;
  size?: "sm" | "md" | "lg";
  /** Rubans sous la médaille (grand format). */
  ribbon?: boolean;
}) {
  const box = size === "sm" ? "h-10 w-10" : size === "lg" ? "h-[4.5rem] w-[4.5rem]" : "h-12 w-12";
  const pad = size === "lg" ? "p-[3px]" : "p-[2px]";
  const icon = size === "sm" ? "h-[18px] w-[18px]" : size === "lg" ? "h-8 w-8" : "h-6 w-6";
  const innerRing = size === "sm" ? "inset-[2px]" : "inset-[3px]";
  return (
    <span className={`relative inline-grid shrink-0 place-items-center ${box} ${ribbon && earned ? "mb-2" : ""}`}>
      {earned && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-full opacity-70 blur-md"
          style={{ background: `radial-gradient(circle, ${badgeTint(id)}, transparent 70%)` }}
        />
      )}
      <span
        className={`relative grid h-full w-full place-items-center rounded-full ${
          earned
            ? `bg-[image:var(--gradient-accent)] ${pad} shadow-[0_6px_18px_-6px_var(--color-accent)]`
            : "border border-dashed border-line bg-inset"
        }`}
        aria-hidden="true"
      >
        <span
          className={`relative grid h-full w-full place-items-center overflow-hidden rounded-full ${
            earned ? `bg-panel ${badgeColor(id)}` : "text-faint"
          }`}
        >
          {earned && (
            <>
              <span
                className="absolute inset-0"
                style={{
                  background: `radial-gradient(circle at 30% 22%, ${badgeTint(id)}, transparent 68%)`,
                }}
              />
              <span className={`absolute ${innerRing} rounded-full border border-current/25`} />
              <span className="absolute left-[22%] top-[18%] h-1 w-1 rounded-full bg-fg/70" />
              {size !== "sm" && (
                <span className="absolute bottom-[20%] right-[20%] h-[3px] w-[3px] rounded-full bg-current/70" />
              )}
            </>
          )}
          <BadgeIcon id={id} className={`relative ${icon}`} />
        </span>
      </span>
      {ribbon && earned && (
        <span aria-hidden="true" className="absolute -bottom-2 left-1/2 flex -translate-x-1/2 gap-[3px]">
          <span className="h-3.5 w-2.5 rounded-b-[3px] bg-[image:var(--gradient-accent)] [clip-path:polygon(0_0,100%_0,100%_100%,50%_72%,0_100%)]" />
          <span className="h-3.5 w-2.5 rounded-b-[3px] bg-[image:var(--gradient-accent)] [clip-path:polygon(0_0,100%_0,100%_100%,50%_72%,0_100%)]" />
        </span>
      )}
    </span>
  );
}

export function BadgeIcon({ id, className = "h-3 w-3" }: { id: string; className?: string }) {
  const common = {
    viewBox: "0 0 24 24",
    className,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (id) {
    case "goal":
      // Cible avec ses repères.
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7.5" />
          <circle cx="12" cy="12" r="4.2" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
          <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2" />
        </svg>
      );
    case "double-3":
      // Deux tickets de cinéma décalés, avec leur étoile.
      return (
        <svg {...common}>
          <path d="M8.5 6.5h4A1.5 1.5 0 0 1 14 8v.6a2.4 2.4 0 0 0 0 4.8V14a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 7 14v-.6a2.4 2.4 0 0 0 0-4.8V8a1.5 1.5 0 0 1 1.5-1.5Z" />
          <path d="M15.5 8.5h1A1.5 1.5 0 0 1 18 10v.5a2.4 2.4 0 0 0 0 4.8v.7a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 12 16v-.4" />
          <path d="M10.5 9.8l.5 1 1.1.15-.8.8.2 1.1-1-.55-1 .55.2-1.1-.8-.8 1.1-.15.5-1Z" fill="currentColor" stroke="none" />
          <path d="M3 8v8M5.5 8v8" strokeDasharray="1.2 2.2" />
        </svg>
      );
    case "mois-charge":
      // Calendrier, anneaux et étoile du mois.
      return (
        <svg {...common}>
          <rect x="3.5" y="5.5" width="17" height="14.5" rx="2.5" />
          <path d="M3.5 10h17M8 3.2v4M16 3.2v4" />
          <path d="M12 11.8l.85 1.75 1.9.27-1.38 1.34.33 1.9L12 16.17l-1.7.9.33-1.9-1.38-1.34 1.9-.27L12 11.8Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "record-12":
    case "tv-12":
      // Flamme avec sa flamme intérieure.
      return (
        <svg {...common}>
          <path d="M12 3c1.2 3 4 4.6 4 8.5a4 4 0 0 1-8 0c0-1.5.6-2.7 1.5-3.6.3 1 .8 1.8 1.6 2.2C10.4 7.8 11.1 5.2 12 3Z" />
          <path d="M12 12.2c.5 1.3 1.6 1.9 1.6 3.3a1.6 1.6 0 0 1-3.2 0c0-.7.3-1.2.7-1.6.1.4.4.7.7.9-.1-1-.1-1.8.2-2.6Z" fill="currentColor" stroke="none" />
          <path d="M6 15.5a6 6 0 0 0 12 0" />
        </svg>
      );
    case "record-24":
    case "tv-24":
      // Trophée avec étoile.
      return (
        <svg {...common}>
          <path d="M8 3.5h8V7a4 4 0 0 1-8 0V3.5Z" />
          <path d="M8 5H5.2a2.6 2.6 0 0 0 2.6 2.8M16 5h2.8a2.6 2.6 0 0 1-2.6 2.8" />
          <path d="M12 11v4" />
          <path d="M12 13.5l.7 1.4 1.5.2-1.1 1.05.26 1.5L12 16.95l-1.36.7.26-1.5-1.1-1.05 1.5-.2.7-1.4Z" fill="currentColor" stroke="none" />
          <path d="M8.8 20h6.4M10 17h4l.6 3H9.4l.6-3Z" />
        </svg>
      );
    case "saisons-10":
      // Pile de saisons avec un bouton lecture.
      return (
        <svg {...common}>
          <path d="M12 3.8 3.4 8 12 12.2 20.6 8 12 3.8Z" />
          <path d="M4 11.6 12 15.8l8-4.2" />
          <path d="M4 15.3 12 19.5l8-4.2" />
          <path d="M10.7 7.1v2.2l1.9-1.1-1.9-1.1Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "cinema-10":
    case "cinema-50":
    case "cinema-100":
      // Ticket de cinéma : bord cranté, étoile (10 et 100) ou ligne de pliage (50).
      return (
        <svg {...common}>
          <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h13A2.5 2.5 0 0 1 21 8.5v1a2.5 2.5 0 0 0 0 5v1a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 15.5v-1a2.5 2.5 0 0 0 0-5v-1Z" />
          {id === "cinema-50" ? (
            <>
              <path d="M8 6v12" strokeDasharray="1.6 2.2" />
              <path d="M11 9.5h6M11 12h6M11 14.5h4" />
            </>
          ) : (
            <path d="M12 8.8l.95 1.95 2.15.3-1.56 1.52.37 2.13L12 13.68l-1.91 1.02.37-2.13-1.56-1.52 2.15-.3L12 8.8Z" fill="currentColor" stroke="none" />
          )}
          {id === "cinema-100" && (
            <>
              <path d="M6.8 9.2v5.6M17.2 9.2v5.6" strokeDasharray="1.2 2" />
            </>
          )}
        </svg>
      );
    case "tv-50":
    case "series-10":
      // Téléviseur avec antenne et bouton lecture.
      return (
        <svg {...common}>
          <rect x="3" y="6" width="18" height="12" rx="2.5" />
          <path d="M8 3.5 10.5 6M16 3.5 13.5 6" />
          <path d="M10.2 9.7v4.6l4-2.3-4-2.3Z" fill="currentColor" stroke="none" />
          <path d="M8.5 21h7" />
        </svg>
      );
    default:
      // Médaille générique.
      return (
        <svg {...common}>
          <circle cx="12" cy="9" r="5" />
          <path d="M9 13.5L7.5 21 12 18.5 16.5 21 15 13.5" />
        </svg>
      );
  }
}
