import { NextResponse } from "next/server";
import { normalizeEmail, verifyPassword } from "@/lib/account";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import { createSession, setSessionCookie } from "@/lib/owner";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { email?: unknown; password?: unknown };
    if (typeof body.email !== "string" || typeof body.password !== "string") {
      return NextResponse.json({ error: "Renseigne ton e-mail et ton mot de passe." }, { status: 400 });
    }
    const email = normalizeEmail(body.email);
    const account = await db.account.findUnique({ where: { email } });
    if (!account || !verifyPassword(body.password, account.passwordHash)) {
      return NextResponse.json({ error: "E-mail ou mot de passe incorrect." }, { status: 401 });
    }
    const token = await createSession(account.id);
    await setSessionCookie(token);
    return NextResponse.json({ ok: true, email: account.email });
  } catch (err) {
    console.error("[account:login]", err);
    return NextResponse.json({ error: userMessage(err) }, { status: 500 });
  }
}
