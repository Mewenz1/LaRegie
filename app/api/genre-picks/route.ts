import { NextResponse } from "next/server";
import { userMessage } from "@/lib/errors";
import { loadExcluded, withoutExcluded } from "@/lib/excluded";
import { GENRE_PAGE_SIZE, loadGenrePicks, loadNotesContext, type GenreNote } from "@/lib/genre-picks";
import { getViewer } from "@/lib/owner";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Paquet suivant de propositions par genre (20 titres), chargé au défilement. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      kind?: unknown;
      notes?: unknown;
      offset?: unknown;
      limit?: unknown;
    };
    const kind = body.kind === "tv" || body.kind === "series" ? "tv" : "film";
    const rawNotes = Array.isArray(body.notes) ? body.notes : [];
    const notes: GenreNote[] = [];
    for (const raw of rawNotes) {
      if (!raw || typeof raw !== "object") continue;
      const slug = String((raw as { slug?: unknown }).slug ?? "").trim().toLowerCase();
      const note = Number((raw as { note?: unknown }).note);
      if (slug && Number.isFinite(note)) notes.push({ slug, note });
    }
    const offset = Math.max(0, Math.trunc(Number(body.offset) || 0));
    const rawLimit = Math.trunc(Number(body.limit) || GENRE_PAGE_SIZE);
    const limit = Math.min(GENRE_PAGE_SIZE, Math.max(1, rawLimit));

    const viewer = await getViewer();
    const [ctx, excludedRows] = await Promise.all([
      viewer ? loadNotesContext(kind, viewer.ownerId) : Promise.resolve(null),
      viewer ? loadExcluded(viewer.ownerId).catch(() => []) : Promise.resolve([]),
    ]);
    const excludedIds = new Set(excludedRows.filter((r) => r.kind === kind).map((r) => r.tmdbId));
    const result = await loadGenrePicks(
      kind,
      notes,
      {
        ratedIds: ctx?.ratedIds,
        excludedIds,
        affinities: ctx?.affinities,
        exclusions: ctx?.exclusions,
        cacheKey: ctx?.cacheKey,
      },
      { offset, limit },
    );
    return NextResponse.json({
      ok: true,
      items: withoutExcluded(result.items, excludedIds),
      total: result.total,
    });
  } catch (err) {
    console.error("[genre-picks]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
