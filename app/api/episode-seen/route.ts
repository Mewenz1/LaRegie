import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { markSeasonSeen, setEpisodeSeen } from "@/lib/episode-seen";
import { getViewer, requireOwner } from "@/lib/owner";
import { userMessage } from "@/lib/errors";

export const runtime = "nodejs";

/** Épisodes marqués « vus » par le propriétaire pour une série. */
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const tmdbId = Number(params.get("tmdbId"));
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    const viewer = await getViewer();
    if (!viewer) return NextResponse.json({ seen: [] });
    const rows = await db.episodeSeen.findMany({
      where: { ownerId: viewer.ownerId, tmdbId },
      select: { season: true, episode: true },
    });
    return NextResponse.json({ seen: rows });
  } catch (err) {
    console.error("[episode-seen]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}

/** Marque ou démarque un épisode, ou toute une saison (champ « all »). */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      tmdbId?: unknown;
      season?: unknown;
      episode?: unknown;
      seen?: unknown;
      all?: unknown;
    };
    const tmdbId = Number(body.tmdbId);
    const season = Number(body.season);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    if (!Number.isInteger(season) || season < 1 || season > 1000) {
      return NextResponse.json({ error: "Numéro de saison invalide." }, { status: 400 });
    }
    if (typeof body.seen !== "boolean") {
      return NextResponse.json({ error: "Champ « vu » manquant." }, { status: 400 });
    }
    const seen = body.seen;
    const { ownerId } = await requireOwner();
    if (typeof body.all === "boolean") {
      const count = await markSeasonSeen(ownerId, tmdbId, season, seen);
      return NextResponse.json({ ok: true, seen, count });
    }
    const episode = Number(body.episode);
    if (!Number.isInteger(episode) || episode < 0 || episode > 10000) {
      return NextResponse.json({ error: "Numéro d'épisode invalide." }, { status: 400 });
    }
    await setEpisodeSeen(ownerId, tmdbId, season, episode, seen);
    return NextResponse.json({ ok: true, seen });
  } catch (err) {
    console.error("[episode-seen]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
