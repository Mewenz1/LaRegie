import { NextResponse, after } from "next/server";
import { importLetterboxd } from "@/lib/analyze";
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
    if (file.size > 25 * 1024 * 1024) {
      return NextResponse.json({ error: "Fichier trop volumineux (25 Mo maximum)." }, { status: 400 });
    }
    const name = file.name || "letterboxd.zip";
    if (!/\.(csv|zip)$/i.test(name)) {
      return NextResponse.json({ error: "Format non pris en charge : utilise un CSV ou ZIP Letterboxd." }, { status: 400 });
    }
    const { ownerId } = await requireOwner();
    const result = await importLetterboxd(name, new Uint8Array(await file.arrayBuffer()));
    after(() => warmProfileScores("film", ownerId).catch(() => undefined));
    return NextResponse.json({ ok: true, kind: "film", ...result });
  } catch (err) {
    console.error("[import-letterboxd]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 400 });
  }
}
