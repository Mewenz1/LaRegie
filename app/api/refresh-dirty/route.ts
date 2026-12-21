import { NextResponse } from "next/server";
import { refreshDirtyProfiles } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Recalcule les recommandations dont les notes ont changé (appelé après une note). */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { kind?: unknown };
    if (body.kind !== "film" && body.kind !== "tv") {
      return NextResponse.json({ error: "Type de profil inconnu." }, { status: 400 });
    }
    const { ownerId } = await requireOwner();
    const result = await refreshDirtyProfiles(ownerId, body.kind);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[refresh-dirty]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
