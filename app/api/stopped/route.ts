import { NextResponse } from "next/server";
import { AnalyzeError, setSeriesStopped } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Met une série « à l'arrêt » (stopped: true par défaut) ou la remet en cours (false). */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { tmdbId?: unknown; stopped?: unknown };
    const tmdbId = Number(body.tmdbId);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    const stopped = body.stopped !== false;
    const { ownerId } = await requireOwner();
    const result = await setSeriesStopped(ownerId, tmdbId, stopped);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AnalyzeError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[stopped]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
