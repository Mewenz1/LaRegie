import type { MediaKind } from "./types";

/** Clé d'une affiche personnalisée : type de titre + identifiant TMDB. */
export function posterKey(kind: string, tmdbId: number): string {
  return `${kind}:${tmdbId}`;
}

/** Affiche à montrer pour un titre : l'affiche choisie si elle existe, sinon celle d'origine. */
export function effectivePoster(
  overrides: Record<string, string>,
  kind: MediaKind,
  tmdbId: number,
  poster: string | null,
): string | null {
  return overrides[posterKey(kind, tmdbId)] ?? poster;
}
