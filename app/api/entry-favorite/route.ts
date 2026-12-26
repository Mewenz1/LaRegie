import { NextResponse } from "next/server";
import { findNotesProfile } from "@/lib/analyze";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { getPrefs } from "@/lib/prefs";

export const runtime = "nodejs";

/** Ajoute ou retire un coup de cœur (like Letterboxd) sur un titre déjà vu. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      kind?: unknown;
      tmdbId?: unknown;
      favorite?: unknown;
    };
    const kind = body.kind === "film" || body.kind === "tv" ? body.kind : null;
    const tmdbId = Number(body.tmdbId);
    if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    if (typeof body.favorite !== "boolean") {
      return NextResponse.json({ error: "Statut « coup de cœur » invalide." }, { status: 400 });
    }
    const favorite = body.favorite;

    const { ownerId } = await requireOwner();
    const prefs = await getPrefs(ownerId);
    const profileId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
    if (!profileId) {
      return NextResponse.json({ error: "Aucun historique pour ce type." }, { status: 404 });
    }
    const entry = await db.entry.findUnique({
      where: { profileId_tmdbId: { profileId, tmdbId } },
      select: { id: true },
    });
    if (!entry) {
      return NextResponse.json({ error: "Ce titre n'est pas dans ton historique." }, { status: 404 });
    }
    await db.entry.update({ where: { id: entry.id }, data: { favorite } });
    // Même titre dans le profil « notes » : on y garde le même coup de cœur.
    const notes = await findNotesProfile(kind, ownerId).catch(() => null);
    if (notes && notes.id !== profileId) {
      const notesEntry = await db.entry.findUnique({
        where: { profileId_tmdbId: { profileId: notes.id, tmdbId } },
        select: { id: true },
      });
      if (notesEntry) {
        await db.entry.update({ where: { id: notesEntry.id }, data: { favorite } });
      }
    }
    return NextResponse.json({ ok: true, favorite });
  } catch (err) {
    console.error("[entry-favorite]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
