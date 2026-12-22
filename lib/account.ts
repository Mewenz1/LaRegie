import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db } from "./db";

/** Mots de passe : dérivés par scrypt, jamais stockés en clair. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [algo, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Passe les données du compte éphémère (invité) au compte permanent :
 * - les profils « notes » sont rattachés au propriétaire du compte ;
 * - la ligne Prefs de l'invité (plateformes, profils actifs) est copiée.
 */
export async function adoptGuestData(guestOwnerId: string, accountOwnerId: string): Promise<void> {
  await db.profile
    .updateMany({
      where: { source: "notes", username: guestOwnerId },
      data: { username: accountOwnerId },
    })
    .catch(() => undefined);

  // Les titres exclus suivent aussi le compte.
  await db.excludedTitle
    .updateMany({
      where: { ownerId: guestOwnerId },
      data: { ownerId: accountOwnerId },
    })
    .catch(() => undefined);

  // La watchlist suit aussi le compte.
  await db.watchlistItem
    .updateMany({
      where: { ownerId: guestOwnerId },
      data: { ownerId: accountOwnerId },
    })
    .catch(() => undefined);

  // Les affiches personnalisées aussi.
  await db.posterOverride
    .updateMany({
      where: { ownerId: guestOwnerId },
      data: { ownerId: accountOwnerId },
    })
    .catch(() => undefined);

  const guest = await db.prefs.findUnique({ where: { id: guestOwnerId } });
  if (!guest) return;
  const existing = await db.prefs.findUnique({ where: { id: accountOwnerId } });
  if (existing) {
    await db.prefs.update({
      where: { id: accountOwnerId },
      data: {
        filmProfileId: existing.filmProfileId ?? guest.filmProfileId,
        tvProfileId: existing.tvProfileId ?? guest.tvProfileId,
        platforms: existing.platforms === "[]" ? guest.platforms : existing.platforms,
      },
    });
  } else {
    await db.prefs.create({
      data: {
        id: accountOwnerId,
        platforms: guest.platforms,
        mode: guest.mode,
        includeWatchlist: guest.includeWatchlist,
        filmProfileId: guest.filmProfileId,
        tvProfileId: guest.tvProfileId,
      },
    });
  }
  await db.prefs.delete({ where: { id: guestOwnerId } }).catch(() => undefined);
}
