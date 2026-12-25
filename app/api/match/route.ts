import { NextResponse } from "next/server";
import { userMessage } from "@/lib/errors";
import { scoreTitle } from "@/lib/match";
import { loadProfile } from "@/lib/results";
import { getTitle } from "@/lib/tmdb";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * % de recommandation canonique d'un titre pour le profil actif :
 * fiche TMDB complète + Letterboxd (films) ou Series Graph (séries).
 * Même calcul que la fiche, les recommandations, les collections, la watchlist,
 * Noter, Par genre et la filmographie.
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

    const score = await scoreTitle(kind, detail, profile.entries);
    return NextResponse.json({ score });
  } catch (err) {
    console.error("[match]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
