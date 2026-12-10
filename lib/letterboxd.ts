import { FetchError, politeFetchText } from "./fetchPage";
import type { RawTitle, ScrapedProfile } from "./types";

/**
 * Collecteur Letterboxd — pages publiques uniquement, non officielles.
 * Tous les sélecteurs sont centralisés ici : si Letterboxd change son HTML,
 * il suffit de réparer SELECTORS (voir le test fixtures/letterboxd-films.html).
 */
export const SELECTORS = {
  /** Bloc d'une affiche dans /films/ et /watchlist/ */
  gridItem: /<li[^>]*class="[^"]*griditem[^"]*"[^>]*>([\s\S]*?)<\/li>/g,
  /** "Titre (2026)" ou attribut data-film-name (ancien HTML) */
  filmName: /data-(?:item-full-display-name|item-name|film-name)="([^"]+)"/,
  filmYear: /data-(?:film|item)-year="(\d{4})"/,
  filmSlug: /data-(?:film|item)-slug="([^"]+)"/,
  posterUrl: /data-poster-url="([^"]+)"/,
  rating: /rated-(\d{1,2})\b/,
  nextPage: /<a[^>]*(?:class="[^"]*next[^"]*"|rel="next")/,
  profileName: /<h1[^>]*class="[^"]*person-display-name[^"]*"[^>]*>([\s\S]*?)<\/h1>/,
  profileLabel: /<span[^>]*class="[^"]*\blabel\b[^"]*"[^>]*>([^<]+)<\/span>/,
  profileMeta: /<meta[^>]*name="description"[^>]*content="([^"]*)"/,
  avatar: /<div[^>]*class="[^"]*profile-avatar[^"]*"[\s\S]{0,500}?<img[^>]*src="([^"]+)"/,
  filmsCount: /<a[^>]*href="\/[^/]+\/films\/"[^>]*>[\s\S]{0,400}?<span[^>]*class="[^"]*value[^"]*"[^>]*>([\d.,\s]+)<\/span>/,
  ogTitle: /<meta[^>]*property="og:title"[^>]*content="([^"]+)"/,
  privateMarkers: /(this profile is private|private profile|ce profil est privé)/i,
  /** Ancien HTML, conservé pour les fixtures et les imports de pages sauvegardées. */
  legacyProfileName: /<h1[^>]*class="[^"]*title-3[^"]*"[^>]*>([^<]+)<\/h1>/,
} as const;

const BASE = "https://letterboxd.com";
/** Un compte de 7000 films tient en ~100 pages de 72 affiches. */
const MAX_PAGES = 100;
const MAX_WATCHLIST_PAGES = 20;

/**
 * Décode les entités HTML, y compris numériques et doublement encodées
 * (`&amp;#039;`). Les titres avec apostrophe arrivaient tels quels et ne
 * correspondaient plus à ceux de TMDB.
 */
function decodeEntities(s: string): string {
  let out = s;
  for (let pass = 0; pass < 3; pass++) {
    const next = out
      .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => safeCharCode(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec: string) => safeCharCode(Number(dec)))
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&");
    if (next === out) break;
    out = next;
  }
  return out;
}

function safeCharCode(code: number): string {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return "";
  return String.fromCodePoint(code);
}

/** Parse la grille d'une page /films/. Exporté pour les tests. */
export function parseFilmsPage(html: string): {
  titles: RawTitle[];
  hasNext: boolean;
  nextUrl: string | null;
  looksValid: boolean;
} {
  const titles = new Map<string, RawTitle>();
  let blocks = 0;

  for (const match of html.matchAll(SELECTORS.gridItem)) {
    blocks++;
    const chunk = match[1];
    const name = chunk.match(SELECTORS.filmName);
    if (!name) continue;
    let title = decodeEntities(name[1]).trim();
    const slug = chunk.match(SELECTORS.filmSlug)?.[1] ?? null;
    let year = Number(chunk.match(SELECTORS.filmYear)?.[1] ?? 0) || null;
    // Le HTML actuel met l'année dans le nom : "Parasite (2019)".
    const yearInTitle = title.match(/\s*\((\d{4})\)\s*$/);
    if (yearInTitle) {
      year = year ?? Number(yearInTitle[1]);
      title = title.replace(/\s*\(\d{4}\)\s*$/, "").trim();
    }
    const poster = chunk.match(SELECTORS.posterUrl)?.[1] ?? null;
    // Letterboxd écrit « rated-8 » pour 4 étoiles : c'est déjà une note sur 10.
    const rated = chunk.match(SELECTORS.rating)?.[1];
    const key = slug ?? title;
    const prev = titles.get(key);
    titles.set(key, {
      title,
      year: year ?? prev?.year ?? null,
      rating: rated ? Number(rated) : (prev?.rating ?? null),
      sourceId: slug,
      poster,
    });
  }

  // Letterboxd met le lien de page suivante dans <a class="next" href="…">.
  const nextHref =
    html.match(/<a[^>]*(?:class="[^"]*\bnext\b[^"]*"|rel="next")[^>]*href="([^"]+)"/)?.[1] ??
    html.match(/<a[^>]*href="([^"]+)"[^>]*(?:class="[^"]*\bnext\b[^"]*"|rel="next")/)?.[1] ??
    null;

  return {
    titles: [...titles.values()],
    hasNext: Boolean(nextHref),
    nextUrl: nextHref,
    // Une page de films valide contient au moins un bloc d'affiche,
    // ou un message « aucun film » explicite.
    looksValid: blocks > 0 || /no films|aucun film|nothing to see/i.test(html),
  };
}

