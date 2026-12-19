import { NextResponse } from "next/server";
import { userMessage } from "@/lib/errors";
import { titleImages } from "@/lib/tmdb";

export const runtime = "nodejs";

/** Photos de fond TMDB d'un film ou d'une série, pour l'arrière-plan du profil. */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") === "tv" ? "tv" : "film";
    const tmdbId = Number(url.searchParams.get("tmdbId"));
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    const { backdrops } = await titleImages(kind, tmdbId);
    return NextResponse.json({
      backdrops: backdrops.map((b) => b.replace("/w780/", "/w1280/")),
    });
  } catch (err) {
    console.error("[backdrops]", err);
    return NextResponse.json({ error: userMessage(err), backdrops: [] }, { status: 500 });
  }
}
