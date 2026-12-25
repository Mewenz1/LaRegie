import { NextResponse, after } from "next/server";
import { AnalyzeError, findNotesProfile, rateTitle, unrateTitle } from "@/lib/analyze";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { warmProfileScores } from "@/lib/score-cache";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      kind?: unknown;
      tmdbId?: unknown;
      stars?: unknown;
    };
    const kind = body.kind === "film" || body.kind === "tv" ? body.kind : null;
    const tmdbId = Number(body.tmdbId);
    if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }

    const { ownerId } = await requireOwner();

    // stars: null = retirer la note.
    if (body.stars === null) {
      const result = await unrateTitle(ownerId, kind, tmdbId);
      after(() => warmProfileScores(kind, ownerId).catch(() => undefined));
      return NextResponse.json({ ok: true, ...result });
    }
    const stars = Number(body.stars);
    if (!Number.isFinite(stars)) {
      return NextResponse.json({ error: "Choisis une note entre 0,5 et 5 étoiles." }, { status: 400 });
    }
    const result = await rateTitle(ownerId, kind, tmdbId, stars);
    after(() => warmProfileScores(kind, ownerId).catch(() => undefined));
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AnalyzeError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[notes]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}

/** Notes actuelles du propriétaire courant (pour le panneau de notes). */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") === "tv" ? "tv" : "film";
    const { ownerId } = await requireOwner();
    const profile = await findNotesProfile(kind, ownerId);
    const entries = profile
      ? await db.entry.findMany({
          where: { profileId: profile.id },
          orderBy: { rating: "desc" },
          select: { tmdbId: true, title: true, year: true, poster: true, rating: true },
        })
      : [];
    return NextResponse.json({ ok: true, entries });
  } catch (err) {
    console.error("[notes:get]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
