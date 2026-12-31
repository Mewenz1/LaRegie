import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { HeroStage } from "@/components/hero-stage";
import { HomeCarousel } from "@/components/home-carousel";
import { getViewer } from "@/lib/owner";
import { getPrefs } from "@/lib/prefs";
import { hasTmdbKey, homePicks, nowPlaying } from "@/lib/tmdb";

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
    text: "Note ce que tu as vu : un titre noté quitte les suggestions, et « Actualiser les propositions » recalcule le classement.",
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

export default async function HomePage() {
  // Compte connecté : ouvre l'espace utilisé en dernier, directement sur ses recommandations.
  const viewer = await getViewer();
  if (viewer?.kind === "account") {
    const space = (await cookies()).get("regie_espace")?.value;
    if (space === "film" || space === "tv") {
      const prefs = await getPrefs(viewer.ownerId);
      if (space === "tv" && prefs.tvProfileId) redirect("/series");
      if (space === "film" && prefs.filmProfileId) redirect("/films");
    }
  }
  const [tvPicks, filmPicks, inTheaters] = await Promise.all([
    hasTmdbKey() ? homePicks("tv").catch(() => []) : Promise.resolve([]),
    hasTmdbKey() ? homePicks("film").catch(() => []) : Promise.resolve([]),
    hasTmdbKey() ? nowPlaying().catch(() => []) : Promise.resolve([]),
  ]);
  const hasPicks = tvPicks.length + filmPicks.length + inTheaters.length > 0;

  return (
    <main className="pb-20">
      <HeroStage credits="Extraits : Le Voyage dans la Lune (G. Méliès, 1902) · Nosferatu (F. W. Murnau, 1922) · Sherlock Junior (B. Keaton, 1924) · Le Cuirassé Potemkin (S. Eisenstein, 1925) · Metropolis (F. Lang, 1927) · The Lodger et The 39 Steps (A. Hitchcock, 1927 et 1935) · Sintel et Tears of Steel (Blender Foundation, CC BY 3.0).">
        <h1
          className="home-rise max-w-4xl font-display text-[clamp(2.5rem,10vw,5.5rem)] uppercase leading-[0.88] tracking-[-0.015em]"
          style={{ animationDelay: "40ms" }}
        >
          Ton prochain{" "}
          <span className="bg-gradient-to-r from-accent via-[#9a8cff] to-accent-2 bg-clip-text text-transparent">
            coup de cœur
          </span>{" "}
          est déjà là.
        </h1>
        <p
          className="home-rise mt-6 max-w-xl text-[15px] leading-relaxed text-fg/80"
          style={{ animationDelay: "120ms" }}
        >
          Choisis ton espace : des recommandations claires pour les films et pour les séries, à partir de tes imports
          ou de tes notes.
        </p>
        <p
          className="home-rise mt-3 max-w-xl text-sm leading-relaxed text-fg/60"
          style={{ animationDelay: "180ms" }}
        >
          Tout est utilisable sans compte : tes notes restent dans ce navigateur 30 jours.{" "}
          <Link href="/compte" className="font-semibold text-accent underline-offset-4 hover:underline">
            Crée un compte
          </Link>{" "}
          seulement pour les garder, même sur un autre appareil.
        </p>

        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          <Link
            href="/films"
            className="home-rise group card-surface relative flex flex-col justify-between gap-10 overflow-hidden border-fg/10 bg-night/55 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-accent/70 hover:bg-night/70 hover:shadow-[0_22px_55px_-15px_rgba(76,125,255,0.55)] sm:p-7"
            style={{ animationDelay: "240ms" }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-accent/25 opacity-50 blur-3xl transition-opacity duration-500 group-hover:opacity-90"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            />
            <div className="relative flex items-start justify-between gap-4">
              <div>
                <p className="font-display text-[clamp(3rem,7vw,4.5rem)] uppercase leading-[0.85]">Films</p>
                <p className="mt-3 max-w-xs text-sm leading-relaxed text-fg/65">
                  Import Letterboxd, recommandations, films vus, notes, genres et exclus.
                </p>
              </div>
              <span
                aria-hidden="true"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-accent/30 bg-accent/10 text-accent transition-all duration-300 group-hover:border-accent group-hover:bg-accent group-hover:text-ink sm:h-12 sm:w-12"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4" />
                </svg>
              </span>
            </div>
            <span className="relative flex items-center justify-between gap-4 text-sm font-semibold text-accent">
              Créer ma liste de recommandations de films
              <span
                aria-hidden="true"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-accent/40 bg-accent/10 transition-all duration-300 group-hover:translate-x-1 group-hover:bg-accent group-hover:text-ink"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </span>
            </span>
          </Link>
          <Link
            href="/series"
            className="home-rise group card-surface relative flex flex-col justify-between gap-10 overflow-hidden border-fg/10 bg-night/55 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-accent-2/70 hover:bg-night/70 hover:shadow-[0_22px_55px_-15px_rgba(255,61,154,0.5)] sm:p-7"
            style={{ animationDelay: "320ms" }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-accent-2/25 opacity-50 blur-3xl transition-opacity duration-500 group-hover:opacity-90"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent-2/70 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            />
            <div className="relative flex items-start justify-between gap-4">
              <div>
                <p className="font-display text-[clamp(3rem,7vw,4.5rem)] uppercase leading-[0.85]">Séries</p>
                <p className="mt-3 max-w-xs text-sm leading-relaxed text-fg/65">
                  Import Trakt ou TV Time, recommandations, séries vues, notes, genres et exclus.
                </p>
              </div>
              <span
                aria-hidden="true"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-accent-2/30 bg-accent-2/10 text-accent-2 transition-all duration-300 group-hover:border-accent-2 group-hover:bg-accent-2 group-hover:text-ink sm:h-12 sm:w-12"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="7" width="18" height="12" rx="2" />
                  <path d="M8 3l4 4 4-4" />
                </svg>
              </span>
            </div>
            <span className="relative flex items-center justify-between gap-4 text-sm font-semibold text-accent-2">
              Créer ma liste de recommandations de séries
              <span
                aria-hidden="true"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-accent-2/40 bg-accent-2/10 transition-all duration-300 group-hover:translate-x-1 group-hover:bg-accent-2 group-hover:text-ink"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </span>
            </span>
          </Link>
        </div>
      </HeroStage>

      <div className="mx-auto max-w-5xl px-5">
        {hasPicks && (
          <div className="space-y-10 pb-12">
            <HomeCarousel kind="tv" data={tvPicks} />
            <HomeCarousel kind="film" data={filmPicks} />
            <HomeCarousel kind="film" data={inTheaters} variant="now-playing" />
          </div>
        )}

        <section id="fonctionnalites" className="border-t border-line pt-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="label text-accent">Fonctionnalités</p>
              <h2 className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] uppercase leading-none">
                Tout ce que tu peux faire.
              </h2>
            </div>
            <p className="max-w-xs text-xs leading-relaxed text-faint">
              Un outil simple : tes goûts, des explications claires, aucune pub.
            </p>
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {FEATURES.map((feature, index) => (
              <div
                key={feature.title}
                className="group rounded-card border border-line bg-panel/55 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/45 hover:bg-raised/70 hover:shadow-[0_14px_32px_rgba(0,0,0,0.3)]"
              >
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-accent/30 bg-accent/10 font-display text-[11px] leading-none text-accent"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="text-sm font-semibold text-fg transition-colors duration-200 group-hover:text-accent">
                    {feature.title}
                  </h3>
                </div>
                <p className="mt-2 pl-9 text-sm leading-relaxed text-muted">{feature.text}</p>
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
