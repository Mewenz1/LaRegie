import { NextResponse, after } from "next/server";
import { findNotesProfile } from "@/lib/analyze";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { getPrefs } from "@/lib/prefs";
import { warmProfileScores } from "@/lib/score-cache";

export const maxDuration = 300;

export const runtime = "nodejs";

/**
 * Enregistre une nouvelle séance pour un titre déjà vu : +1 visionnage.
 * Une nouvelle note (étoiles) peut être donnée en même temps.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      kind?: unknown;
      tmdbId?: unknown;
      stars?: unknown;
    };
    const kind = body.kind === "film" || body.kind === "tv" ? body.kind : null;
    const tmdbId = Number(body.tmdbId);
    if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    let rating: number | undefined;
    if (body.stars !== undefined && body.stars !== null) {
      const stars = Number(body.stars);
      if (!Number.isFinite(stars) || stars < 0.5 || stars > 5) {
        return NextResponse.json({ error: "Choisis une note entre 0,5 et 5 étoiles." }, { status: 400 });
      }
      const half = Math.round(stars * 2) / 2;
      rating = Math.round(half * 20) / 10;
    }

    const { ownerId } = await requireOwner();
    const prefs = await getPrefs(ownerId);
    const profileId = kind === "film" ? prefs.filmProfileId : prefs.tvProfileId;
    if (!profileId) {
      return NextResponse.json({ error: "Aucun historique pour ce type." }, { status: 404 });
    }
    const entry = await db.entry.findUnique({
      where: { profileId_tmdbId: { profileId, tmdbId } },
      select: { id: true, rewatchCount: true, rating: true },
    });
    if (!entry) {
      return NextResponse.json({ error: "Ce titre n'est pas dans ton historique." }, { status: 404 });
    }
    const rewatchCount = (entry.rewatchCount ?? 0) + 1;
    const newRating = rating !== undefined ? rating : entry.rating;
    await db.entry.update({
      where: { id: entry.id },
      data: { rewatchCount, ...(rating !== undefined ? { rating } : {}) },
    });
    await db.profile.update({ where: { id: profileId }, data: { prefsDirty: true } }).catch(() => undefined);
    // Même titre dans le profil « notes » : on y garde la même note.
    if (rating !== undefined) {
      const notes = await findNotesProfile(kind, ownerId).catch(() => null);
      if (notes && notes.id !== profileId) {
        const notesEntry = await db.entry.findUnique({
          where: { profileId_tmdbId: { profileId: notes.id, tmdbId } },
          select: { id: true },
        });
        if (notesEntry) {
          await db.entry.update({ where: { id: notesEntry.id }, data: { rating } });
          await db.profile.update({ where: { id: notes.id }, data: { prefsDirty: true } }).catch(() => undefined);
        }
      }
    }
    after(() => warmProfileScores(kind, ownerId).catch(() => undefined));
    return NextResponse.json({ ok: true, rewatchCount, views: rewatchCount + 1, rating: newRating });
  } catch (err) {
    console.error("[rewatch]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
