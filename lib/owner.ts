import { randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { db } from "./db";

/**
 * Propriétaire des données : un compte (cookie de session) ou un invité
 * (cookie « compte éphémère »). Chaque propriétaire a sa propre ligne Prefs,
 * avec l'identifiant `u_<compte>` ou `g_<jeton>`.
 */

export const GUEST_COOKIE = "regie_invite";
export const SESSION_COOKIE = "regie_session";
export const GUEST_MAX_AGE = 60 * 60 * 24 * 30; // 30 jours
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 jours

const TOKEN_RE = /^[a-f0-9]{32,80}$/;

export type Viewer = {
  ownerId: string;
  kind: "guest" | "account";
  accountId?: string;
  email?: string;
  displayName?: string | null;
};

function isToken(value: string | undefined): value is string {
  return Boolean(value && TOKEN_RE.test(value));
}

/** Lit le cookie de session, puis le cookie invité. Ne modifie rien. Mémoïsé pour la durée d'une requête. */
async function readViewer(): Promise<Viewer | null> {
  const jar = await cookies();
  const sessionToken = jar.get(SESSION_COOKIE)?.value;
  if (isToken(sessionToken)) {
    const row = await db.session
      .findUnique({ where: { token: sessionToken }, include: { account: true } })
      .catch(() => null);
    if (row && row.expiresAt.getTime() > Date.now()) {
      return {
        ownerId: `u_${row.accountId}`,
        kind: "account",
        accountId: row.accountId,
        email: row.account.email,
        displayName: row.account.displayName,
      };
    }
  }
  const guestToken = jar.get(GUEST_COOKIE)?.value;
  if (isToken(guestToken)) return { ownerId: `g_${guestToken}`, kind: "guest" };
  return null;
}

export const getViewer = cache(readViewer);

export async function getOwnerId(): Promise<string | null> {
  return (await getViewer())?.ownerId ?? null;
}

/**
 * Renvoie le propriétaire courant, ou crée un compte éphémère (cookie invité).
 * À n'appeler que depuis une route API ou une action serveur (écriture de cookie).
 */
export async function requireOwner(): Promise<Viewer> {
  const viewer = await getViewer();
  if (viewer) return viewer;
  const token = randomBytes(24).toString("hex");
  const jar = await cookies();
  jar.set(GUEST_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: GUEST_MAX_AGE,
  });
  return { ownerId: `g_${token}`, kind: "guest" };
}

export async function createSession(accountId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.session.create({
    data: { token, accountId, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
  });
  return token;
}

export async function setSessionCookie(token: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

export async function clearGuestCookie() {
  const jar = await cookies();
  jar.set(GUEST_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}
