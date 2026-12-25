import { NextResponse, after } from "next/server";
import { AnalyzeError, refreshNotes } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { warmProfileScores } from "@/lib/score-cache";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Recalcule les propositions à partir des notes déjà enregistrées. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { kind?: unknown };
    const kind = body.kind === "film" || body.kind === "tv" ? body.kind : null;
    if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
    const { ownerId } = await requireOwner();
    const result = await refreshNotes(kind, ownerId);
    after(() => warmProfileScores(kind, ownerId).catch(() => undefined));
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AnalyzeError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[notes:refresh]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
