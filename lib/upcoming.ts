import { weekStartOf } from "./agenda";
import { db } from "./db";
import { getPrefs } from "./prefs";
import { parseFrProviders, type RawProviders } from "./providers";
import { todayParis } from "./series-progress";
import { getTitle, hasTmdbKey, watchProvidersFr } from "./tmdb";
import type { EnrichedTitle, Provider, ProfileView } from "./types";

/** Un événement à venir : prochain épisode, prochaine saison datée ou saison annoncée sans date. */
export type UpcomingItem = {
  entry: EnrichedTitle;
  /** « Saison 9 · Épisode 1 » ou « Saison 9 ». */
  label: string;
  /** Prochain épisode à cocher depuis la carte, ou null pour une saison sans épisode connu. */
  episode: { season: number; episode: number } | null;
  /** Date « AAAA-MM-JJ », ou chaîne vide si la date est inconnue. */
  airDate: string;
  providers: Provider[];
};

export type UpcomingGroups = {
  /** Prochains épisodes des saisons en cours de diffusion. */
  enCeMoment: UpcomingItem[];
  /** Prochaines saisons avec une date de début. */
  bientot: UpcomingItem[];
  /** Saisons annoncées sans date. */
  sansDate: UpcomingItem[];
};

const DAY_MS = 1000 * 60 * 60 * 24;
/** Statuts TMDB d'une série encore en cours : à revérifier chaque jour. */
const ACTIVE_STATUS = new Set(["Returning Series", "In Production", "Planned", "Pilot"]);
/** Séries terminées ou annulées : revérifiées une fois par mois seulement. */
const ENDED_REFRESH_MS = 30 * DAY_MS;

type Schedule = {
  status: string | null;
  nextSeason: number | null;
  nextAirDate: string | null;
  undatedSeason: number | null;
  nextEpSeason: number | null;
  nextEpNumber: number | null;
  nextEpAirDate: string | null;
  providers: string;
};

const EMPTY_SCHEDULE: Schedule = {
  status: null,
  nextSeason: null,
  nextAirDate: null,
  undatedSeason: null,
  nextEpSeason: null,
  nextEpNumber: null,
  nextEpAirDate: null,
  providers: "[]",
};

function isStale(row: { status: string | null; updatedAt: Date }, now: number): boolean {
  const age = now - row.updatedAt.getTime();
  return age > (ACTIVE_STATUS.has(row.status ?? "") ? DAY_MS : ENDED_REFRESH_MS);
}

function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

function parseProviders(json: string): Provider[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? (parsed as Provider[]) : [];
  } catch {
    return [];
  }
}

/**
 * Prochaines sorties des séries du compte : prochains épisodes, prochaines saisons
 * datées et saisons annoncées sans date.
 *
 * Les infos sont gardées en base (table SeriesSchedule) : la page lit une seule
 * requête et n'interroge TMDB que pour les séries jamais vérifiées ou dont la
 * date peut avoir changé (séries en cours : une fois par jour).
 */
