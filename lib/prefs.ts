import { db } from "./db";
import { FR_PLATFORMS } from "./providers";

export type PlatformMode = "all" | "only" | "hide";

export type PrefsView = {
  platforms: string[];
  mode: PlatformMode;
  filmProfileId: string | null;
  tvProfileId: string | null;
  includeWatchlist: boolean;
};

export async function getPrefs(): Promise<PrefsView> {
  const row = await db.prefs.upsert({
    where: { id: "default" },
    create: { id: "default" },
    update: {},
  });
  let platforms: string[] = [];
  try {
    platforms = JSON.parse(row.platforms) as string[];
  } catch {
    platforms = [];
  }
  return {
    platforms,
    mode: (["all", "only", "hide"].includes(row.mode) ? row.mode : "all") as PlatformMode,
    filmProfileId: row.filmProfileId,
    tvProfileId: row.tvProfileId,
    includeWatchlist: row.includeWatchlist,
  };
}

export async function savePrefs(patch: Partial<PrefsView>) {
  const data: {
    platforms?: string;
    mode?: string;
    filmProfileId?: string | null;
    tvProfileId?: string | null;
    includeWatchlist?: boolean;
  } = {};
  if (patch.platforms) data.platforms = JSON.stringify(patch.platforms);
  if (patch.mode) data.mode = patch.mode;
  if (patch.filmProfileId !== undefined) data.filmProfileId = patch.filmProfileId;
  if (patch.tvProfileId !== undefined) data.tvProfileId = patch.tvProfileId;
  if (patch.includeWatchlist !== undefined) data.includeWatchlist = patch.includeWatchlist;
  await db.prefs.upsert({
    where: { id: "default" },
    create: { id: "default", ...data },
    update: data,
  });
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
