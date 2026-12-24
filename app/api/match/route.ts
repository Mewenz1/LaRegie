import { NextResponse } from "next/server";
import { userMessage } from "@/lib/errors";
import { letterboxdRating } from "@/lib/letterboxd-rating";
import { matchCandidate, matchScore } from "@/lib/match";
import { loadProfile } from "@/lib/results";
import { seriesGraphRatings } from "@/lib/seriesgraph";
import { getTitle } from "@/lib/tmdb";

export const runtime = "nodejs";

/**
 * % de recommandation d'un titre pour le profil actif, avec la note complète :
 * Letterboxd pour les films, Series Graph pour les séries.
 * La fiche affiche d'abord le score TMDB seul, puis le remplace par celui-ci.
 */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") === "tv" ? "tv" : "film";
    const tmdbId = Number(url.searchParams.get("id"));
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    const [detail, profile] = await Promise.all([getTitle(kind, tmdbId), loadProfile(kind)]);
    if (!profile) return NextResponse.json({ score: null });

    const candidate = matchCandidate(kind, detail);
    const base = matchScore(candidate, profile.entries);
    if (kind === "film") {
      candidate.letterboxd = await letterboxdRating(tmdbId).catch(() => null);
    } else {
      const ratings = await seriesGraphRatings([tmdbId]).catch(() => new Map());
      candidate.seriesGraph = ratings.get(tmdbId) ?? null;
    }
    const score = matchScore(candidate, profile.entries);
    return NextResponse.json({ score, base });
  } catch (err) {
    console.error("[match]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
