import Link from "next/link";

export function EmptyState({
  title,
  description,
  actionHref,
  actionLabel,
}: {
  title: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="card-surface flex flex-col items-start gap-4 p-8">
      <h2 className="font-display text-[28px] uppercase leading-none">{title}</h2>
      <p className="max-w-md text-sm leading-relaxed text-muted">{description}</p>
      {actionHref && actionLabel && (
        <Link
          href={actionHref}
          className="mt-1 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

export function NoProfile({ kind }: { kind: "film" | "tv" }) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-16">
      <EmptyState
        title={kind === "film" ? "Aucun profil films pour l'instant" : "Aucun profil séries pour l'instant"}
        description={
          kind === "film"
            ? "Entre ton nom d'utilisateur Letterboxd sur l'accueil pour voir tes goûts et tes recommandations de films."
            : "Entre ton nom d'utilisateur Serializd, ou importe ton export TV Time, pour voir tes recommandations de séries."
        }
        actionHref="/#analyser"
        actionLabel="Analyser mes goûts"
      />
    </main>
  );
}
