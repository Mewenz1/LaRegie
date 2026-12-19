import { NextResponse } from "next/server";
import { hashPassword, isValidEmail, normalizeEmail, verifyPassword } from "@/lib/account";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import { getViewer } from "@/lib/owner";
import { sanitizeFavourites, sanitizeList } from "@/lib/profile";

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
      email?: unknown;
      currentPassword?: unknown;
      newPassword?: unknown;
      kind?: unknown;
      items?: unknown;
      url?: unknown;
      height?: unknown;
    };

    if (body.action === "displayName") {
      const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
      if (displayName.length < 2 || displayName.length > 30) {
        return NextResponse.json({ error: "Choisis un pseudo de 2 à 30 caractères." }, { status: 400 });
      }
      await db.account.update({ where: { id: accountId }, data: { displayName } });
      return NextResponse.json({ ok: true, displayName });
    }

    if (body.action === "account") {
      const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
      if (displayName.length < 2 || displayName.length > 30) {
        return NextResponse.json({ error: "Choisis un pseudo de 2 à 30 caractères." }, { status: 400 });
      }
      const account = await db.account.findUnique({ where: { id: accountId } });
      if (!account) {
        return NextResponse.json({ error: "Compte introuvable." }, { status: 401 });
      }
      const email = typeof body.email === "string" && body.email.trim() ? normalizeEmail(body.email) : account.email;
      if (!isValidEmail(email)) {
        return NextResponse.json({ error: "Adresse e-mail invalide." }, { status: 400 });
      }
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
      const emailChanged = email !== account.email;
      const passwordChanged = newPassword.length > 0;
      if (passwordChanged && (newPassword.length < 8 || newPassword.length > 200)) {
        return NextResponse.json(
          { error: "Le mot de passe doit contenir au moins 8 caractères." },
          { status: 400 },
        );
      }
      if (emailChanged || passwordChanged) {
        const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
        if (!current || !verifyPassword(current, account.passwordHash)) {
          return NextResponse.json(
            { error: "Mot de passe actuel incorrect. Indique-le pour changer d'e-mail ou de mot de passe." },
            { status: 403 },
          );
        }
      }
      if (emailChanged) {
        const other = await db.account.findUnique({ where: { email }, select: { id: true } });
        if (other && other.id !== accountId) {
          return NextResponse.json(
            { error: "Un compte existe déjà avec cet e-mail. Connecte-toi avec cette adresse." },
            { status: 409 },
          );
        }
      }
      await db.account.update({
        where: { id: accountId },
        data: {
          displayName,
          ...(emailChanged ? { email } : {}),
          ...(passwordChanged ? { passwordHash: hashPassword(newPassword) } : {}),
        },
      });
      return NextResponse.json({ ok: true, displayName, email });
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

    if (body.action === "list") {
      const kind = body.kind === "tv" ? "tv" : body.kind === "film" ? "film" : null;
      if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
      const items = sanitizeList(body.items);
      await db.account.update({
        where: { id: accountId },
        data: kind === "film" ? { filmList: JSON.stringify(items) } : { tvList: JSON.stringify(items) },
      });
      return NextResponse.json({ ok: true, items });
    }

    if (body.action === "backdropHeight") {
      const height = Math.round(Number(body.height));
      if (!Number.isFinite(height) || height < 240 || height > 900) {
        return NextResponse.json({ error: "Hauteur d'image invalide." }, { status: 400 });
      }
      await db.account.update({ where: { id: accountId }, data: { backdropHeight: height } });
      return NextResponse.json({ ok: true, height });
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
