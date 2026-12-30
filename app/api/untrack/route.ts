import { NextResponse, after } from "next/server";
import { AnalyzeError, untrackSeries } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { warmProfileScores } from "@/lib/score-cache";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Ne plus suivre une série : la retire d'En cours et d'À l'arrêt, la garde dans Vus avec ses notes. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { tmdbId?: unknown };
    const tmdbId = Number(body.tmdbId);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Série invalide." }, { status: 400 });
    }
    const { ownerId } = await requireOwner();
    await untrackSeries(ownerId, tmdbId);
    after(() => warmProfileScores("tv", ownerId).catch(() => undefined));
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AnalyzeError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[untrack]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
