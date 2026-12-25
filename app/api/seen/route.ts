import { NextResponse, after } from "next/server";
import { AnalyzeError, markSeen } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { warmProfileScores } from "@/lib/score-cache";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Marque un titre comme vu sans note, ou annule ce marquage. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      kind?: unknown;
      tmdbId?: unknown;
      seen?: unknown;
    };
    const kind = body.kind === "film" || body.kind === "tv" ? body.kind : null;
    const tmdbId = Number(body.tmdbId);
    if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    if (typeof body.seen !== "boolean") {
      return NextResponse.json({ error: "Statut « vu » invalide." }, { status: 400 });
    }
    const { ownerId } = await requireOwner();
    const result = await markSeen(ownerId, kind, tmdbId, body.seen);
    after(() => warmProfileScores(kind, ownerId).catch(() => undefined));
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AnalyzeError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[seen]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
