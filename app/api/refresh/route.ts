import { NextResponse } from "next/server";
import { buildPlatformSuggestions, refreshProfile } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { kind?: unknown; scope?: unknown };
    if (body.kind !== "film" && body.kind !== "tv") {
      return NextResponse.json({ error: "Type de profil inconnu." }, { status: 400 });
    }
    // scope « platforms » : cherche des titres sur les plateformes choisies, sans toucher aux propositions de base.
    if (body.scope === "platforms") {
      const { ownerId } = await requireOwner();
      const result = await buildPlatformSuggestions(body.kind, ownerId);
      return NextResponse.json({ ok: true, ...result });
    }
    const result = await refreshProfile(body.kind);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[refresh]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 400 });
  }
}
