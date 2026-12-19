import { NextResponse } from "next/server";
import { adoptGuestData, hashPassword, isValidEmail, normalizeEmail } from "@/lib/account";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import {
  clearGuestCookie,
  createSession,
  getViewer,
  setSessionCookie,
} from "@/lib/owner";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      email?: unknown;
      password?: unknown;
      displayName?: unknown;
    };
    if (typeof body.email !== "string" || typeof body.password !== "string") {
      return NextResponse.json({ error: "Renseigne ton e-mail et un mot de passe." }, { status: 400 });
    }
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    if (displayName.length < 2 || displayName.length > 30) {
      return NextResponse.json({ error: "Choisis un pseudo de 2 à 30 caractères." }, { status: 400 });
    }
    const email = normalizeEmail(body.email);
    const password = body.password;
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Adresse e-mail invalide." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ error: "Le mot de passe doit contenir au moins 8 caractères." }, { status: 400 });
    }
    if (password.length > 200) {
      return NextResponse.json({ error: "Mot de passe trop long." }, { status: 400 });
    }

    const existing = await db.account.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "Un compte existe déjà avec cet e-mail. Connecte-toi." },
        { status: 409 },
      );
    }

    const viewer = await getViewer();
    const account = await db.account.create({
      data: { email, passwordHash: hashPassword(password), displayName },
    });
    const ownerId = `u_${account.id}`;
    if (viewer?.kind === "guest") {
      await adoptGuestData(viewer.ownerId, ownerId);
    }
    const token = await createSession(account.id);
    await setSessionCookie(token);
    await clearGuestCookie();
    return NextResponse.json({ ok: true, email });
  } catch (err) {
    console.error("[account:signup]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
