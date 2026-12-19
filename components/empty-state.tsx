import Link from "next/link";
import { SpaceNav } from "./space-nav";

export function EmptyState({
  title,
  description,
  actionHref,
  actionLabel,
  secondaryHref,
  secondaryLabel,
}: {
  title: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}) {
  return (
    <div className="card-surface flex flex-col items-start gap-4 p-8">
      <h2 className="font-display text-[28px] uppercase leading-none">{title}</h2>
      <p className="max-w-md text-sm leading-relaxed text-muted">{description}</p>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
          >
            {actionLabel}
          </Link>
        )}
        {secondaryHref && secondaryLabel && (
          <Link
            href={secondaryHref}
            className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
          >
            {secondaryLabel}
          </Link>
        )}
      </div>
    </div>
  );
}

export function NoProfile({ kind }: { kind: "film" | "tv" }) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <div className="mb-8">
        <SpaceNav kind={kind} />
      </div>
      <EmptyState
        title={kind === "film" ? "Aucun profil films pour l'instant" : "Aucun profil séries pour l'instant"}
        description={
          kind === "film"
            ? "Importe ton export Letterboxd sur l'accueil pour voir tes goûts et tes recommandations de films. Tu peux aussi choisir des genres sans compte."
            : "Importe ton export TV Time ou Trakt, ou note des séries avec des étoiles, pour voir tes recommandations de séries. Tu peux aussi choisir des genres sans compte."
        }
        actionHref={kind === "film" ? "/films" : "/series"}
        actionLabel={kind === "film" ? "Importer mon export" : "Importer mes séries"}
        secondaryHref={`/sans-compte?type=${kind}`}
        secondaryLabel="Choisir des genres"
      />
    </main>
  );
}
