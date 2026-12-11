import { NextResponse } from "next/server";
import { refreshProfile } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { kind?: unknown };
    if (body.kind !== "film" && body.kind !== "tv") {
      return NextResponse.json({ error: "Type de profil inconnu." }, { status: 400 });
    }
    const result = await refreshProfile(body.kind);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[refresh]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 400 });
  }
}
