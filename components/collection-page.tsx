import Link from "next/link";
import { CountryFlag } from "./country-flag";
import { NoProfile } from "./empty-state";
import { GuestNotice } from "./guest-notice";
import { HistoryIncomplete } from "./history-incomplete";
import { SpaceNav } from "./space-nav";
import { SuggestionExplorer } from "./suggestion-explorer";
import { CountrySelect } from "./country-select";
import { GenreExclude } from "./genre-exclude";
import { CONTINENTS } from "@/lib/countries";
import { excludeGenres } from "@/lib/collections";
import { loadExcluded, withoutExcluded } from "@/lib/excluded";
import { getViewer } from "@/lib/owner";
import { getPrefs } from "@/lib/prefs";
import {
  applyPlatformFilter,
  hrefWith,
  kindLabel,
  loadCollection,
  loadGenres,
  loadProfile,
  sortSuggestions,
  type CollectionType,
  type SortKey,
} from "@/lib/results";
import type { MediaKind } from "@/lib/types";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "score", label: "Recommandation" },
  { key: "note", label: "Note TMDB" },
  { key: "annee", label: "Année" },
  { key: "popularite", label: "Popularité" },
];

const TYPE_LABEL: Record<CollectionType, string> = {
  genre: "Genre",
  pays: "Pays",
  continent: "Continent",
};

const TYPE_PATH: Record<CollectionType, string> = {
  genre: "genre",
  pays: "pays",
  continent: "continent",
};

export async function CollectionPage({
  kind,
  type,
  slug,
  sort,
  exclude,
}: {
  kind: MediaKind;
  type: CollectionType;
  slug: string;
  sort: SortKey;
  exclude: string[];
}) {
  const prefs = await getPrefs();
  const profile = await loadProfile(kind);
  if (!profile) return <NoProfile kind={kind} />;

  const viewer = await getViewer();
  const excludedRows = viewer ? await loadExcluded(viewer.ownerId) : [];
  const excludedIds = new Set(excludedRows.filter((r) => r.kind === kind).map((r) => r.tmdbId));
  const collection = await loadCollection(kind, type, slug, prefs, profile, exclude);
  const { removed, historyComplete, label, notice } = collection;
  const current = exclude[0] ?? null;
  const items = withoutExcluded(
    sortSuggestions(excludeGenres(applyPlatformFilter(collection.items, prefs), exclude), sort),
    excludedIds,
  );

  const base = kind === "film" ? "/films" : "/series";
  const path = `${base}/${TYPE_PATH[type]}/${slug}`;
  const genreChips = await loadGenres(kind, collection.pool);

  return (
    <main className="mx-auto max-w-6xl px-5 pb-10 pt-10">
      <div className="space-tabs mb-6">
        <SpaceNav kind={kind} active="reco" />
      </div>
      <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
        <Link href={base} className="transition-colors duration-200 hover:text-accent">
          ← Tous les {kindLabel(kind)}
        </Link>
      </nav>

      <header className="mt-8 flex flex-wrap items-end justify-between gap-6 pb-4">
        <div>
          <p className="label text-accent">
            {TYPE_LABEL[type]} · {kindLabel(kind)}
          </p>
          <h1 className="mt-3 flex items-center gap-3 break-words font-display text-[clamp(2.25rem,10vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
            {type === "pays" && <CountryFlag name={label} />}
            {label}
          </h1>
          <p className="mt-4 text-[15px] text-muted">
            {items.length} titre{items.length > 1 ? "s" : ""} recommandé{items.length > 1 ? "s" : ""} pour toi
            {type === "pays" ? ` — productions ${label}` : type === "continent" ? ` — productions : ${label}` : ""},
            classés par score de correspondance.
          </p>
          <p className="mt-1 text-[11px] text-faint">
            Les titres déjà vus et filtrés par plateformes sont exclus.
            {current ? " Un genre est exclu de cette liste." : ""}
          </p>
          {notice && <p className="mt-1 text-[11px] text-faint">{notice}</p>}
          <p className="mt-1 text-[11px] text-faint">
            Une croix sur une carte exclut le titre des propositions.{" "}
            <Link
              href={`/exclues?type=${kind}`}
              className="text-muted underline underline-offset-2 transition-colors duration-200 hover:text-accent"
            >
              Titres exclus ({excludedIds.size})
            </Link>
          </p>
          {historyComplete && (
            <p className="mt-1 text-[11px] tabular-nums text-faint">
              {removed} titre{removed > 1 ? "s" : ""} déjà vu{removed > 1 ? "s" : ""} retiré
              {removed > 1 ? "s" : ""}
            </p>
          )}
        </div>
        <nav className="flex flex-wrap gap-1.5" aria-label="Trier">
          {SORTS.map((s) => (
            <Link
              key={s.key}
              href={hrefWith(path, { sort: s.key, exclude: current })}
              aria-current={sort === s.key ? "true" : undefined}
              className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${
                sort === s.key ? "chip chip-active" : "chip"
              }`}
            >
              {s.label}
            </Link>
          ))}
        </nav>
      </header>

      {!historyComplete ? (
        <div className="mt-8">
          <HistoryIncomplete profile={profile} />
        </div>
      ) : (
        <>
      <div className="card-surface relative z-20 mt-8 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            {type === "genre" ? (
              <div className="flex flex-wrap gap-1.5 pb-1" aria-label="Genres">
                {genreChips.map((c) => (
                  <Link
                    key={c.slug}
                    href={hrefWith(`${base}/genre/${c.slug}`, { exclude: current })}
                    aria-current={c.slug === slug ? "page" : undefined}
                    className={`chip max-w-full px-2.5 py-1.5 text-[12px] sm:px-3 sm:text-[13px] ${c.slug === slug ? "chip-active" : ""}`}
                  >
                    <span className="truncate">{c.name}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5 pb-1" aria-label="Continents">
                  {CONTINENTS.map((c) => (
                    <Link
                      key={c.slug}
                      href={hrefWith(`${base}/continent/${c.slug}`, { exclude: current })}
                      aria-current={type === "continent" && c.slug === slug ? "page" : undefined}
                      className={`chip max-w-full px-2.5 py-1.5 text-[12px] sm:px-3 sm:text-[13px] ${
                        type === "continent" && c.slug === slug ? "chip-active" : ""
                      }`}
                    >
                      <span className="truncate">{c.name}</span>
                    </Link>
                  ))}
                </div>
                <CountrySelect base={base} current={type === "pays" ? slug : undefined} sans={current} />
              </div>
            )}
          </div>
          <GenreExclude path={path} sort={sort} genres={genreChips} current={current} />
        </div>
      </div>

      <div className="mt-8">
        <SuggestionExplorer items={items} rateable needsSync={profile.prefsDirty} />
        {items.length === 0 && (
          <p className="mt-4 text-xs text-faint">
            Aucun titre pour ce {type === "genre" ? "genre" : type === "pays" ? "pays" : "continent"} avec les
            filtres actuels.{" "}
            <Link href={base} className="text-accent underline underline-offset-4">
              Revoir tous les {kindLabel(kind)}
            </Link>
            .
          </p>
        )}
      </div>
        </>
      )}
      {items.length > 0 && <GuestNotice />}
    </main>
  );
}
