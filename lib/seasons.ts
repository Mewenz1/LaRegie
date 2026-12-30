export type SeasonRatingRow = {
  number: number;
  year: number | null;
  airDate: string | null;
  /** Nombre d'épisodes de la saison (null si TMDB ne le donne pas). */
  episodes: number | null;
  upcoming: boolean;
  rating: number | null;
  watchedAt: string | null;
};

/** Liste des saisons d'une série (TMDB + saisons déjà enregistrées), triée par numéro. */
export function buildSeasonRatings(
  seasonList: { number: number; year: number | null; airDate: string | null; episodes?: number | null }[],
  rows: { season: number; rating: number | null; watchedAt: string | null }[],
  today: string,
): SeasonRatingRow[] {
  const metaByNumber = new Map(seasonList.map((s) => [s.number, s]));
  const rowByNumber = new Map(rows.map((r) => [r.season, r]));
  const numbers = [...new Set([...seasonList.map((s) => s.number), ...rows.map((r) => r.season)])].sort(
    (a, b) => a - b,
  );
  return numbers.map((number) => {
    const meta = metaByNumber.get(number);
    const row = rowByNumber.get(number);
    const airDate = meta?.airDate ?? null;
    const rating = row?.rating ?? null;
    const watchedAt = row?.watchedAt ?? null;
    const upcoming = airDate ? airDate > today : rating == null && watchedAt == null;
    return { number, year: meta?.year ?? null, airDate, episodes: meta?.episodes ?? null, upcoming, rating, watchedAt };
  });
}

/** Note d'une série = moyenne des notes de ses saisons (arrondie au dixième). */
export function averageSeasonRatings(ratings: (number | null | undefined)[]): number | null {
  const values = ratings.filter((r): r is number => typeof r === "number" && Number.isFinite(r));
  if (!values.length) return null;
  const sum = values.reduce((acc, r) => acc + r, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

/** « Saison 2 » (texte simple, sans titre de série). */
export function seasonName(season: number): string {
  return `Saison ${season}`;
}
