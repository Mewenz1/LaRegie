import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { saveSavedGenreNotes } from "@/lib/genre-picks";
import { GENRES_COOKIE, GENRES_MAX_AGE, parseSavedGenreNotes } from "@/lib/genre-prefs";
import { requireOwner } from "@/lib/owner";

export const runtime = "nodejs";

/** Enregistre les notes /10 des genres choisies (cookie, sans compte). */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { kind?: unknown; notes?: unknown };
    if (body.kind !== "film" && body.kind !== "tv") {
      return NextResponse.json({ error: "Type inconnu." }, { status: 400 });
    }
    const kind = body.kind;
    const notes: Record<string, number> = {};
    if (body.notes && typeof body.notes === "object" && !Array.isArray(body.notes)) {
      for (const [slug, value] of Object.entries(body.notes as Record<string, unknown>)) {
        const n = Number(value);
        if (typeof slug !== "string" || !slug || !Number.isFinite(n)) continue;
        const clamped = Math.min(10, Math.max(0, Math.round(n)));
        // 5 = neutre : inutile de l'enregistrer.
        if (clamped !== 5) notes[slug] = clamped;
      }
    }
    // Les choix suivent le compte (ou l'invité) : enregistrés dans sa ligne Prefs.
    const owner = await requireOwner();
    await saveSavedGenreNotes(kind, owner.ownerId, notes);
    // Copie dans un cookie pour les anciens choix et les pages sans profil.
    const jar = await cookies();
    const saved = parseSavedGenreNotes(jar.get(GENRES_COOKIE)?.value);
    const next = { ...saved, [kind]: notes };
    jar.set(GENRES_COOKIE, JSON.stringify(next), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: GENRES_MAX_AGE,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[genre-prefs]", err);
    return NextResponse.json({ error: "Enregistrement impossible." }, { status: 500 });
  }
}
