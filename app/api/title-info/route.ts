import { NextResponse } from "next/server";
import { userMessage } from "@/lib/errors";
import { getTitle } from "@/lib/tmdb";

export const runtime = "nodejs";

/** Durée d'un film ou nombre de saisons et d'épisodes d'une série (panneau Détail). */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") === "tv" ? "tv" : "film";
    const tmdbId = Number(url.searchParams.get("id"));
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    const detail = await getTitle(kind, tmdbId);
    return NextResponse.json({
      runtime: detail.runtime,
      seasons: detail.seasons,
      episodes: detail.episodes,
    });
  } catch (err) {
    console.error("[title-info]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 400 });
  }
}