export async function loadUpcoming(profile: ProfileView, today?: string): Promise<UpcomingGroups> {
  const empty: UpcomingGroups = { enCeMoment: [], bientot: [], sansDate: [] };
  if (profile.kind !== "tv" || !hasTmdbKey()) return empty;
  const day = today ?? todayParis();
  const entries = profile.entries;
  const ids = [...new Set(entries.map((e) => e.tmdbId))];
  if (ids.length === 0) return empty;

  const rows = await db.seriesSchedule
    .findMany({ where: { tmdbId: { in: ids } } })
    .catch(() => [] as (Schedule & { tmdbId: number; updatedAt: Date })[]);
  const rowById = new Map(rows.map((r) => [r.tmdbId, r]));
  const byId = new Map<number, Schedule>(rows.map((r) => [r.tmdbId, r]));
  const now = Date.now();
  const toCheck = ids.filter((id) => {
    const row = rowById.get(id);
    return !row || isStale(row, now);
  });

  // Vérification TMDB par lots, puis enregistrement en base.
  for (let i = 0; i < toCheck.length; i += 16) {
    const chunk = toCheck.slice(i, i + 16);
    const results = await Promise.all(
      chunk.map(async (id) => {
        const [detail, rawProviders] = await Promise.all([
          getTitle("tv", id).catch(() => null),
          watchProvidersFr("tv", id).catch(() => null),
        ]);
        return { detail, rawProviders };
      }),
    );
    const fresh: { tmdbId: number; schedule: Schedule }[] = [];
    results.forEach(({ detail, rawProviders }, index) => {
      if (!detail) return;
      const seasonStart = new Map<number, string | null>();
      for (const s of detail.seasonList) seasonStart.set(s.number, s.airDate);
      // Prochaine saison avec une date.
      const next = detail.seasonList
        .filter((s) => s.number >= 1 && s.airDate != null && s.airDate > day)
        .sort((a, b) => a.number - b.number)[0];
      // Dernière saison commencée, puis saison annoncée sans date.
      const lastAired = Math.max(
        0,
        ...detail.seasonList.filter((s) => s.airDate != null && s.airDate <= day).map((s) => s.number),
      );
      const undated =
        detail.seasonList
          .filter((s) => s.number > lastAired && s.airDate == null)
          .sort((a, b) => a.number - b.number)[0] ?? null;
      // Prochain épisode : seulement dans une saison déjà commencée.
      const ep = detail.nextEpisode;
      let nextSeason = next?.number ?? null;
      let nextAirDate = next?.airDate ?? null;
      let epSeason: number | null = null;
      let epNumber: number | null = null;
      let epAirDate: string | null = null;
      if (ep && ep.airDate >= day) {
        const start = ep.season != null ? seasonStart.get(ep.season) ?? null : null;
        if (ep.season != null && start != null && start > day) {
          // Premier épisode d'une saison future : la saison elle-même suffit.
          if (nextSeason == null) {
            nextSeason = ep.season;
            nextAirDate = ep.airDate;
          }
        } else {
          epSeason = ep.season;
          epNumber = ep.episode;
          epAirDate = ep.airDate;
        }
      }
      fresh.push({
        tmdbId: chunk[index],
        schedule: {
          status: detail.status ?? null,
          nextSeason,
          nextAirDate,
          undatedSeason: undated?.number ?? null,
          nextEpSeason: epSeason,
          nextEpNumber: epNumber,
          nextEpAirDate: epAirDate,
          providers: JSON.stringify(parseFrProviders(rawProviders as RawProviders | null)),
        },
      });
    });
    if (fresh.length === 0) continue;
    await db
      .$transaction(
        fresh.map(({ tmdbId, schedule }) =>
          db.seriesSchedule.upsert({
            where: { tmdbId },
            create: { tmdbId, ...schedule },
            update: schedule,
          }),
        ),
      )
      .catch((err) => console.error("[upcoming] cache", err));
    for (const { tmdbId, schedule } of fresh) byId.set(tmdbId, schedule);
  }

  const enCeMoment: UpcomingItem[] = [];
  const bientot: UpcomingItem[] = [];
  const sansDate: UpcomingItem[] = [];
  for (const entry of entries) {
    const row = byId.get(entry.tmdbId) ?? EMPTY_SCHEDULE;
    const providers = parseProviders(row.providers);
    if (row.nextEpAirDate && row.nextEpAirDate >= day) {
      const label =
        row.nextEpSeason != null && row.nextEpNumber != null
          ? `Saison ${row.nextEpSeason} · Épisode ${row.nextEpNumber}`
          : "Prochain épisode";
      const episode =
        row.nextEpSeason != null && row.nextEpNumber != null
          ? { season: row.nextEpSeason, episode: row.nextEpNumber }
          : null;
      enCeMoment.push({ entry, label, episode, airDate: row.nextEpAirDate, providers });
    }
    if (row.nextSeason != null && row.nextAirDate && row.nextAirDate > day) {
      bientot.push({ entry, label: `Saison ${row.nextSeason}`, episode: null, airDate: row.nextAirDate, providers });
    } else if (row.nextAirDate == null && row.undatedSeason != null) {
      sansDate.push({ entry, label: `Saison ${row.undatedSeason}`, episode: null, airDate: "", providers });
    }
  }
  const byDate = (a: UpcomingItem, b: UpcomingItem) =>
    a.airDate.localeCompare(b.airDate) || a.entry.title.localeCompare(b.entry.title, "fr");
  const byTitle = (a: UpcomingItem, b: UpcomingItem) => a.entry.title.localeCompare(b.entry.title, "fr");
  return {
    enCeMoment: enCeMoment.sort(byDate),
    bientot: bientot.sort(byDate),
    sansDate: sansDate.sort(byTitle),
  };
}

/**
 * Nombre de séries du compte avec un épisode ou une saison cette semaine (lundi → dimanche).
 * Lit seulement le cache en base (aucun appel TMDB), pour l'en-tête.
 */
export async function loadUpcomingWeekCount(ownerId: string | null): Promise<number> {
  if (!ownerId) return 0;
  const prefs = await getPrefs(ownerId);
  if (!prefs.tvProfileId) return 0;
  const entries = await db.entry
    .findMany({ where: { profileId: prefs.tvProfileId }, select: { tmdbId: true } })
    .catch(() => []);
  const ids = entries.map((e) => e.tmdbId);
  if (ids.length === 0) return 0;
  const day = todayParis();
  const start = weekStartOf(day) ?? day;
  const end = addDays(start, 6);
  const rows = await db.seriesSchedule
    .findMany({
      where: { tmdbId: { in: ids } },
      select: { nextEpAirDate: true, nextAirDate: true },
    })
    .catch(() => []);
  const inWeek = (d: string | null) => Boolean(d && d >= start && d <= end);
  return rows.filter((r) => inWeek(r.nextEpAirDate) || inWeek(r.nextAirDate)).length;
}
