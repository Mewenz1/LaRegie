import { NextResponse, after } from "next/server";
import { refreshDirtyProfiles } from "@/lib/analyze";
import { purgeOldCaches } from "@/lib/cache-purge";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { warmProfileScores } from "@/lib/score-cache";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Recalcule les recommandations dont les notes ont changé (appelé après une note). */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { kind?: unknown };
    if (body.kind !== "film" && body.kind !== "tv") {
      return NextResponse.json({ error: "Type de profil inconnu." }, { status: 400 });
    }
    const kind = body.kind;
    const { ownerId } = await requireOwner();
    const result = await refreshDirtyProfiles(ownerId, kind);
    after(() =>
      Promise.all([warmProfileScores(kind, ownerId), purgeOldCaches()]).catch(() => undefined),
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[refresh-dirty]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
