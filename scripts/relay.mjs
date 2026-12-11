/**
 * Relais local pour Letterboxd et Serializd.
 *
 * Le site en ligne peut envoyer UNIQUEMENT ces deux sources par ici, avec
 * `SCRAPE_PROXY_URL=https://<tunnel>/<jeton>`. Le relais tourne sur ta machine,
 * donc les requêtes sortent avec ton adresse résidentielle.
 *
 * - n'accepte que letterboxd.com et serializd.onrender.com ;
 * - exige le jeton du fichier `.env.relay` ;
 * - renvoie le code et le corps de la source, sans transformation.
 *
 * Lancement : bun run relay
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const PORT = Number(process.env.RELAY_PORT ?? 8787);
const TOKEN_FILE = ".env.relay";
const HOSTS = new Set(["letterboxd.com", "www.letterboxd.com", "serializd.onrender.com"]);
const SKIP_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "accept-encoding",
  "transfer-encoding",
  "keep-alive",
  "upgrade",
  "cookie",
]);

function loadToken() {
  const fromEnv = process.env.RELAY_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  if (existsSync(TOKEN_FILE)) {
    const line = readFileSync(TOKEN_FILE, "utf8")
      .split("\n")
      .find((row) => row.startsWith("RELAY_TOKEN="));
    const value = line?.slice("RELAY_TOKEN=".length).trim();
    if (value) return value;
  }
  const token = randomBytes(12).toString("hex");
  writeFileSync(TOKEN_FILE, `RELAY_TOKEN=${token}\n`);
  console.log(`Jeton créé dans ${TOKEN_FILE}.`);
  return token;
}

const TOKEN = loadToken();

function sameSecret(given, expected) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

Bun.serve({
  hostname: "127.0.0.1",
  port: PORT,
  async fetch(request) {
    const url = new URL(request.url);
    if (!sameSecret(url.pathname.replace(/^\/+/, ""), TOKEN)) {
      return new Response("Jeton invalide.", { status: 403 });
    }

    const raw = url.searchParams.get("url");
    if (!raw) return new Response("Paramètre url absent.", { status: 400 });

    let target;
    try {
      target = new URL(raw);
    } catch {
      return new Response("URL invalide.", { status: 400 });
    }
    if (target.protocol !== "https:" || !HOSTS.has(target.hostname)) {
      return new Response(`Hôte non autorisé : ${target.hostname}`, { status: 400 });
    }

    const headers = new Headers();
    for (const [key, value] of request.headers) {
      const name = key.toLowerCase();
      if (SKIP_HEADERS.has(name) || name.startsWith("x-relay")) continue;
      headers.set(key, value);
    }
    if (!headers.has("user-agent")) headers.set("user-agent", "CineList/0.1 (relais local)");

    const started = Date.now();
    try {
      const res = await fetch(target, { headers, redirect: "follow" });
      const body = await res.arrayBuffer();
      console.log(`${res.status} ${target.href} (${Date.now() - started} ms, ${body.byteLength} o)`);
      return new Response(body, {
        status: res.status,
        headers: { "content-type": res.headers.get("content-type") ?? "text/html; charset=utf-8" },
      });
    } catch (err) {
      console.error(`erreur ${target.href}`, err);
      return new Response("Relais : source injoignable.", { status: 502 });
    }
  },
});

console.log(`Relais prêt sur http://127.0.0.1:${PORT}`);
console.log(`SCRAPE_PROXY_URL=http://127.0.0.1:${PORT}/${TOKEN}`);
