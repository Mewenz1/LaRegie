import { NextResponse } from "next/server";
import { isIsoDate } from "@/lib/agenda";
import { findNotesProfile } from "@/lib/analyze";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { getPrefs } from "@/lib/prefs";

export const runtime = "nodejs";

/** Jour de visionnage actuel d'un titre dans le profil actif (null s'il n'y est pas). */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const rawKind = url.searchParams.get("kind");
    const kind = rawKind === "film" || rawKind === "tv" ? rawKind : null;
    const tmdbId = Number(url.searchParams.get("tmdbId"));
    if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    const { ownerId } = await requireOwner();
    const prefs = await getPrefs(ownerId);
    const profileId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
    if (!profileId) return NextResponse.json({ ok: true, date: null });
    const entry = await db.entry.findUnique({
      where: { profileId_tmdbId: { profileId, tmdbId } },
      select: { watchedAt: true },
    });
    const date = entry?.watchedAt ? entry.watchedAt.slice(0, 10) : null;
    return NextResponse.json({ ok: true, date });
  } catch (err) {
    console.error("[entry-date:get]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}

/** Change le jour de visionnage d'un titre déjà vu (profil actif de l'espace films ou séries). */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      kind?: unknown;
      tmdbId?: unknown;
      date?: unknown;
    };
    const kind = body.kind === "film" || body.kind === "tv" ? body.kind : null;
    const tmdbId = Number(body.tmdbId);
    if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    let date: string | null;
    if (body.date === null || body.date === "") {
      date = null;
    } else {
      const value = String(body.date).trim();
      if (!isIsoDate(value)) {
        return NextResponse.json({ error: "Choisis une date valide." }, { status: 400 });
      }
      date = value;
    }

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
    await db.entry.update({ where: { id: entry.id }, data: { watchedAt: date } });

    // Même titre dans le profil « notes » : on y garde la même date.
    const notes = await findNotesProfile(kind, ownerId).catch(() => null);
    if (notes && notes.id !== profileId) {
      const notesEntry = await db.entry.findUnique({
        where: { profileId_tmdbId: { profileId: notes.id, tmdbId } },
        select: { id: true },
      });
      if (notesEntry) {
        await db.entry.update({ where: { id: notesEntry.id }, data: { watchedAt: date } });
      }
    }
    return NextResponse.json({ ok: true, date });
  } catch (err) {
    console.error("[entry-date]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
