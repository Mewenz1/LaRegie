import { NextResponse } from "next/server";
import { AnalyzeError, importDiaryToAgenda } from "@/lib/analyze";
import { userMessage } from "@/lib/errors";
import { parseDiaryFile } from "@/lib/letterboxdImport";
import { requireOwner } from "@/lib/owner";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Ajoute diary.csv (ou le ZIP Letterboxd) à l'agenda des films : chaque séance
 * datée ajoute le film au jour de la séance. Les jours qui ont déjà une
 * activité dans l'agenda ne sont pas modifiés (ni film ajouté, ni date changée).
 */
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
    const name = file.name || "diary.csv";
    if (!/\.(csv|zip)$/i.test(name)) {
      return NextResponse.json({ error: "Format non pris en charge : utilise diary.csv ou le ZIP Letterboxd." }, { status: 400 });
    }
    const entries = parseDiaryFile(name, new Uint8Array(await file.arrayBuffer()));
    if (!entries.length) {
      return NextResponse.json(
        { error: "Aucune séance datée trouvée. Utilise le diary.csv de l'export Letterboxd." },
        { status: 400 },
      );
    }

    const { ownerId } = await requireOwner();
    const result = await importDiaryToAgenda(ownerId, entries);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AnalyzeError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[import-diary]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