export function parseProfilePage(html: string) {
  const nameBlock = html.match(SELECTORS.profileName)?.[1] ?? "";
  const label = nameBlock.match(SELECTORS.profileLabel)?.[1];
  const legacy = html.match(SELECTORS.legacyProfileName)?.[1];
  const og = html.match(SELECTORS.ogTitle)?.[1] ?? "";
  const displayName =
    decodeEntities(label ?? legacy ?? "").trim() ||
    decodeEntities(og.replace(/[’'`]s profile.*$/i, "").replace(/\s*•\s*Letterboxd.*$/i, "")).trim() ||
    null;

  // Le HTML actuel ne publie pas la bio dans une div : elle est dans la meta description.
  const meta = decodeEntities(html.match(SELECTORS.profileMeta)?.[1] ?? "");
  const bioFromMeta = meta.includes("Bio:") ? meta.slice(meta.indexOf("Bio:") + 4).trim() : "";
  const bio = /^https?:/.test(bioFromMeta) ? "" : bioFromMeta;

  return {
    displayName,
    avatarUrl: html.match(SELECTORS.avatar)?.[1] ?? null,
    bio: bio ? bio.slice(0, 280).trim() : null,
    filmsCount: html.match(SELECTORS.filmsCount)?.[1]?.replace(/[,.\s]/g, "") ?? null,
  };
}

function absoluteUrl(href: string): string {
  if (/^https?:/i.test(href)) return href;
  return `${BASE}${href.startsWith("/") ? "" : "/"}${href}`;
}

function checkPage(html: string, username: string) {
  if (SELECTORS.privateMarkers.test(html)) {
    throw new FetchError("private", "Ce profil Letterboxd est privé.");
  }
  if (!html.toLowerCase().includes(username.toLowerCase()) && /page not found|404/i.test(html)) {
    throw new FetchError("notfound", "Ce profil Letterboxd n'existe pas.");
  }
}

/**
 * Charge le profil public : profil, films notés, watchlist.
 * Respecte ~1 req/s, pagination jusqu'à la fin (max 50 pages), cache géré par l'appelant.
 */
export async function fetchLetterboxdProfile(
  username: string,
  opts: { includeWatchlist?: boolean } = {},
): Promise<ScrapedProfile & { watchlist: RawTitle[] }> {
  const user = username.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_\-]{1,40}$/.test(user)) {
    throw new FetchError("notfound", "Nom d'utilisateur Letterboxd invalide.");
  }

  const profileHtml = await politeFetchText(`${BASE}/${user}/`).catch((err: unknown) => {
    if (err instanceof FetchError && err.kind === "notfound") {
      throw new FetchError("notfound", "Ce profil Letterboxd n'existe pas.");
    }
    throw err;
  });
  checkPage(profileHtml, user);
  const info = parseProfilePage(profileHtml);

  const collected = new Map<string, RawTitle>();
  let complete = false;
  const visited = new Set<string>();
  // /films/ contient TOUT l'historique : films notés, sans note, aimés et revus.
  let url = `${BASE}/${user}/films/`;

  for (let page = 0; page < MAX_PAGES; page++) {
    let html: string;
    try {
      html = await politeFetchText(url);
    } catch (err) {
      // Page 1 : l'analyse échoue clairement. Pages suivantes : historique partiel.
      if (page === 0) throw err;
      break;
    }
    checkPage(html, user);
    const parsed = parseFilmsPage(html);
    if (page === 0 && !parsed.looksValid) {
      throw new FetchError("changed", "Letterboxd a changé sa page, réessaie plus tard.");
    }
    for (const t of parsed.titles) {
      const key = t.sourceId ?? t.title;
      const existing = collected.get(key);
      if (!existing || (t.rating ?? 0) > (existing.rating ?? 0)) collected.set(key, t);
    }
    if (!parsed.nextUrl) {
      complete = true;
      break;
    }
    const next = absoluteUrl(parsed.nextUrl);
    if (visited.has(next)) {
      complete = true;
      break;
    }
    visited.add(next);
    url = next;
  }

  // Le profil annonce un nombre de films : si on en lit moins, l'historique est partiel.
  const declared = info.filmsCount ? Number(info.filmsCount) : null;
  if (declared != null && Number.isFinite(declared) && collected.size < declared) {
    complete = false;
  }
  if (collected.size === 0 && complete === false) {
    throw new FetchError("changed", "Letterboxd n'a renvoyé aucun film. Réessaie plus tard.");
  }

  const watchlist: RawTitle[] = [];
  if (opts.includeWatchlist) {
    for (let page = 1; page <= MAX_WATCHLIST_PAGES; page++) {
      const url = page === 1 ? `${BASE}/${user}/watchlist/` : `${BASE}/${user}/watchlist/page/${page}/`;
      const html = await politeFetchText(url);
      const parsed = parseFilmsPage(html);
      for (const t of parsed.titles) watchlist.push(t);
      if (!parsed.hasNext) break;
    }
  }

  return {
    displayName: info.displayName,
    avatarUrl: info.avatarUrl,
    bio: info.bio,
    filmsCount: info.filmsCount ? Number(info.filmsCount) : null,
    titles: [...collected.values()],
    historyComplete: complete,
    watchlist,
  };
}
