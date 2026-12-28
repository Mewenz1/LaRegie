import { NextResponse } from "next/server";
import { userMessage } from "@/lib/errors";
import { requireOwner } from "@/lib/owner";
import { savePrefs } from "@/lib/prefs";

export const runtime = "nodejs";

/** Enregistre l'objectif annuel de séances au cinéma (nombre entier, ou null pour le retirer). */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { goal?: unknown };
    let goal: number | null;
    if (body.goal === null || body.goal === "" || body.goal === undefined) {
      goal = null;
    } else {
      const n = Number(body.goal);
      if (!Number.isInteger(n) || n < 1 || n > 500) {
        return NextResponse.json(
          { error: "Choisis un objectif entre 1 et 500 séances." },
          { status: 400 },
        );
      }
      goal = n;
    }
    const { ownerId } = await requireOwner();
    await savePrefs({ cinemaGoal: goal }, ownerId);
    return NextResponse.json({ ok: true, cinemaGoal: goal });
  } catch (err) {
    console.error("[cinema-goal]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
