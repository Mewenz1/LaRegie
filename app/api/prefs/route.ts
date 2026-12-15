import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/owner";
import { getPrefs, savePrefs, type PlatformMode } from "@/lib/prefs";
import { userMessage } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      platforms?: unknown;
      mode?: unknown;
      includeWatchlist?: unknown;
    };
    const patch: { platforms?: string[]; mode?: PlatformMode; includeWatchlist?: boolean } = {};

    if (body.platforms !== undefined) {
      if (!Array.isArray(body.platforms)) {
        return NextResponse.json({ error: "Liste de plateformes invalide." }, { status: 400 });
      }
      patch.platforms = body.platforms
        .filter((p): p is string => typeof p === "string")
        .map((p) => p.slice(0, 40))
        .slice(0, 40);
    }
    if (body.mode !== undefined) {
      if (body.mode !== "all" && body.mode !== "only" && body.mode !== "hide") {
        return NextResponse.json({ error: "Mode de plateformes invalide." }, { status: 400 });
      }
      patch.mode = body.mode;
    }
    if (body.includeWatchlist !== undefined) patch.includeWatchlist = Boolean(body.includeWatchlist);

    const { ownerId } = await requireOwner();
    await savePrefs(patch, ownerId);
    return NextResponse.json({ ok: true, prefs: await getPrefs(ownerId) });
  } catch (err) {
    console.error("[prefs]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
