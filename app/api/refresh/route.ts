import { NextResponse, after } from "next/server";
import { buildPlatformSuggestions, refreshProfile } from "@/lib/analyze";
import { purgeOldCaches } from "@/lib/cache-purge";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { warmProfileScores } from "@/lib/score-cache";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { kind?: unknown; scope?: unknown };
    if (body.kind !== "film" && body.kind !== "tv") {
      return NextResponse.json({ error: "Type de profil inconnu." }, { status: 400 });
    }
    // scope « platforms » : cherche des titres sur les plateformes choisies, sans toucher aux propositions de base.
    const kind = body.kind;
    if (body.scope === "platforms") {
      const { ownerId } = await requireOwner();
      const result = await buildPlatformSuggestions(kind, ownerId);
      after(() =>
        Promise.all([warmProfileScores(kind, ownerId), purgeOldCaches()]).catch(() => undefined),
      );
      return NextResponse.json({ ok: true, ...result });
    }
    const result = await refreshProfile(kind);
    const { ownerId } = await requireOwner();
    after(() =>
      Promise.all([warmProfileScores(kind, ownerId), purgeOldCaches()]).catch(() => undefined),
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[refresh]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 400 });
  }
}
