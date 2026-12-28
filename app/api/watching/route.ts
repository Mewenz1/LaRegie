import { NextResponse } from "next/server";
import { AnalyzeError, markWatching } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Ajoute une série à « En cours de visionnage » (réponse « Non » à « Vus en entier ? »). */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { tmdbId?: unknown };
    const tmdbId = Number(body.tmdbId);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    const { ownerId } = await requireOwner();
    // Pas de recalcul des recommandations ici : il attend les notes de saisons.
    const result = await markWatching(ownerId, tmdbId);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AnalyzeError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[watching]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
