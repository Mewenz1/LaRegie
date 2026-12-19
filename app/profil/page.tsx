import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/account-form";
import { Poster } from "@/components/poster";
import { SpaceNav } from "@/components/space-nav";
import { getViewer } from "@/lib/owner";
import { getPrefs } from "@/lib/prefs";
import { formatRating } from "@/lib/recommend";
import { loadProfile } from "@/lib/results";
import type { MediaKind, ProfileView } from "@/lib/types";

export const metadata: Metadata = { title: "Mon profil" };
export const dynamic = "force-dynamic";

const FAVOURITE_LIMIT = 3;

type SP = Record<string, string | string[] | undefined>;

function FavouritesSection({
  kind,
  profile,
  title,
}: {
  kind: MediaKind;
  profile: ProfileView | null;
  title: string;
}) {
  const noun = kind === "film" ? "film" : "série";
  const startHref = kind === "film" ? "/notes?type=film" : "/notes?type=tv";
  const listHref = kind === "film" ? "/films" : "/series";
  const importHref = "/#analyser";

  const rated = (profile?.entries ?? [])
    .filter((e) => e.rating != null)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title, "fr"));
  const favourites = rated.slice(0, FAVOURITE_LIMIT);
  const totalEntries = profile?.entries.length ?? 0;
  const ratedLabel = `${rated.length} ${noun}${rated.length > 1 ? "s" : ""} noté${rated.length > 1 ? "s" : kind === "film" ? "" : "e"}`;

  return (
    <section aria-labelledby={`pref-${kind}`} className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label text-accent">{kind === "film" ? "Espace films" : "Espace séries"}</p>
          <h2
            id={`pref-${kind}`}
            className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none"
          >
            {title}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {profile
              ? rated.length > 0
                ? favourites.length === 1
                  ? `Ta meilleure note parmi ${ratedLabel}.`
                  : `Tes ${favourites.length} meilleures notes parmi ${ratedLabel}.`
                : kind === "film"
                  ? `Aucun film noté pour l'instant dans ce profil (${totalEntries} titre${totalEntries > 1 ? "s" : ""}).`
                  : `Aucune série notée pour l'instant dans ce profil (${totalEntries} titre${totalEntries > 1 ? "s" : ""}).`
              : kind === "film"
                ? "Aucun film importé ou noté pour l'instant."
                : "Aucune série importée ou notée pour l'instant."}
          </p>
        </div>
        <Link
          href={profile ? listHref : importHref}
          className="text-xs text-fg underline decoration-accent/60 underline-offset-4 transition-colors duration-200 hover:text-accent"
        >
          {profile ? (kind === "film" ? "Voir mes films" : "Voir mes séries") : "Importer un export"}
        </Link>
      </div>

      {!profile ? (
        <div className="card-surface mt-4 flex flex-wrap items-center gap-3 p-5">
          <p className="min-w-0 flex-1 text-sm leading-relaxed text-muted">
            Importe ton export {kind === "film" ? "Letterboxd" : "Trakt (ou TV Time)"}, ou note des {noun}s avec des
            étoiles : tes préférés apparaîtront ici.
          </p>
          <Link
            href={importHref}
            className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
          >
            Importer
          </Link>
          <Link
            href={startHref}
            className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
          >
            {kind === "film" ? "Noter un film" : "Noter une série"}
          </Link>
        </div>
      ) : favourites.length === 0 ? (
        <div className="card-surface mt-4 flex flex-wrap items-center gap-3 p-5">
          <p className="min-w-0 flex-1 text-sm leading-relaxed text-muted">
            {kind === "film"
              ? "Donne des étoiles à un film pour le retrouver dans tes préférés."
              : "Donne des étoiles à une série pour la retrouver dans tes préférés."}
          </p>
          <Link
            href={startHref}
            className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
          >
            {kind === "film" ? "Noter un film" : "Noter une série"}
          </Link>
        </div>
      ) : (
        <ul className="mt-5 grid max-w-3xl grid-cols-2 gap-4 sm:grid-cols-3">
          {favourites.map((entry) => {
            const note =
              entry.rating != null
                ? `${formatRating(entry.rating, kind)}${kind === "film" ? "★" : "/10"}`
                : "";
            const inner = (
              <>
                <span className="relative block aspect-[2/3] overflow-hidden bg-raised">
                  <Poster
                    title={entry.title}
                    poster={entry.poster}
                    kindLabel={kind === "film" ? "Film" : "Série"}
                    year={entry.year}
                  />
                  {note && (
                    <span className="poster-badge label absolute right-2 top-2 rounded-full px-2 py-[4px] text-[10px]">
                      {note}
                    </span>
                  )}
                </span>
                <span className="block px-2.5 pb-3 pt-2.5">
                  <span className="block truncate font-display text-[15px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
                    {entry.title}
                  </span>
                  <span className="label mt-1.5 block text-faint">
                    {[entry.year, entry.genres[0]].filter(Boolean).join(" · ") || "—"}
                  </span>
                </span>
              </>
            );
            return (
              <li key={entry.tmdbId}>
                {kind === "film" ? (
                  <Link
                    href={`/films/${entry.tmdbId}`}
                    className="suggestion-card group block overflow-hidden rounded-card border border-line bg-panel"
                    aria-label={`Voir la fiche de ${entry.title}`}
                  >
                    {inner}
                  </Link>
                ) : (
                  <div className="suggestion-card group overflow-hidden rounded-card border border-line bg-panel">
                    {inner}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default async function ProfilPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const kind: MediaKind = rawType === "tv" || rawType === "series" ? "tv" : "film";

  const viewer = await getViewer();
  if (!viewer || viewer.kind !== "account") redirect("/compte");

  const prefs = await getPrefs(viewer.ownerId);
  const profile = await loadProfile(kind, prefs);
  const isFilm = kind === "film";
  const other = isFilm ? "séries" : "films";

  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
      <div className="mb-6">
        <SpaceNav kind={kind} />
      </div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="label text-accent">Mon profil · {isFilm ? "Espace films" : "Espace séries"}</p>
          <h1 className="mt-3 font-display text-[clamp(3rem,6vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
            {viewer.displayName?.trim() || "Tes préférés."}
          </h1>
          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
            Connecté avec <span className="text-fg">{viewer.email}</span>. Voici tes 3{" "}
            {isFilm ? "films" : "séries"} préférés. Utilise le sélecteur en bas de l&apos;écran pour passer aux{" "}
            {other}.
          </p>
        </div>
        <LogoutButton />
      </div>

      <FavouritesSection kind={kind} profile={profile} title={isFilm ? "Films préférés" : "Séries préférées"} />
    </main>
  );
}
