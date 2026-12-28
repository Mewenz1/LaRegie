import { NextResponse } from "next/server";
import { AnalyzeError, findNotesProfile, markSeen } from "@/lib/analyze";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { getPrefs } from "@/lib/prefs";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Marque un film comme vu au cinéma (ou retire la marque) et/ou enregistre
 * son souvenir de séance (texte libre court).
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      kind?: unknown;
      tmdbId?: unknown;
      cinema?: unknown;
      note?: unknown;
    };
    const kind = body.kind === "film" || body.kind === "tv" ? body.kind : null;
    const tmdbId = Number(body.tmdbId);
    if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
    if (kind !== "film") {
      return NextResponse.json({ error: "Seuls les films peuvent être marqués vus au cinéma." }, { status: 400 });
    }
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    const hasCinema = typeof body.cinema === "boolean";
    const hasNote = typeof body.note === "string" || body.note === null;
    if (!hasCinema && !hasNote) {
      return NextResponse.json({ error: "Rien à enregistrer." }, { status: 400 });
    }
    let note: string | null | undefined;
    if (hasNote) {
      if (body.note === null) note = null;
      else {
        const text = String(body.note).trim();
        if (text.length > 280) {
          return NextResponse.json({ error: "Le souvenir de séance est limité à 280 caractères." }, { status: 400 });
        }
        note = text || null;
      }
    }
    const data: { cinema?: boolean; cinemaNote?: string | null } = {};
    if (hasCinema) data.cinema = body.cinema === true;
    if (note !== undefined) data.cinemaNote = note;

    const { ownerId } = await requireOwner();
    const prefs = await getPrefs(ownerId);
    let profileId = prefs.filmProfileId;
    if (!profileId) {
      return NextResponse.json({ error: "Aucun historique pour ce type." }, { status: 404 });
    }
    let entry = await db.entry.findUnique({
      where: { profileId_tmdbId: { profileId, tmdbId } },
      select: { id: true, cinema: true, cinemaNote: true },
    });
    if (!entry) {
      // Film pas encore dans l'historique : le marquer « vu au cinéma » le marque vu.
      if (data.cinema !== true) {
        return NextResponse.json({ error: "Ce film n'est pas dans ton historique." }, { status: 404 });
      }
      await markSeen(ownerId, "film", tmdbId, true);
      // Le profil actif peut changer (création du profil « notes »).
      profileId = (await getPrefs(ownerId)).filmProfileId;
      if (!profileId) {
        return NextResponse.json({ error: "Ce film n'est pas dans ton historique." }, { status: 404 });
      }
      entry = await db.entry.findUnique({
        where: { profileId_tmdbId: { profileId, tmdbId } },
        select: { id: true, cinema: true, cinemaNote: true },
      });
      if (!entry) {
        return NextResponse.json({ error: "Ce film n'est pas dans ton historique." }, { status: 404 });
      }
    }
    await db.entry.update({ where: { id: entry.id }, data });
    // Même titre dans le profil « notes » : on y garde la même marque et le même souvenir.
    const notes = await findNotesProfile("film", ownerId).catch(() => null);
    if (notes && notes.id !== profileId) {
      const notesEntry = await db.entry.findUnique({
        where: { profileId_tmdbId: { profileId: notes.id, tmdbId } },
        select: { id: true },
      });
      if (notesEntry) {
        await db.entry.update({ where: { id: notesEntry.id }, data });
      }
    }
    return NextResponse.json({
      ok: true,
      cinema: data.cinema ?? entry.cinema,
      note: data.cinemaNote !== undefined ? data.cinemaNote : entry.cinemaNote,
    });
  } catch (err) {
    if (err instanceof AnalyzeError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[entry-cinema]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
