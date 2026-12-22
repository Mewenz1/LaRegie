import { NextResponse } from "next/server";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { clearPosterOverride, setPosterOverride } from "@/lib/poster-overrides";

export const runtime = "nodejs";

const TMDB_IMAGE = /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/;

/** Change l'affiche d'un titre pour le compte courant, ou remet l'affiche d'origine. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      kind?: unknown;
      tmdbId?: unknown;
      poster?: unknown;
    };
    const kind = body.kind === "film" || body.kind === "tv" ? body.kind : null;
    const tmdbId = Number(body.tmdbId);
    if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    const { ownerId } = await requireOwner();
    if (body.poster === null || body.poster === "") {
      await clearPosterOverride(ownerId, kind, tmdbId);
      return NextResponse.json({ ok: true, poster: null });
    }
    const poster = typeof body.poster === "string" ? body.poster.trim() : "";
    if (!TMDB_IMAGE.test(poster)) {
      return NextResponse.json({ error: "Affiche invalide." }, { status: 400 });
    }
    await setPosterOverride(ownerId, kind, tmdbId, poster);
    return NextResponse.json({ ok: true, poster });
  } catch (err) {
    console.error("[poster:post]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
