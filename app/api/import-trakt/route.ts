import { NextResponse, after } from "next/server";
import { importTrakt } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { warmProfileScores } from "@/lib/score-cache";

export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Aucun fichier reçu." }, { status: 400 });
    }
    if (file.size > 50 * 1024 * 1024) {
      return NextResponse.json({ error: "Fichier trop volumineux (50 Mo maximum)." }, { status: 400 });
    }
    const name = file.name || "trakt-export.zip";
    if (!/\.(zip|json)$/i.test(name)) {
      return NextResponse.json({ error: "Format non pris en charge : utilise le ZIP de l'export Trakt." }, { status: 400 });
    }
    const { ownerId } = await requireOwner();
    const result = await importTrakt(name, new Uint8Array(await file.arrayBuffer()));
    after(() => warmProfileScores("tv", ownerId).catch(() => undefined));
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[import-trakt]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 400 });
  }
}
