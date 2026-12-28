import { db } from "./db";
import { getOwnerId, requireOwner } from "./owner";
import { FR_PLATFORMS } from "./providers";
import type { MediaKind } from "./types";

export type PlatformMode = "all" | "only";

export type PrefsView = {
  platforms: string[];
  mode: PlatformMode;
  filmProfileId: string | null;
  tvProfileId: string | null;
  includeWatchlist: boolean;
  /** Objectif annuel de séances au cinéma (films), ou null. */
  cinemaGoal: number | null;
};

const EMPTY_PREFS: PrefsView = {
  platforms: [],
  mode: "all",
  filmProfileId: null,
  tvProfileId: null,
  includeWatchlist: false,
  cinemaGoal: null,
};

/**
 * Préférences du propriétaire courant (compte ou invité).
 * Sans cookie (première visite), renvoie des préférences vides sans écrire en base.
 * `ownerId` permet de cibler un propriétaire précis.
 */
export async function getPrefs(ownerId?: string | null): Promise<PrefsView> {
  const id = ownerId === undefined ? await getOwnerId() : ownerId;
  if (!id) return { ...EMPTY_PREFS };
  // Lecture d'abord : pas d'écriture à chaque page vue quand la ligne existe déjà.
  const row =
    (await db.prefs.findUnique({ where: { id } })) ??
    (await db.prefs.upsert({ where: { id }, create: { id }, update: {} }));
  let platforms: string[] = [];
  try {
    platforms = JSON.parse(row.platforms) as string[];
  } catch {
    platforms = [];
  }
  return {
    platforms,
    // « Mes plateformes » n'a de sens qu'avec au moins une plateforme choisie.
    mode: row.mode === "only" && platforms.length > 0 ? "only" : "all",
    filmProfileId: row.filmProfileId,
    tvProfileId: row.tvProfileId,
    includeWatchlist: row.includeWatchlist,
    cinemaGoal: row.cinemaGoal ?? null,
  };
}

/**
 * Enregistre les préférences du propriétaire courant. Sans cookie, crée un
 * compte éphémère (cookie invité). À appeler depuis une route API ou une action.
 */
export async function savePrefs(patch: Partial<PrefsView>, ownerId?: string | null) {
  const id = ownerId ?? (await requireOwner()).ownerId;
  const data: {
    platforms?: string;
    mode?: string;
    filmProfileId?: string | null;
    tvProfileId?: string | null;
    includeWatchlist?: boolean;
    cinemaGoal?: number | null;
  } = {};
  if (patch.platforms) data.platforms = JSON.stringify(patch.platforms);
  if (patch.mode) data.mode = patch.mode;
  if (patch.filmProfileId !== undefined) data.filmProfileId = patch.filmProfileId;
  if (patch.tvProfileId !== undefined) data.tvProfileId = patch.tvProfileId;
  if (patch.includeWatchlist !== undefined) data.includeWatchlist = patch.includeWatchlist;
  if (patch.cinemaGoal !== undefined) data.cinemaGoal = patch.cinemaGoal;
  await db.prefs.upsert({
    where: { id },
    create: { id, ...data },
    update: data,
  });
}

/** Version des clés de cache « Mes plateformes » (purge des anciennes versions). */
export const PLATFORM_CACHE_VERSION = "v5";

/** Clé de cache des propositions « Mes plateformes » d'un profil (table TmdbCache). */
export function platformSuggestionsKey(kind: MediaKind, profileId: string, platforms: string[]): string {
  // Version de clé : change quand le calcul des pourcentages change, pour ne pas relire un ancien cache.
  return `plateformes:${PLATFORM_CACHE_VERSION}:${kind}:${profileId}:${[...new Set(platforms)].sort().join(",")}`;
}

/** Liste complète des plateformes FR (films et séries), pour le choix dans le profil. */
export async function platformOptionsAll(): Promise<{ code: string; name: string }[]> {
  const [films, tv] = await Promise.all([platformOptions("film"), platformOptions("tv")]);
  const names = new Map<string, string>();
  for (const p of [...films, ...tv]) if (!names.has(p.code)) names.set(p.code, p.name);
  const order = new Map(FR_PLATFORMS.map((p, i) => [p.code, i]));
  return [...names.entries()]
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => (order.get(a.code) ?? 99) - (order.get(b.code) ?? 99) || a.name.localeCompare(b.name, "fr"));
}

/** Liste des plateformes FR pour les cases à cocher (TMDB si dispo, sinon repli statique). */
export async function platformOptions(kind: "film" | "tv"): Promise<{ code: string; name: string }[]> {
  const { hasTmdbKey, frProviderCatalog } = await import("./tmdb");
  if (hasTmdbKey()) {
    try {
      const catalog = await frProviderCatalog(kind);
      if (catalog.length) {
        // Garde les plateformes connues en tête, puis le reste par ordre alphabétique.
        const order = new Map(FR_PLATFORMS.map((p, i) => [p.code, i]));
        return catalog.sort((a, b) => (order.get(a.code) ?? 99) - (order.get(b.code) ?? 99) || a.name.localeCompare(b.name, "fr"));
      }
    } catch {
      // repli statique
    }
  }
  return FR_PLATFORMS.map(({ code, name }) => ({ code, name }));
}
