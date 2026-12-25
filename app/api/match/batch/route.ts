import { NextResponse } from "next/server";
import { userMessage } from "@/lib/errors";
import { loadProfile } from "@/lib/results";
import { getCanonicalScores } from "@/lib/score-cache";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_IDS = 24;

/**
 * % de recommandation canonique pour plusieurs titres du profil actif :
 * POST { kind, ids: number[] } -> { scores: { [tmdbId]: number } }.
 * Même calcul que partout : fiche TMDB complète + Letterboxd (films) ou
 * Series Graph (séries). Les titres sans score (TMDB ne répond pas) sont absents.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { kind?: unknown; ids?: unknown } | null;
    const kind = body?.kind === "tv" ? "tv" : "film";
    const rawIds = Array.isArray(body?.ids) ? body.ids : [];
    const ids = [
      ...new Set(rawIds.map(Number).filter((n): n is number => Number.isInteger(n) && n > 0)),
    ].slice(0, MAX_IDS);
    if (!ids.length) return NextResponse.json({ scores: {} });

    const profile = await loadProfile(kind);
    if (!profile) return NextResponse.json({ scores: {} });

    const found = await getCanonicalScores(kind, profile.id, profile.entries, ids);
    const scores: Record<number, number> = {};
    for (const id of ids) {
      const value = found.get(id);
      if (typeof value === "number" && Number.isFinite(value)) {
        scores[id] = Math.max(1, Math.min(99, Math.round(value)));
      }
    }
    return NextResponse.json({ scores });
  } catch (err) {
    console.error("[match/batch]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
