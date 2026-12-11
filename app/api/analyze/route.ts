import { NextResponse } from "next/server";
import { analyzeUser } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      kind?: unknown;
      source?: unknown;
      username?: unknown;
    };

    if (body.kind !== "film" && body.kind !== "tv") {
      return NextResponse.json({ error: "Type de profil inconnu." }, { status: 400 });
    }
    const kind = body.kind;
    const source = kind === "film" ? "letterboxd" : "serializd";
    if (body.source !== undefined && body.source !== source) {
      return NextResponse.json({ error: "Source incompatible avec ce type de profil." }, { status: 400 });
    }
    if (typeof body.username !== "string" || !body.username.trim()) {
      return NextResponse.json({ error: "Indique un nom d'utilisateur." }, { status: 400 });
    }

    const result = await analyzeUser(kind, source, body.username);
    return NextResponse.json(result);
  } catch (err) {
    console.error("[analyze]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 400 });
  }
}
