import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { loadProfile } from "@/lib/results";
import { buildSeasonRatings } from "@/lib/seasons";
import { todayIso } from "@/lib/agenda";
import { getTitle, hasTmdbKey } from "@/lib/tmdb";

export const runtime = "nodejs";

/** Liste des saisons d'une série avec la note et la date déjà enregistrées (fiche reco). */
export async function GET(request: Request) {
  try {
    const tmdbId = Number(new URL(request.url).searchParams.get("tmdbId"));
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    if (!hasTmdbKey()) {
      return NextResponse.json({ error: "TMDB n'est pas configuré." }, { status: 400 });
    }
    const profile = await loadProfile("tv").catch(() => null);
    const rows = profile
      ? await db.seasonEntry
          .findMany({
            where: { profileId: profile.id, tmdbId },
            select: { season: true, rating: true, watchedAt: true },
          })
          .catch(() => [])
      : [];
    const detail = await getTitle("tv", tmdbId).catch(() => null);
    if (!detail) {
      return NextResponse.json({ error: "Saisons indisponibles pour le moment." }, { status: 502 });
    }
    const seasons = buildSeasonRatings(detail.seasonList, rows, todayIso());
    return NextResponse.json({ seasons });
  } catch (err) {
    console.error("[tv-seasons]", err);
    return NextResponse.json({ error: "Saisons indisponibles pour le moment." }, { status: 500 });
  }
}
