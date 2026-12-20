import Link from "next/link";
import { HeroStage } from "@/components/hero-stage";
import { HomeCarousel } from "@/components/home-carousel";
import { hasTmdbKey, homePicks, type HomePick } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    title: "Deux espaces séparés",
    text: "Les films et les séries ont chacun leur page, leur import et leurs recommandations.",
  },
  {
    title: "Import facile",
    text: "Export Letterboxd pour les films, export Trakt ou TV Time pour les séries. Sans export, tu peux tout noter à la main.",
  },
  {
    title: "Départ avec les recommandations",
    text: "Chaque espace propose deux chemins : importer un export, ou partir avec les recommandations en notant des titres ou en réglant les genres.",
  },
  {
    title: "Recommandations expliquées",
    text: "Chaque suggestion affiche un score de correspondance, une raison claire et sa disponibilité en France (TMDB / JustWatch).",
  },
  {
    title: "Notes et étoiles",
    text: "Note ce que tu as vu : un titre noté quitte les suggestions, et « Actualiser les préférences » recalcule le classement.",
  },
  {
    title: "Genres sur 10",
    text: "Sans compte ni import, règle chaque genre sur 10 pour lancer des recommandations adaptées à tes goûts.",
  },
  {
    title: "Filtres complets",
    text: "Plateformes, genres, pays, continents, décennies et note minimale, regroupés en haut des recommandations.",
  },
  {
    title: "Exclus",
    text: "Une croix sur une carte exclut un titre des suggestions. Retrouve-les dans « Exclus » pour les noter ou les remettre.",
  },
  {
    title: "Vus et fiches détaillées",
    text: "Ton historique de titres vus, avec fiche complète (synopsis, casting, disponibilité) et note modifiable directement.",
  },
  {
    title: "Profil et compte optionnel",
    text: "Pseudo, top 3 par espace et image de fond. Sans compte, tes notes restent dans le navigateur 30 jours ; un compte sert à les garder.",
  },
];

function HeroReco({
  pick,
  base,
  label,
  accent,
}: {
  pick: HomePick | undefined;
  base: string;
  label: string;
  accent: string;
}) {
  if (!pick) return null;
  return (
    <Link
      href={`${base}/${pick.tmdbId}`}
      className="group/reco flex items-center gap-4 rounded-card border border-line bg-night/50 p-3 transition-colors duration-200 hover:border-accent"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={pick.poster}
        alt={`Affiche de ${pick.title}`}
        loading="lazy"
        className="h-[84px] w-14 shrink-0 rounded object-cover"
      />
      <span className="min-w-0">
        <span className={`label block ${accent}`}>{label}</span>
        <span className="mt-1 block truncate text-base font-semibold text-fg transition-colors duration-200 group-hover/reco:text-accent">
          {pick.title}
        </span>
        <span className="mt-0.5 block text-xs text-faint">
          {pick.year ?? ""}
          {pick.year && pick.voteAverage > 0 ? " · " : ""}
          {pick.voteAverage > 0
            ? `${pick.voteAverage.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}/10`
            : ""}
        </span>
      </span>
    </Link>
  );
}

export default async function HomePage() {
  const [tvPicks, filmPicks] = await Promise.all([
    hasTmdbKey() ? homePicks("tv").catch(() => []) : Promise.resolve([]),
    hasTmdbKey() ? homePicks("film").catch(() => []) : Promise.resolve([]),
  ]);
  const hasPicks = tvPicks.length + filmPicks.length > 0;

  return (
    <main className="pb-20">
      <HeroStage credits="Extraits : Le Voyage dans la Lune (G. Méliès, 1902) · Nosferatu (F. W. Murnau, 1922) · Sherlock Junior (B. Keaton, 1924) · Le Cuirassé Potemkin (S. Eisenstein, 1925) · Metropolis (F. Lang, 1927) · The Lodger et The 39 Steps (A. Hitchcock, 1927 et 1935) · Sintel et Tears of Steel (Blender Foundation, CC BY 3.0).">
        <h1 className="max-w-3xl font-display text-[clamp(2.5rem,10vw,5.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
            Ton prochain coup de cœur est déjà là.
          </h1>
          <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-muted">
            Choisis ton espace : des recommandations claires pour les films et pour les séries, à partir de tes
            imports ou de tes notes.
          </p>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Tout est utilisable sans compte : tes notes restent dans ce navigateur 30 jours.{" "}
            <Link href="/compte" className="font-semibold text-accent hover:underline">
              Crée un compte
            </Link>{" "}
            seulement pour les garder, même sur un autre appareil.
          </p>

          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            <div className="card-surface flex flex-col justify-between gap-6 bg-night/70 p-6 transition-colors duration-200 hover:border-accent hover:bg-night/80 sm:p-7">
              <Link href="/films" className="group block">
                <p className="font-display text-[clamp(3rem,7vw,4.5rem)] uppercase leading-[0.85] transition-colors duration-200 group-hover:text-accent">
                  Films
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted">
                  Import Letterboxd, recommandations, films vus, notes, genres et exclus.
                </p>
              </Link>
              <HeroReco pick={filmPicks[0]} base="/films" label="Recommandation du jour" accent="text-accent" />
            </div>
            <div className="card-surface flex flex-col justify-between gap-6 bg-night/70 p-6 transition-colors duration-200 hover:border-accent-2 hover:bg-night/80 sm:p-7">
              <Link href="/series" className="group block">
                <p className="font-display text-[clamp(3rem,7vw,4.5rem)] uppercase leading-[0.85] transition-colors duration-200 group-hover:text-accent-2">
                  Séries
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted">
                  Import Trakt ou TV Time, recommandations, séries vues, notes, genres et exclus.
                </p>
              </Link>
              <HeroReco pick={tvPicks[0]} base="/series" label="Recommandation du jour" accent="text-accent-2" />
            </div>
          </div>
      </HeroStage>

      <div className="mx-auto max-w-5xl px-5">
        {hasPicks && (
          <div className="space-y-10 pb-12">
            <HomeCarousel kind="tv" data={tvPicks} />
            <HomeCarousel kind="film" data={filmPicks} />
          </div>
        )}

        <section id="fonctionnalites" className="border-t border-line pt-10">
          <p className="label text-accent">Fonctionnalités</p>
          <h2 className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none">
            Tout ce que tu peux faire.
          </h2>
          <div className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="flex gap-3">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <div>
                  <h3 className="text-sm font-semibold text-fg">{feature.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{feature.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12 border-t border-line pt-6">
          <p className="max-w-3xl text-xs leading-relaxed text-faint">
            Sources non officielles, assumées : tes exports Letterboxd, Trakt et TV Time sont lus depuis ton fichier ;
            les notes publiques Letterboxd et Series Graph complètent l&apos;analyse ; les disponibilités viennent de
            TMDB / JustWatch pour la France. Pas de commentaires, pas de vidéos, pas de paiement.
          </p>
        </section>
      </div>
    </main>
  );
}
