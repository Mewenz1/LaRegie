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
