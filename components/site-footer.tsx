import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-24 max-w-6xl px-5 pb-10">
      <div className="card-surface space-y-6 px-6 py-8 text-xs leading-relaxed text-faint sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-xl">
            Analyse basée sur tes imports Letterboxd, TV Time ou Trakt et sur tes notes : données TMDB et
            JustWatch, note Letterboxd lue sur ses pages publiques et Series Graph pour les séries. Sources non
            officielles, qui peuvent changer. Aucune donnée n&apos;est revendue.
          </p>
          <p className="flex items-center gap-2">
            <span className="brand-tmdb inline-flex h-6 items-center rounded px-2 text-[10px] font-bold tracking-widest">
              TMDB
            </span>
            <span className="brand-justwatch inline-flex h-6 items-center rounded px-2 text-[10px] font-bold tracking-wider">
              JUSTWATCH
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <p>Données de streaming : JustWatch.</p>
          <p>Ce site utilise l&apos;API TMDB mais n&apos;est ni approuvé ni certifié par TMDB.</p>
          <Link href="/" className="text-muted transition-colors duration-200 hover:text-accent">
            Recommencer une analyse
          </Link>
          <Link href="/exclues" className="text-muted transition-colors duration-200 hover:text-accent">
            Titres exclus
          </Link>
        </div>
      </div>
    </footer>
  );
}
