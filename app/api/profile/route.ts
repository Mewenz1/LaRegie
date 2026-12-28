import { NextResponse } from "next/server";
import { hashPassword, isValidEmail, normalizeEmail, verifyPassword } from "@/lib/account";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import { getAccountRewards } from "@/lib/account-badges";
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
      title?: unknown;
      badge?: unknown;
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

    if (body.action === "badges") {
      const kind = body.kind === "tv" ? "tv" : body.kind === "film" || body.kind === undefined ? "film" : null;
      if (!kind) return NextResponse.json({ error: "Type de titre inconnu." }, { status: 400 });
      const rewards = await getAccountRewards(accountId, viewer.ownerId);
      const space = rewards[kind];
      function parseChoice(
        raw: unknown,
        options: { id: string; earned: boolean }[],
        noun: string,
      ): { ok: true; value: string | null } | { ok: false; error: string } {
        if (raw === null) return { ok: true, value: null };
        if (typeof raw !== "string") return { ok: false, error: `Choix de ${noun} invalide.` };
        if (raw === "") return { ok: true, value: "" };
        if (!options.some((o) => o.id === raw && o.earned)) {
          return { ok: false, error: `Ce ${noun} n'est pas encore obtenu.` };
        }
        return { ok: true, value: raw };
      }
      // Seuls les champs envoyés sont modifiés, dans l'espace demandé.
      const data: {
        shownTitle?: string | null;
        shownBadge?: string | null;
        shownTvTitle?: string | null;
        shownTvBadge?: string | null;
      } = {};
      const titleField = kind === "tv" ? "shownTvTitle" : "shownTitle";
      const badgeField = kind === "tv" ? "shownTvBadge" : "shownBadge";
      if (body.title !== undefined) {
        const title = parseChoice(body.title, space.titles, "titre");
        if (!title.ok) return NextResponse.json({ error: title.error }, { status: 400 });
        data[titleField] = title.value;
      }
      if (body.badge !== undefined) {
        const badge = parseChoice(body.badge, space.badges, "badge");
        if (!badge.ok) return NextResponse.json({ error: badge.error }, { status: 400 });
        data[badgeField] = badge.value;
      }
      if (Object.keys(data).length === 0) {
        return NextResponse.json({ error: "Aucun choix à enregistrer." }, { status: 400 });
      }
      await db.account.update({ where: { id: accountId }, data });
      return NextResponse.json({ ok: true, ...data });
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
