import { cacheGet, cacheSet } from "./cache";
import type { MediaKind } from "./types";

/**
 * Version du calcul des pourcentages de films.
 * À augmenter quand le calcul change : les recommandations enregistrées sont
 * alors recalculées automatiquement à la première visite du profil.
 */
export const SCORE_VERSION = "film-v2";

const VERSION_TTL = 1000 * 60 * 60 * 24 * 365 * 5;

function versionKey(kind: MediaKind, profileId: string): string {
  return `score-version:${kind}:${profileId}`;
}

/**
 * Vrai si les suggestions enregistrées du profil datent d'une ancienne formule.
 * Les séries n'ont pas changé de calcul, et la démo / les anciens profils
 * Letterboxd ne peuvent pas être recalculés depuis la base.
 */
export async function isScoreVersionStale(
  kind: MediaKind,
  profile: { id: string; source: string },
): Promise<boolean> {
  if (kind !== "film") return false;
  if (profile.source === "demo" || profile.source === "letterboxd") return false;
  const saved = await cacheGet<string>(versionKey(kind, profile.id), VERSION_TTL).catch(() => null);
  return saved !== SCORE_VERSION;
}

/** Note la version du calcul pour ce profil (après un recalcul réussi). */
export async function markScoreVersion(kind: MediaKind, profileId: string): Promise<void> {
  if (kind !== "film") return;
  await cacheSet(versionKey(kind, profileId), SCORE_VERSION).catch(() => undefined);
}
