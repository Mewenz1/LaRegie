import { NextResponse, after } from "next/server";
import { userMessage } from "@/lib/errors";
import { getViewer, requireOwner } from "@/lib/owner";
import { warmTitleScore } from "@/lib/score-cache";
import { addToWatchlist, loadWatchlist, removeFromWatchlist } from "@/lib/watchlist";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Watchlist du propriétaire courant. `?type=film` ou `?type=tv` pour filtrer. */
export async function GET(request: Request) {
  try {
    const viewer = await getViewer();
    const raw = new URL(request.url).searchParams.get("type");
    const kind = raw === "tv" || raw === "series" ? "tv" : raw === "film" ? "film" : undefined;
    const items = await loadWatchlist(viewer?.ownerId ?? null, kind);
    return NextResponse.json({ ok: true, items });
  } catch (err) {
    console.error("[watchlist:get]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}

/** Ajoute un titre à la watchlist, ou l'en retire. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: unknown;
      kind?: unknown;
      tmdbId?: unknown;
      title?: unknown;
      year?: unknown;
      poster?: unknown;
    };
    const action = body.action === "remove" ? "remove" : body.action === "add" ? "add" : null;
    const kind = body.kind === "film" || body.kind === "tv" ? body.kind : null;
    const tmdbId = Number(body.tmdbId);
    if (!action) return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
    if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
      return NextResponse.json({ error: "Titre invalide." }, { status: 400 });
    }
    const { ownerId } = await requireOwner();
    if (action === "remove") {
      await removeFromWatchlist(ownerId, kind, tmdbId);
      return NextResponse.json({ ok: true, inWatchlist: false });
    }
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) return NextResponse.json({ error: "Titre manquant." }, { status: 400 });
    const year = body.year == null ? null : Number(body.year);
    const poster = typeof body.poster === "string" ? body.poster : null;
    await addToWatchlist(ownerId, kind, {
      tmdbId,
      title,
      year: Number.isFinite(year) ? Math.trunc(year as number) : null,
      poster,
    });
    after(() => warmTitleScore(kind, ownerId, tmdbId).catch(() => undefined));
    return NextResponse.json({ ok: true, inWatchlist: true });
  } catch (err) {
    console.error("[watchlist:post]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
