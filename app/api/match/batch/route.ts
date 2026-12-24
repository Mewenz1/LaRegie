import { NextResponse } from "next/server";
import { userMessage } from "@/lib/errors";
import { matchCandidate, matchScore } from "@/lib/match";
import { loadProfile } from "@/lib/results";
import { getTitle } from "@/lib/tmdb";

export const runtime = "nodejs";

const MAX_IDS = 24;
const CONCURRENCY = 4;

/**
 * % de recommandation (score TMDB seul) pour plusieurs titres du profil actif :
 * POST { kind, ids: number[] } -> { scores: { [tmdbId]: number } }.
 * Les titres sans score (TMDB ne répond pas) sont absents de la réponse.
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
    const entries = profile.entries;

    const scores: Record<number, number> = {};
    let next = 0;
    async function worker() {
      while (next < ids.length) {
        const id = ids[next++];
        try {
          const detail = await getTitle(kind, id);
          const value = matchScore(matchCandidate(kind, detail), entries);
          if (Number.isFinite(value)) scores[id] = Math.max(1, Math.min(99, Math.round(value)));
        } catch {
          // TMDB ne répond pas pour ce titre : on l'omet.
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, ids.length) }, () => worker()));
    return NextResponse.json({ scores });
  } catch (err) {
    console.error("[match/batch]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
