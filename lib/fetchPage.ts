/**
 * Client HTTP poli pour les pages et API non officielles (Letterboxd, Serializd).
 * - une requête à la fois (~1,1 s d'écart minimum, toutes sources confondues) ;
 * - User-Agent identifiable ;
 * - 429 / 403 : on attend puis on réessaie, puis on remonte une erreur lisible.
 */

export type FetchErrorKind = "private" | "notfound" | "blocked" | "network" | "changed";

export class FetchError extends Error {
  kind: FetchErrorKind;
  status?: number;

  constructor(kind: FetchErrorKind, message: string, status?: number) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

const UA = `CineList/0.1 (site personnel de recommandations${process.env.CONTACT_EMAIL ? `; ${process.env.CONTACT_EMAIL}` : ""})`;

/**
 * Relais facultatif pour Letterboxd et Serializd.
 * `SCRAPE_PROXY_URL` pointe vers scripts/relay.mjs lancé sur ta machine.
 * Variable absente ou vide : accès direct, rien ne change.
 * Ces deux sources sont les seuls appelants de politeFetchText.
 */
export function viaRelay(url: string): string {
  const base = (process.env.SCRAPE_PROXY_URL ?? "").trim().replace(/\/+$/, "");
  return base ? `${base}?url=${encodeURIComponent(url)}` : url;
}

let chain: Promise<unknown> = Promise.resolve();
let lastCall = 0;

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export type FetchOptions = {
  /** En-têtes supplémentaires (API JSON, par exemple). */
  headers?: Record<string, string>;
  /** Écart minimum entre deux requêtes, en ms (1100 par défaut). */
  minGapMs?: number;
};

/** Sérialise tous les appels : une requête à la fois, ~1 req/s par défaut. */
export function politeQueue<T>(task: () => Promise<T>, minGapMs = 1100): Promise<T> {
  const run = async () => {
    const gap = Date.now() - lastCall;
    if (gap < minGapMs) await wait(minGapMs - gap);
    lastCall = Date.now();
    return task();
  };
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
}

export async function politeFetchText(url: string, options: FetchOptions = {}): Promise<string> {
  const minGapMs = options.minGapMs ?? 1100;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await politeQueue(() =>
      fetch(viaRelay(url), {
        signal: AbortSignal.timeout(15000),
        headers: {
          "User-Agent": UA,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7",
          "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.7",
          "Sec-Fetch-Mode": "navigate",
          "Sec-Fetch-Site": "none",
          "Sec-Fetch-Dest": "document",
          "Upgrade-Insecure-Requests": "1",
          ...options.headers,
        },
        cache: "no-store",
      }).catch(() => {
        throw new FetchError("network", `Réseau indisponible (${url})`, undefined);
      }),
      minGapMs,
    );

    if (res.ok) return res.text();

    if (res.status === 429 || res.status === 503) {
      await wait(2500 * (attempt + 1));
      continue;
    }
    if (res.status === 403) {
      throw new FetchError("blocked", "La source a refusé la requête (403).", 403);
    }
    if (res.status === 404) {
      throw new FetchError("notfound", "Profil introuvable.", 404);
    }
    throw new FetchError("network", `La source a répondu ${res.status}.`, res.status);
  }
  throw new FetchError("blocked", "Trop de requêtes (429). Réessaie dans quelques minutes.", 429);
}

export async function politeFetchJson<T>(url: string, options: FetchOptions = {}): Promise<T> {
  const text = await politeFetchText(url, options);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new FetchError("changed", "La source ne renvoie plus du JSON valide.");
  }
}
