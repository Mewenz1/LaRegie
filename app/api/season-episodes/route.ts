import { NextResponse } from "next/server";
import { getSeasonEpisodes, hasTmdbKey } from "@/lib/tmdb";

export const runtime = "nodejs";

/** Liste des épisodes d'une saison d'une série (ouverture d'une saison). */
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const tmdbId = Number(params.get("tmdbId"));
    const season = Number(params.get("season"));
    if (!Number.isInteger(tmdbId) || tmdbId <= 0 || !Number.isInteger(season) || season < 1) {
      return NextResponse.json({ error: "Saison invalide." }, { status: 400 });
    }
    if (!hasTmdbKey()) {
      return NextResponse.json({ error: "TMDB n'est pas configuré." }, { status: 400 });
    }
    const episodes = await getSeasonEpisodes(tmdbId, season);
    return NextResponse.json({ episodes });
  } catch (err) {
    console.error("[season-episodes]", err);
    return NextResponse.json({ error: "Épisodes indisponibles pour le moment." }, { status: 502 });
  }
}
