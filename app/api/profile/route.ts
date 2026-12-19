import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import { getViewer } from "@/lib/owner";
import { sanitizeFavourites } from "@/lib/profile";

export const runtime = "nodejs";

const BACKDROP_PREFIX = "https://image.tmdb.org/t/p/";

/** Réglages du profil : pseudo, favoris choisis, image de fond. */
export async function POST(request: Request) {
  try {
    const viewer = await getViewer();
    if (!viewer || viewer.kind !== "account" || !viewer.accountId) {
      return NextResponse.json({ error: "Connecte-toi pour modifier ton profil." }, { status: 401 });
    }
    const accountId = viewer.accountId;
    const body = (await request.json().catch(() => ({}))) as {
      action?: unknown;
      displayName?: unknown;
      kind?: unknown;
      items?: unknown;
      url?: unknown;
    };

    if (body.action === "displayName") {
      const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
      if (displayName.length < 2 || displayName.length > 30) {
        return NextResponse.json({ error: "Choisis un pseudo de 2 à 30 caractères." }, { status: 400 });
      }
      await db.account.update({ where: { id: accountId }, data: { displayName } });
      return NextResponse.json({ ok: true, displayName });
    }

    if (body.action === "favourites") {
      const kind = body.kind === "tv" ? "tv" : body.kind === "film" ? "film" : null;
      if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
      const items = sanitizeFavourites(body.items);
      await db.account.update({
        where: { id: accountId },
        data: kind === "film" ? { filmFavourites: JSON.stringify(items) } : { tvFavourites: JSON.stringify(items) },
      });
      return NextResponse.json({ ok: true, items });
    }

    if (body.action === "backdrop") {
      const kind = body.kind === "tv" ? "tv" : body.kind === "film" ? "film" : null;
      if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
      let url: string | null = null;
      if (body.url !== null && body.url !== undefined && body.url !== "") {
        if (typeof body.url !== "string" || !body.url.startsWith(BACKDROP_PREFIX) || body.url.length > 500) {
          return NextResponse.json({ error: "Image de fond invalide." }, { status: 400 });
        }
        url = body.url;
      }
      await db.account.update({
        where: { id: accountId },
        data: kind === "film" ? { filmBackdrop: url } : { tvBackdrop: url },
      });
      return NextResponse.json({ ok: true, url });
    }

    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  } catch (err) {
    console.error("[profile]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
