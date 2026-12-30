import { NextResponse, after } from "next/server";
import { AnalyzeError, leaveWatchingIfEmpty, setSeasonEntry } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";
import { markSeasonSeen } from "@/lib/episode-seen";
import { requireOwner } from "@/lib/owner";
import { warmProfileScores } from "@/lib/score-cache";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Enregistre la note et/ou la date de fin d'une saison de série. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      tmdbId?: unknown;
      season?: unknown;
      stars?: unknown;
      date?: unknown;
    };
    const tmdbId = Number(body.tmdbId);
    const season = Number(body.season);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    if (!Number.isInteger(season) || season < 1) {
      return NextResponse.json({ error: "Numéro de saison invalide." }, { status: 400 });
    }
    const change: { stars?: number | null; date?: string | null } = {};
    if ("stars" in body) change.stars = body.stars === null ? null : Number(body.stars);
    if ("date" in body) change.date = body.date === null || body.date === "" ? null : String(body.date);
    if (change.stars === undefined && change.date === undefined) {
      return NextResponse.json({ error: "Rien à enregistrer." }, { status: 400 });
    }

    const { ownerId } = await requireOwner();
    const result = await setSeasonEntry(ownerId, tmdbId, season, change);
    // Noter une saison marque tous ses épisodes comme vus.
    if (change.stars != null) {
      await markSeasonSeen(ownerId, tmdbId, season, true).catch((err) => console.error("[season-entry] episodes", err));
    } else {
      // Note ou date effacée : la série quitte « En cours » s'il ne reste rien.
      await leaveWatchingIfEmpty(ownerId, tmdbId).catch((err) => console.error("[season-entry] en cours", err));
    }
    after(() => warmProfileScores("tv", ownerId).catch(() => undefined));
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof AnalyzeError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[season-entry]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
