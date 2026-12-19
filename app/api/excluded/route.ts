import { NextResponse } from "next/server";
import { userMessage } from "@/lib/errors";
import { addExcluded, loadExcluded, removeExcluded } from "@/lib/excluded";
import { getViewer, requireOwner } from "@/lib/owner";

export const runtime = "nodejs";

/** Liste des titres exclus du propriétaire courant. */
export async function GET() {
  try {
    const viewer = await getViewer();
    const items = await loadExcluded(viewer?.ownerId ?? null);
    return NextResponse.json({ ok: true, items });
  } catch (err) {
    console.error("[excluded:get]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}

/** Exclut un titre des propositions, ou l'enlève de la liste des exclus. */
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
      await removeExcluded(ownerId, kind, tmdbId);
      return NextResponse.json({ ok: true });
    }
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) return NextResponse.json({ error: "Titre manquant." }, { status: 400 });
    const year = body.year == null ? null : Number(body.year);
    const poster = typeof body.poster === "string" ? body.poster : null;
    await addExcluded(ownerId, kind, {
      tmdbId,
      title,
      year: Number.isFinite(year) ? Math.trunc(year as number) : null,
      poster,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[excluded:post]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
