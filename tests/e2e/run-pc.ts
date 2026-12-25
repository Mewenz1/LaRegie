/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Cas de test navigateur PC (Chrome headless, 1440 × 900) de La Régie.
 *
 * Le script prépare une base SQLite jetable (prisma/e2e-pc.db), lance `next dev` sur
 * le port 3010, pilote Chrome par le protocole DevTools, exécute tous les cas
 * (affichage, navigation, filtres, notes, exclusion, compte, profil, espaces),
 * imprime un résumé et supprime la base et le serveur à la fin.
 *
 * Usage : bun tests/e2e/run-pc.ts
 * Le test fait un build de production isolé (.next-e2e via REGIE_DIST_DIR) puis lance
 * `next start` : pages rapides et stables, sans entrer en conflit avec un autre
 * `next dev` ou `next build` du projet.
 */
import { mkdirSync, openSync, closeSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hashPassword } from "../../lib/account";
import { buildDemo } from "../../lib/demo";
import { normalizeTitle } from "../../lib/exclusion";

const ROOT = join(import.meta.dir, "../..");
const DB_FILE = join(ROOT, "prisma", "e2e-pc.db");
const DBURL = `file:${DB_FILE.replace(/\\/g, "/")}`;
const PORT = 3010;
const DIST_DIR = ".next-e2e";
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SESSION_TOKEN = "c".repeat(64);
const EMAIL = "e2e@example.fr";
const PASSWORD = "motdepasse1";

/* --------------------------------- Outils --------------------------------- */

function run(cmd: string[], env: Record<string, string> = {}): string {
  const r = Bun.spawnSync({ cmd, cwd: ROOT, env: { ...process.env, ...env }, stdout: "pipe", stderr: "pipe" });
  if (r.exitCode !== 0) {
    throw new Error(`Commande échouée : ${cmd.join(" ")}\n${r.stderr.toString()}\n${r.stdout.toString()}`);
  }
  return r.stdout.toString();
}

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

type CdpMessage = {
  id?: number;
  method?: string;
  params?: Record<string, any>;
  result?: Record<string, any>;
  error?: { message?: string };
};

class Cdp {
  private ws: WebSocket;
  private seq = 0;
  private pending = new Map<number, (msg: CdpMessage) => void>();
  dialogAccept = false;
  lastDialog: string | null = null;
  netLog: string[] = [];
  private rscUrls = new Map<string, string>();
  private rscStart = new Map<string, number>();

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.onmessage = (event) => {
      const msg = JSON.parse(String((event as MessageEvent).data)) as CdpMessage;
      if (msg.id && this.pending.has(msg.id)) {
        this.pending.get(msg.id)!(msg);
        this.pending.delete(msg.id);
      } else if (msg.method === "Page.javascriptDialogOpening") {
        this.lastDialog = String(msg.params?.message ?? "");
        void this.send("Page.handleJavaScriptDialog", { accept: this.dialogAccept });
      } else if (msg.method === "Network.requestWillBeSent") {
        const url = String(msg.params?.request?.url ?? "");
        if (url.includes("_rsc=")) this.rscStart.set(String(msg.params?.requestId ?? ""), Date.now());
      } else if (msg.method === "Network.responseReceived") {
        const url = String(msg.params?.response?.url ?? "");
        if (url.includes("_rsc=")) this.rscUrls.set(String(msg.params?.requestId ?? ""), url);
        if (url.includes("/api/") || url.includes("_rsc=")) {
          this.netLog.push(`${msg.params?.response?.status} ${url.replace(BASE, "")}`);
          if (this.netLog.length > 80) this.netLog.shift();
        }
      } else if (msg.method === "Network.loadingFinished" && this.rscUrls.has(String(msg.params?.requestId ?? ""))) {
        const id = String(msg.params?.requestId ?? "");
        const ms = Date.now() - (this.rscStart.get(id) ?? Date.now());
        this.netLog.push(`DONE ${this.rscUrls.get(id)!.replace(BASE, "")} ${msg.params?.encodedDataLength ?? 0}o ${ms}ms`);
        this.rscUrls.delete(id);
      } else if (msg.method === "Network.loadingFailed" && this.rscUrls.has(String(msg.params?.requestId ?? ""))) {
        const id = String(msg.params?.requestId ?? "");
        this.netLog.push(`FAIL ${this.rscUrls.get(id)!.replace(BASE, "")} ${msg.params?.errorText ?? ""}`);
        this.rscUrls.delete(id);
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        const text = (msg.params.args ?? []).map((a: { value?: unknown; description?: string }) => String(a.value ?? a.description ?? "")).join(" ").slice(0, 300);
        this.netLog.push(`CONSOLE ${text}`);
      } else if (msg.method === "Runtime.exceptionThrown") {
        const d = msg.params?.exceptionDetails;
        this.netLog.push(`EXC ${String(d?.exception?.description ?? d?.text ?? "").slice(0, 300)}`);
      }
    };
  }

  static async connect(port: number): Promise<Cdp> {
    let target: { webSocketDebuggerUrl?: string } | null = null;
    for (let i = 0; i < 80 && !target?.webSocketDebuggerUrl; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
        if (res.ok) target = (await res.json()) as { webSocketDebuggerUrl?: string };
      } catch {
        // Chrome démarre encore.
      }
      if (!target?.webSocketDebuggerUrl) await Bun.sleep(250);
    }
    if (!target?.webSocketDebuggerUrl) throw new Error("Chrome DevTools ne répond pas.");
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error("Connexion WebSocket impossible."));
    });
    return new Cdp(ws);
  }

  async send(method: string, params: Record<string, unknown> = {}): Promise<any> {
    const id = ++this.seq;
    const result = new Promise<CdpMessage>((resolve) => this.pending.set(id, resolve));
    this.ws.send(JSON.stringify({ id, method, params }));
    const msg = await result;
    if (msg.error) throw new Error(`${method} : ${msg.error.message ?? "erreur CDP"}`);
    return msg.result;
  }

  async eval<T = any>(expression: string): Promise<T> {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      throw new Error("Erreur JS : " + String(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
    }
    return r.result?.value as T;
  }

  async waitFor(expression: string, timeout = 30000, step = 120): Promise<boolean> {
    const end = Date.now() + timeout;
    for (;;) {
      try {
        if (await this.eval<boolean>(`Boolean(${expression})`)) return true;
      } catch {
        // Page en cours de navigation.
      }
      if (Date.now() > end) return false;
      await Bun.sleep(step);
    }
  }

  async goto(path: string, readyExpr = "true", timeout = 60000): Promise<void> {
    const url = BASE + path;
    const expected = new URL(url);
    await this.send("Page.navigate", { url });
    const ok = await this.waitFor(
      `location.pathname === ${JSON.stringify(expected.pathname)} && location.search === ${JSON.stringify(expected.search)} && document.readyState === "complete" && Boolean(${readyExpr})`,
      timeout,
      150,
    );
    if (!ok) throw new Error(`Page non chargée : ${path} (attendu : ${readyExpr})`);
    await this.waitHydrated(20000);
  }

  /** Attend que React soit hydraté (les clics et formulaires ne marchent qu'après) et remet le style de lecture des textes. */
  async waitHydrated(timeout = 10000): Promise<boolean> {
    const expr = `(() => { const el = document.querySelector("main") ?? document.body; return !!el && Object.keys(el).some((k) => k.startsWith("__reactProps$") || k.startsWith("__reactFiber$")); })()`;
    let ok = false;
    const end = Date.now() + timeout;
    for (;;) {
      try {
        ok = await this.eval<boolean>(expr);
      } catch {
        ok = false;
      }
      if (ok || Date.now() > end) break;
      await Bun.sleep(50);
    }
    // Les textes sont lus tels qu'ils sont écrits (sans la casse forcée par CSS text-transform) :
    // React retire le <style> ajouté avant l'hydratation, on le remet ensuite.
    await this.eval(`(() => { if (document.getElementById("e2e-no-uppercase")) return; const s = document.createElement("style"); s.id = "e2e-no-uppercase"; s.textContent = "*, *::before, *::after { text-transform: none !important; }"; (document.head || document.documentElement).appendChild(s); })()`).catch(() => undefined);
    return ok;
  }

  async key(key: string): Promise<void> {
    const code = key === "Escape" ? 27 : 0;
    await this.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: code });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: code });
  }

  async mouseClick(x: number, y: number): Promise<void> {
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", buttons: 0 });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
  }

  async setValue(elExpr: string, value: string): Promise<boolean> {
    return this.eval<boolean>(`(() => {
      const el = ${elExpr};
      if (!el) return false;
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (!setter) return false;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`);
  }

  setInput(selector: string, value: string): Promise<boolean> {
    return this.setValue(`document.querySelector(${JSON.stringify(selector)})`, value);
  }

  /** Clique le premier élément dont le texte (complet ou partiel) correspond. */
  async clickText(selector: string, text: string, contains = false): Promise<boolean> {
    return this.eval<boolean>(`(() => {
      const els = [...document.querySelectorAll(${JSON.stringify(selector)})];
      const el = els.find((e) => {
        const t = (e.textContent ?? "").trim();
        return ${contains ? `t.includes(${JSON.stringify(text)})` : `t === ${JSON.stringify(text)}`};
      });
      if (!el) return false;
      el.click();
      return true;
    })()`);
  }

  async text(selector = "body"): Promise<string> {
    return this.eval<string>(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ""`);
  }

  async noOverflow(): Promise<boolean> {
    return this.eval<boolean>("document.documentElement.scrollWidth <= window.innerWidth + 1");
  }

  close(): void {
    this.ws.close();
  }
}

/* ------------------------------- Base de test ------------------------------ */

const filmDemo = buildDemo("film");
const tvDemo = buildDemo("tv");

const FILM_DIRECTORS: Record<string, string> = {
  "Portrait de la jeune fille en feu": "Céline Sciamma",
  Parasite: "Bong Joon-ho",
  "Anatomie d'une chute": "Justine Triet",
  Oldboy: "Park Chan-wook",
  "Memories of Murder": "Bong Joon-ho",
  Burning: "Lee Chang-dong",
};
const TV_CREATORS: Record<string, string> = {
  "The Sopranos": "David Chase",
  "Breaking Bad": "Vince Gilligan",
  Succession: "Jesse Armstrong",
  Fleabag: "Phoebe Waller-Bridge",
  Dark: "Baran bo Odar",
  Severance: "Dan Erickson",
};

type SeedEntry = { tmdbId: number; title: string; year: number | null; rating: number | null; genres: string[]; countryName: string; director: string | null };
const filmEntries: SeedEntry[] = [
  ...filmDemo.entries.map((e) => ({ ...e, director: FILM_DIRECTORS[e.title] ?? null })),
  { tmdbId: 900099, title: "Film sans note", year: 2021, rating: null, genres: ["Drame"], countryName: "France", director: null },
];
const tvEntries: SeedEntry[] = tvDemo.entries.map((e) => ({ ...e, director: TV_CREATORS[e.title] ?? null }));

function sortVus(entries: SeedEntry[], tri: "note" | "annee" | "titre", order: "asc" | "desc") {
  const copy = [...entries];
  const dir = order === "asc" ? 1 : -1;
  const cmpNum = (a: number | null, b: number | null) => {
    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;
    return (a - b) * dir;
  };
  if (tri === "annee") return copy.sort((a, b) => cmpNum(a.year, b.year) || a.title.localeCompare(b.title, "fr") * dir);
  if (tri === "titre") return copy.sort((a, b) => a.title.localeCompare(b.title, "fr") * dir || cmpNum(a.year, b.year));
  return copy.sort((a, b) => cmpNum(a.rating, b.rating) || cmpNum(a.year, b.year) || a.title.localeCompare(b.title, "fr"));
}

async function waitDb<T>(fn: () => Promise<T>, check: (v: T) => boolean, what: string, timeout = 12000): Promise<T> {
  const end = Date.now() + timeout;
  for (;;) {
    const value = await fn();
    if (check(value)) return value;
    if (Date.now() > end) throw new Error(`Base non mise à jour : ${what} (dernier : ${JSON.stringify(value)})`);
    await Bun.sleep(60);
  }
}

/* --------------------------------- Scénario -------------------------------- */

const results: { id: string; name: string; ok: boolean; note?: string; ms: number }[] = [];
let cdp: Cdp;

async function testCase(id: string, name: string, fn: () => Promise<string | void>): Promise<void> {
  const start = Date.now();
  cdp.dialogAccept = false;
  cdp.lastDialog = null;
  try {
    await cdp.waitHydrated(8000).catch(() => undefined);
    const note = await fn();
    const ms = Date.now() - start;
    results.push({ id, name, ok: true, note: note ?? undefined, ms });
    console.log(`PASS ${id} — ${name}${note ? ` (${note})` : ""} [${ms} ms]`);
  } catch (err) {
    const ms = Date.now() - start;
    const message = err instanceof Error ? err.message : String(err);
    results.push({ id, name, ok: false, note: message, ms });
    console.log(`FAIL ${id} — ${name} : ${message} [${ms} ms]`);
  }
}

async function starPoint(pickerExpr: string, starIndex: number, part: "left" | "right" | "center"): Promise<{ x: number; y: number }> {
  const point = await cdp.eval<{ x: number; y: number } | null>(`(() => {
    const p = ${pickerExpr};
    if (!p) return null;
    p.scrollIntoView({ block: "center" });
    const box = p.querySelectorAll("[data-star-box]")[${starIndex}]?.getBoundingClientRect();
    if (!box) return null;
    const ratio = ${part === "left" ? 0.25 : part === "right" ? 0.75 : 0.5};
    return { x: box.left + box.width * ratio, y: box.top + box.height / 2 };
  })()`);
  if (!point) throw new Error("Étoile introuvable.");
  return point;
}

/** Point d'une étoile, attendu stable (le temps qu'un rafraîchissement serveur ne déplace plus la carte). */
async function starPointStable(pickerExpr: string, starIndex: number, part: "left" | "right" | "center"): Promise<{ x: number; y: number }> {
  let prev = "";
  for (let i = 0; i < 12; i++) {
    const p = await starPoint(pickerExpr, starIndex, part);
    const sig = `${Math.round(p.x)},${Math.round(p.y)}`;
    if (sig === prev) return p;
    prev = sig;
    await Bun.sleep(250);
  }
  return starPoint(pickerExpr, starIndex, part);
}

async function runScenario(prisma: any, server: ReturnType<typeof Bun.spawn>): Promise<void> {
  /* ----------------------------- Préparation ----------------------------- */

  await prisma.account.create({
    data: { id: "acc_e2e", email: EMAIL, passwordHash: hashPassword(PASSWORD), displayName: "Testeur PC" },
  });
  await prisma.session.create({
    data: { token: SESSION_TOKEN, accountId: "acc_e2e", expiresAt: new Date(Date.now() + 2 * 86400_000) },
  });
  await prisma.prefs.create({
    data: { id: "u_acc_e2e", filmProfileId: "e2e-film", tvProfileId: "e2e-tv", platforms: "[]", mode: "all", includeWatchlist: false },
  });

  async function seedProfile(id: string, kind: "film" | "tv", demo: ReturnType<typeof buildDemo>, rows: SeedEntry[]) {
    await prisma.profile.create({
      data: {
        id,
        kind,
        source: "notes",
        username: "u_acc_e2e",
        displayName: "Mes notes",
        bio: kind === "film" ? "Films notés sur le site (étoiles sur 5)." : "Séries notées sur le site (étoiles sur 5).",
        isDemo: false,
        totalCount: rows.length,
        historyRead: rows.length,
        historyComplete: true,
        watchedKeys: JSON.stringify(rows.map((r) => ({ tmdbId: r.tmdbId, title: r.title, year: r.year }))),
        prefsDirty: false,
        fetchedAt: new Date("2026-12-01T10:00:00Z"),
      },
    });
    await prisma.entry.createMany({
      data: rows.map((r) => ({
        profileId: id,
        tmdbId: r.tmdbId,
        title: r.title,
        year: r.year,
        rating: r.rating,
        genres: JSON.stringify(r.genres),
        countryCode: null,
        countryName: r.countryName,
        director: r.director,
      })),
    });
    await prisma.suggestion.createMany({
      data: demo.suggestions.map((s) => ({
        profileId: id,
        tmdbId: s.tmdbId,
        mediaKind: kind,
        title: s.title,
        year: s.year,
        poster: s.poster,
        overview: s.overview,
        genres: JSON.stringify(s.genres),
        countryCode: s.countryCode,
        countryName: s.countryName,
        director: s.director,
        providers: JSON.stringify(s.providers),
        score: s.score,
        inWatchlist: s.inWatchlist,
        reason: s.reason,
        common: s.common,
        seedTmdbId: s.seedTmdbId,
        seedTitle: s.seedTitle,
        seedRating: s.seedRating,
        voteAverage: s.voteAverage,
        voteCount: s.voteCount,
        popularity: s.popularity,
        tmdbLink: s.tmdbLink,
      })),
    });
  }
      await seedProfile("e2e-film", "film", filmDemo, filmEntries);
  await seedProfile("e2e-tv", "tv", tvDemo, tvEntries);
  // Suggestions déjà à la version courante du calcul : pas de recalcul automatique.
  const { profileScoreSignature } = await import("../../lib/score-cache");
  for (const [kind, id] of [["film", "e2e-film"], ["tv", "e2e-tv"]] as const) {
    await prisma.tmdbCache.create({ data: { key: `score-version:${kind}:${id}`, body: JSON.stringify("all-v5") } });
    const demo = kind === "film" ? filmDemo : tvDemo;
    const dbRows = await prisma.entry.findMany({
      where: { profileId: id },
      select: { tmdbId: true, title: true, year: true, rating: true, genres: true, countryName: true, director: true },
    });
    const signature = profileScoreSignature(
      dbRows.map((r: any) => ({
        tmdbId: r.tmdbId,
        title: r.title,
        year: r.year,
        rating: r.rating,
        poster: null,
        genres: JSON.parse(r.genres) as string[],
        countryCode: null,
        countryName: r.countryName,
        director: r.director,
      })),
    );
    const scores = Object.fromEntries(demo.suggestions.map((s) => [String(s.tmdbId), s.score]));
    await prisma.tmdbCache.create({
      data: { key: `profile-scores:all-v5:${kind}:${id}:${signature}`, body: JSON.stringify(scores) },
    });
  }

  // Mêmes filtres que loadSuggestions : score >= 50, hors watchlist, hors titres déjà vus.
  function filterStoredSuggestions(rows: any[], entries: SeedEntry[]) {
    const watchedIds = new Set(entries.map((e) => e.tmdbId));
    const watchedTitles = new Map<string, (number | null)[]>();
    for (const e of entries) {
      const key = normalizeTitle(e.title);
      const years = watchedTitles.get(key) ?? [];
      years.push(e.year);
      watchedTitles.set(key, years);
    }
    return rows.filter((s: any) => {
      if (s.score < 50 || s.inWatchlist) return false;
      if (watchedIds.has(s.tmdbId)) return false;
      const years = watchedTitles.get(normalizeTitle(s.title));
      if (!years) return true;
      return !years.some((year) => year == null || s.year == null || Math.abs(year - s.year) <= 1);
    });
  }
  const dbFilmSuggestions = filterStoredSuggestions(await prisma.suggestion.findMany({ where: { profileId: "e2e-film" } }), filmEntries);
  const dbTvSuggestions = filterStoredSuggestions(await prisma.suggestion.findMany({ where: { profileId: "e2e-tv" } }), tvEntries);
  const filmSuggestionTitles = (sort: "score" | "note" | "annee" | "popularite") => {
    const copy = [...dbFilmSuggestions];
    if (sort === "note") copy.sort((a, b) => b.voteAverage - a.voteAverage || b.score - a.score);
    else if (sort === "annee") copy.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || b.score - a.score);
    else if (sort === "popularite") copy.sort((a, b) => b.popularity - a.popularity || b.score - a.score);
    else copy.sort((a, b) => b.score - a.score);
    return copy.map((s) => s.title as string);
  };

  const cardTitlesExpr = `[...document.querySelectorAll("article.suggestion-card")].map((card) => { const el = card.querySelector("button[aria-label^='Voir la fiche de ']") ?? card.querySelector(":scope > a[aria-label^='Voir la fiche de ']"); return el ? el.getAttribute("aria-label").slice("Voir la fiche de ".length) : ""; }).filter(Boolean)`;
  const clickSort = (ariaLabel: string, label: string) =>
    cdp.eval<boolean>(`(() => {
      const nav = [...document.querySelectorAll("nav")].find((n) => n.getAttribute("aria-label") === ${JSON.stringify(ariaLabel)});
      const details = nav?.closest("details");
      if (!nav || !details) return false;
      details.open = true;
      const a = [...nav.querySelectorAll("a")].find((e) => (e.textContent ?? "").trim() === ${JSON.stringify(label)});
      if (!a) return false;
      a.click();
      return true;
    })()`);
  const resetDirty = async (kind: "film" | "tv") =>
    prisma.profile.update({ where: { id: kind === "film" ? "e2e-film" : "e2e-tv" }, data: { prefsDirty: false } });

  /* ------------------------------- Démarrage ------------------------------- */

  const chromePort = 9410 + Math.floor(Math.random() * 80);
  const profileDir = join(tmpdir(), `regie-e2e-${chromePort}`);
  mkdirSync(profileDir, { recursive: true });
  const chrome = Bun.spawn(
    [CHROME, "--headless=new", `--remote-debugging-port=${chromePort}`, `--user-data-dir=${profileDir}`, "--no-first-run", "--disable-gpu", "--window-size=1440,900", "about:blank"],
    { stdout: "ignore", stderr: "ignore" },
  );

  try {
    cdp = await Cdp.connect(chromePort);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `(() => { const add = () => { if (document.getElementById("e2e-no-uppercase")) return; const s = document.createElement("style"); s.id = "e2e-no-uppercase"; s.textContent = "*, *::before, *::after { text-transform: none !important; }"; (document.head || document.documentElement).appendChild(s); }; if (document.documentElement) add(); document.addEventListener("DOMContentLoaded", add); })();`,
    });
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    /* ============================ Visiteur sans compte ======================= */

    await testCase("PC-01", "Accueil : titre, deux espaces et fonctionnalités", async () => {
      await cdp.goto("/", "document.querySelector('main h1')");
      const info = await cdp.eval<any>(`(() => {
        const h1 = document.querySelector("main h1")?.textContent?.trim() ?? "";
        const links = [...document.querySelectorAll("main a")].map((a) => a.getAttribute("href"));
        const features = [...document.querySelectorAll("#fonctionnalites h3")].map((h) => (h.textContent ?? "").trim());
        return { h1, hasFilm: links.includes("/films"), hasTv: links.includes("/series"), features, overflow: document.documentElement.scrollWidth > window.innerWidth };
      })()`);
      assert(info.h1.includes("Ton prochain coup de cœur est déjà là"), `Titre d'accueil inattendu : ${info.h1}`);
      assert(info.hasFilm && info.hasTv, "Liens /films et /series absents.");
      assert(info.features.length === 10, `10 fonctionnalités attendues, vu ${info.features.length}`);
      assert(!info.overflow, "Débordement horizontal sur l'accueil.");
      return "10 blocs fonctionnalités";
    });

    await testCase("PC-02", "En-tête invité : logo, connexion, création de compte, loupe", async () => {
      const header = await cdp.eval<any>(`(() => {
        const h = document.querySelector("header");
        return {
          logo: h?.querySelector('a[aria-label="La Régie, accueil"]')?.textContent?.trim() ?? "",
          login: h?.querySelector('a[href="/compte?mode=login"]')?.textContent?.trim() ?? "",
          signup: h?.querySelector('a[href="/compte"]')?.textContent?.trim() ?? "",
          search: Boolean(h?.querySelector('button[aria-label="Rechercher un film ou une série"]')),
        };
      })()`);
      assert(header.logo.includes("La Régie"), "Logo absent.");
      assert(header.login === "Se connecter", `Lien connexion : ${header.login}`);
      assert(header.signup === "Créer un compte", `Lien inscription : ${header.signup}`);
      assert(header.search, "Loupe absente.");
    });

    await testCase("PC-03", "Recherche en-tête : ouverture, focus, aide, fermeture par Échap", async () => {
      await cdp.eval(`document.querySelector('header button[aria-label="Rechercher un film ou une série"]').click()`);
      assert(await cdp.waitFor(`document.querySelector('[role="dialog"][aria-label="Rechercher un film ou une série"]')`, 5000), "Fenêtre de recherche non ouverte.");
      await Bun.sleep(150);
      assert(await cdp.eval<boolean>(`document.activeElement === document.querySelector('[role="dialog"] input')`), "Champ de recherche non focalisé.");
      await cdp.setInput('[role="dialog"] input', "a");
      assert(await cdp.waitFor(`document.body.innerText.includes("Tape au moins deux lettres")`, 3000), "Aide « deux lettres » absente.");
      await cdp.key("Escape");
      assert(await cdp.waitFor(`!document.querySelector('[role="dialog"]')`, 3000), "Échap ne ferme pas la recherche.");
    });

    await testCase("PC-04", "Recherche en-tête : résultats TMDB pour « Parasite »", async () => {
      await cdp.eval(`document.querySelector('header button[aria-label="Rechercher un film ou une série"]').click()`);
      assert(await cdp.waitFor(`document.querySelector('[role="dialog"] input')`, 5000), "Fenêtre non ouverte.");
      await cdp.setInput('[role="dialog"] input', "Parasite");
      const found = await cdp.waitFor(`document.querySelector('[role="dialog"] a[href^="/films/"]')`, 20000);
      if (!found) {
        const dialogText = await cdp.text('[role="dialog"]');
        throw new Error(`Aucun résultat TMDB (réseau ?) : ${dialogText.slice(0, 160).replace(/\n/g, " | ")}`);
      }
      const hit = await cdp.eval<any>(`(() => { const a = document.querySelector('[role="dialog"] a[href^="/films/"]'); return { href: a.getAttribute("href"), text: (a.textContent ?? "").trim(), count: document.querySelectorAll('[role="dialog"] a[href^="/films/"]').length }; })()`);
      assert(hit.text.includes("Parasite"), `Résultat inattendu : ${hit.text}`);
      assert(/^\/films\/\d+$/.test(hit.href), `Lien de fiche inattendu : ${hit.href}`);
      await cdp.key("Escape");
      await cdp.waitFor(`!document.querySelector('[role="dialog"]')`, 3000);
      return `${hit.count} film(s), lien ${hit.href}`;
    });

    await testCase("PC-05", "Page introuvable (404)", async () => {
      await cdp.goto("/page-inexistante-e2e", `document.querySelector('main h1')`);
      const bodyText = (await cdp.text()).toLowerCase();
      assert(bodyText.includes("cette page n'existe pas"), "Message 404 absent.");
      const hrefs = await cdp.eval<string[]>(`[...document.querySelectorAll("main a")].map((a) => a.getAttribute("href"))`);
      assert(hrefs.includes("/") && hrefs.includes("/films") && hrefs.includes("/series"), "Liens 404 incomplets.");
    });

    await testCase("PC-06", "Accueil : arrêt et relance de la vidéo de fond", async () => {
      await cdp.goto("/", `document.querySelector('main h1')`);
      assert(await cdp.clickText("button", "Arrêter la vidéo", true), "Bouton « Arrêter la vidéo » absent.");
      assert(await cdp.waitFor(`document.querySelector('img[src="/accueil-fixe.jpg"]')`, 4000), "Image fixe non affichée.");
      assert(await cdp.clickText("button", "Relancer la vidéo", true), "Bouton « Relancer la vidéo » absent.");
      assert(await cdp.waitFor(`!!document.querySelector("video")`, 4000), "Vidéo non relancée.");
    });

    await testCase("PC-07", "Espace films invité : page de démarrage, genres et import vide", async () => {
      await cdp.goto("/films", `document.querySelector('main h1')`);
      const info = await cdp.eval<any>(`(() => ({
        h1: document.querySelector("main h1")?.textContent?.trim() ?? "",
        text: document.body.innerText,
        ranges: document.querySelectorAll('main form input[type="range"]').length,
        noteLink: Boolean([...document.querySelectorAll("main a")].find((a) => a.getAttribute("href") === "/notes?type=film")),
        exclLink: Boolean(document.querySelector('main a[href="/exclues?type=film"]')),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }))()`);
      assert(info.h1 === "Ton espace films.", `Titre inattendu : ${info.h1}`);
      assert(info.text.includes("Sans import · genres sur 10"), "Section genres absente.");
      assert(info.ranges === 2, `2 curseurs de genre attendus au départ, vu ${info.ranges}`);
      assert(info.noteLink && info.exclLink, "Liens Noter / Exclus absents.");
      assert(!info.overflow, "Débordement horizontal.");
      assert(await cdp.clickText("button", "Importer mes films", true), "Bouton d'import Letterboxd absent.");
      assert(await cdp.waitFor(`[...document.querySelectorAll('[role="alert"]')].some((e) => e.textContent.includes("Choisis un fichier CSV ou ZIP Letterboxd"))`, 4000), "Message d'import vide absent.");
    });

    /* ================================= Compte =============================== */

    await testCase("PC-08", "Création de compte : e-mail déjà pris, puis mauvais mot de passe", async () => {
      await cdp.goto("/compte", `document.querySelector("#account-email")`);
      const tabs = await cdp.eval<any>(`[...document.querySelectorAll('[role="tab"]')].map((t) => ({ text: (t.textContent ?? "").trim(), selected: t.getAttribute("aria-selected") }))`);
      assert(tabs.length === 2 && tabs[0].selected === "true", "Onglets de compte inattendus.");
      await cdp.setInput("#account-pseudo", "Invité E2E");
      await cdp.setInput("#account-email", EMAIL);
      await cdp.setInput("#account-password", "motdepasse2");
      assert(await cdp.clickText("form button[type=submit]", "Créer mon compte"), "Bouton de création absent.");
      assert(await cdp.waitFor(`[...document.querySelectorAll('[role="alert"]')].some((e) => e.textContent.includes("Un compte existe déjà avec cet e-mail"))`, 6000), "Message de doublon absent.");
      assert(await cdp.clickText('[role="tab"]', "Se connecter"), "Onglet connexion absent.");
      assert(await cdp.waitFor(`!document.querySelector("#account-pseudo")`, 2000), "Champ pseudo toujours là.");
      await cdp.setInput("#account-email", EMAIL);
      await cdp.setInput("#account-password", "mauvais123");
      assert(await cdp.clickText("form button[type=submit]", "Se connecter"), "Bouton connexion absent.");
      assert(await cdp.waitFor(`[...document.querySelectorAll('[role="alert"]')].some((e) => e.textContent.includes("E-mail ou mot de passe incorrect"))`, 6000), "Message d'erreur de connexion absent.");
    });

    await testCase("PC-09", "Connexion réussie : redirection vers le profil et en-tête « Mon profil »", async () => {
      await cdp.setInput("#account-email", EMAIL);
      await cdp.setInput("#account-password", PASSWORD);
      assert(await cdp.clickText("form button[type=submit]", "Se connecter"), "Bouton connexion absent.");
      assert(await cdp.waitFor(`location.pathname === "/profil"`, 8000), "Pas de redirection vers /profil.");
      assert(await cdp.waitFor(`!!document.querySelector('header button[aria-haspopup="menu"]')`, 6000), "Bouton « Mon profil » absent dans l'en-tête.");
      const label = await cdp.text('header button[aria-haspopup="menu"]');
      assert(label.includes("Mon profil"), `Libellé du menu : ${label}`);
    });

    await testCase("PC-10", "Page /compte redirigée vers /profil quand on est connecté", async () => {
      await cdp.send("Page.navigate", { url: BASE + "/compte" });
      const ok = await cdp.waitFor(`location.pathname === "/profil" && Boolean(document.querySelector("main h1"))`, 15000);
      assert(ok, `Redirection absente (${await cdp.eval<string>("location.pathname")}).`);
    });

    await testCase("PC-11", "Menu du profil : ouverture, cinq actions dont Watchlist, fermeture par Échap", async () => {
      assert(await cdp.waitFor(`!!document.querySelector('header button[aria-haspopup="menu"]')`, 6000), "Bouton « Mon profil » absent dans l'en-tête.");
      await cdp.eval(`document.querySelector('header button[aria-haspopup="menu"]').click()`);
      assert(await cdp.waitFor(`!!document.querySelector('[role="menu"]')`, 3000), "Menu non ouvert.");
      const items = await cdp.eval<string[]>(`[...document.querySelectorAll('[role="menuitem"]')].map((e) => (e.textContent ?? "").trim())`);
      assert(JSON.stringify(items) === JSON.stringify(["Mon profil", "Watchlist", "Recommandations", "Modifier mon profil", "Se déconnecter"]), `Actions du menu : ${items.join(", ")}`);
      const watchlistHref = await cdp.eval<string | null>(`[...document.querySelectorAll('[role="menuitem"]')].find((e) => (e.textContent ?? "").trim() === "Watchlist")?.getAttribute("href") ?? null`);
      assert(watchlistHref === "/watchlist", `Lien Watchlist : ${watchlistHref}`);
      await cdp.key("Escape");
      assert(await cdp.waitFor(`!document.querySelector('[role="menu"]')`, 3000), "Échap ne ferme pas le menu.");
    });

    /* =========================== Profil et réglages ========================= */

    await testCase("PC-12", "Mon profil : pseudo, liste de recommandations vide (10 emplacements)", async () => {
      await cdp.goto("/profil", `document.querySelector('main h1')`);
      const info = await cdp.eval<any>(`(() => ({
        h1: document.querySelector("main h1")?.textContent?.trim() ?? "",
        text: document.body.innerText,
        slots: document.querySelectorAll('section[aria-labelledby="liste-titre"] ul li').length,
        editHref: document.querySelector("main a")?.getAttribute("href") ?? "",
        editLink: [...document.querySelectorAll("main a")].some((a) => a.getAttribute("href") === "/profil/modifier"),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }))()`);
      assert(info.h1 === "Testeur PC", `Titre du profil : ${info.h1}`);
      assert(info.text.includes("Ma liste de recommandations"), "Section liste absente.");
      assert(info.slots === 10, `10 emplacements attendus, vu ${info.slots}`);
      assert(info.text.includes("Choisis un film à recommander"), "Texte d'emplacement vide absent.");
      assert(info.editLink, "Lien « Modifier mon profil » absent.");
      assert(!info.overflow, "Débordement horizontal.");
    });

    await testCase("PC-13", "Modifier mon profil : pseudo changé puis remis", async () => {
      await cdp.goto("/profil/modifier", `document.querySelector("#edit-pseudo")`);
      const initial = await cdp.eval<any>(`({ h1: document.querySelector("main h1")?.textContent?.trim(), pseudo: document.querySelector("#edit-pseudo")?.value, email: document.querySelector("#edit-email")?.value })`);
      assert(initial.h1 === "Modifier mon profil", `Titre : ${initial.h1}`);
      assert(initial.pseudo === "Testeur PC" && initial.email === EMAIL, "Valeurs du formulaire inattendues.");
      await cdp.setInput("#edit-pseudo", "Testeur PC 2");
      assert(await cdp.clickText('section[aria-labelledby="compte-titre"] button[type=submit]', "Enregistrer"), "Bouton Enregistrer absent.");
      assert(await cdp.waitFor(`document.body.innerText.includes("Profil mis à jour.")`, 6000), "Message « Profil mis à jour » absent.");
      await cdp.goto("/profil", `document.querySelector('main h1')?.textContent?.trim() === "Testeur PC 2"`, 10000);
      await cdp.goto("/profil/modifier", `document.querySelector("#edit-pseudo")?.value === "Testeur PC 2"`, 10000);
      await cdp.setInput("#edit-pseudo", "Testeur PC");
      assert(await cdp.clickText('section[aria-labelledby="compte-titre"] button[type=submit]', "Enregistrer"), "Bouton Enregistrer absent.");
      assert(await cdp.waitFor(`document.body.innerText.includes("Profil mis à jour.")`, 6000), "Message absent après restauration.");
      await waitDb(() => prisma.account.findUnique({ where: { id: "acc_e2e" }, select: { displayName: true } }), (a: any) => a?.displayName === "Testeur PC", "pseudo restauré");
    });

    await testCase("PC-14", "Modifier mon profil : favori ajouté, conservé après rechargement, puis retiré", async () => {
      await cdp.goto("/profil/modifier", `document.querySelector("#edit-pseudo")`);
      const sectionExpr = `document.querySelector('section[aria-labelledby="favoris-titre"]')`;
      const chips = await cdp.eval<number>(`${sectionExpr}.querySelectorAll("button.chip").length`);
      assert(chips > 0, "Aucune suggestion de titre noté à ajouter.");
      assert(await cdp.eval<boolean>(`(() => { const b = ${sectionExpr}.querySelector("button.chip"); if (!b) return false; b.click(); return true; })()`), "Clic sur un favori impossible.");
      assert(await cdp.waitFor(`${sectionExpr}.querySelectorAll("button").length > 0 && [...${sectionExpr}.querySelectorAll("button")].some((b) => (b.textContent ?? "").trim() === "Retirer")`, 6000), "Favori non ajouté.");
      await waitDb(() => prisma.account.findUnique({ where: { id: "acc_e2e" }, select: { filmFavourites: true } }), (a: any) => JSON.parse(a?.filmFavourites ?? "[]").length === 1, "favori enregistré");
      await cdp.goto("/profil/modifier", `document.querySelector("#edit-pseudo")`);
      assert(await cdp.waitFor(`[...${sectionExpr}.querySelectorAll("button")].some((b) => (b.textContent ?? "").trim() === "Retirer")`, 6000), "Favori non conservé après rechargement.");
      assert(await cdp.eval<boolean>(`(() => { const b = [...${sectionExpr}.querySelectorAll("button")].find((x) => (x.textContent ?? "").trim() === "Retirer"); if (!b) return false; b.click(); return true; })()`), "Clic sur Retirer impossible.");
      assert(await cdp.waitFor(`![...${sectionExpr}.querySelectorAll("button")].some((b) => (b.textContent ?? "").trim() === "Retirer")`, 6000), "Favori non retiré.");
      await waitDb(() => prisma.account.findUnique({ where: { id: "acc_e2e" }, select: { filmFavourites: true } }), (a: any) => JSON.parse(a?.filmFavourites ?? "[]").length === 0, "favori retiré");
    });

    await testCase("PC-15", "Modifier mon profil : espace séries (favoris, liste, fond)", async () => {
      await cdp.goto("/profil/modifier?type=tv", `document.querySelector("#edit-pseudo")`);
      const info = await cdp.eval<any>(`(() => ({
        text: document.body.innerText,
        active: [...document.querySelectorAll('main a.chip')].filter((a) => a.className.includes("chip-active")).map((a) => (a.textContent ?? "").trim()),
        chips: document.querySelectorAll('section[aria-labelledby="favoris-titre"] button.chip').length,
      }))()`);
      assert(info.text.includes("Séries préférées"), "Section « Séries préférées » absente.");
      assert(info.text.includes("Choisir un fond"), "Bouton d'image de fond absent.");
      assert(info.active.includes("Espace séries"), "Onglet Espace séries non actif.");
      assert(info.chips > 0, "Aucune suggestion de série notée.");
    });

    /* ========================= Recommandations films ======================== */

    await testCase("PC-16", "Recommandations films : profil, compteur, filtres repliés, cartes", async () => {
      await cdp.goto("/films", `document.querySelectorAll("article.suggestion-card").length > 0`, 90000);
      const info = await cdp.eval<any>(`(() => ({
        h1: document.querySelector("main h1")?.textContent?.trim() ?? "",
        text: document.body.innerText,
        count: (() => { const p = [...document.querySelectorAll("main p")].find((el) => (el.querySelector("span.label")?.textContent ?? "").trim() === "suggestions"); return p ? Number((p.textContent ?? "").replace(/[^0-9]/g, "")) : -1; })(),
        cards: document.querySelectorAll("article.suggestion-card").length,
        details: [...document.querySelectorAll("details.collapsible")].map((d) => ({ open: d.open, label: (d.querySelector("summary")?.textContent ?? "").trim() })),
        exclLink: [...document.querySelectorAll("main a")].some((a) => (a.getAttribute("href") ?? "") === "/exclues?type=film"),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }))()`);
      assert(info.h1 === "Testeur PC", `Titre : ${info.h1}`);
      assert(info.text.includes("Profil films"), "Libellé « Profil films » absent.");
      const shownFilms = Math.min(30, dbFilmSuggestions.length);
      assert(info.count === dbFilmSuggestions.length, `Compteur ${info.count} au lieu de ${dbFilmSuggestions.length}.`);
      assert(info.cards === shownFilms, `${info.cards} cartes au lieu de ${shownFilms}.`);
      assert(info.details.length === 4, `4 filtres repliables attendus, vu ${info.details.length}.`);
      assert(info.details.every((d: any) => !d.open), "Un filtre devrait être replié par défaut.");
      assert(info.exclLink, "Lien « Titres exclus » absent.");
      assert(!info.overflow, "Débordement horizontal.");
      const wlBtn = `[...document.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes("Watchlist incluse"))`;
      assert(await cdp.eval<boolean>(`!!${wlBtn}`), "Bouton « Watchlist incluse » absent de la zone Trier par.");
      assert(await cdp.eval<boolean>(`!!${wlBtn}?.closest("div")?.querySelector('nav[aria-label="Trier les recommandations"]')`), "Bouton « Watchlist incluse » hors de la zone Trier par.");
      assert(await cdp.eval<boolean>(`${wlBtn}?.getAttribute("aria-pressed") === "false"`), "Bouton « Watchlist incluse » déjà actif.");
      assert(await cdp.eval<boolean>(`!document.querySelector('details[aria-label="Plateformes et filtres"]')?.innerText.includes("Inclure ma watchlist")`), "Case watchlist encore dans Plateformes.");
      assert(await cdp.eval<boolean>(`(() => { const b = ${wlBtn}; if (!b) return false; b.click(); return true; })()`), "Clic « Watchlist incluse » impossible.");
      await waitDb(() => prisma.prefs.findUnique({ where: { id: "u_acc_e2e" }, select: { includeWatchlist: true } }), (p: any) => p?.includeWatchlist === true, "watchlist incluse enregistrée");
      assert(await cdp.waitFor(`${wlBtn}?.getAttribute("aria-pressed") === "true"`, 4000), "Bouton « Watchlist incluse » non activé.");
      assert(await cdp.eval<boolean>(`(() => { const b = ${wlBtn}; if (!b) return false; b.click(); return true; })()`), "Second clic « Watchlist incluse » impossible.");
      await waitDb(() => prisma.prefs.findUnique({ where: { id: "u_acc_e2e" }, select: { includeWatchlist: true } }), (p: any) => p?.includeWatchlist === false, "watchlist masquée à nouveau");
      return `${info.cards} suggestions, filtres ${info.details.map((d: any) => d.label).join(" / ")}, bouton Watchlist incluse dans Trier par`;
    });

    await testCase("PC-17", "Recommandations films : tris Note TMDB, Année, Popularité, Recommandation", async () => {
      const checks: { label: string; query: string; sort: "note" | "annee" | "popularite" | "score" }[] = [
        { label: "Note TMDB", query: "tri=note", sort: "note" },
        { label: "Année", query: "tri=annee", sort: "annee" },
        { label: "Popularité", query: "tri=popularite", sort: "popularite" },
        { label: "Recommandation", query: "tri=score", sort: "score" },
      ];
      const sortLinkExpr = (label: string) => `[...document.querySelectorAll('nav[aria-label="Trier les recommandations"] a')].find((a) => (a.textContent ?? "").trim() === ${JSON.stringify(label)})`;
      let reloads = 0;
      for (const c of checks) {
        const href = await cdp.eval<string | null>(`${sortLinkExpr(c.label)}?.getAttribute("href") ?? null`);
        assert(href === `/films?${c.query}`, `Lien de tri ${c.label} : href ${href} au lieu de /films?${c.query}.`);
        assert(await clickSort("Trier les recommandations", c.label), `Lien de tri ${c.label} absent.`);
        // Sur le serveur local, la transition RSC côté client peut rester en attente :
        // on recharge alors la page pour vérifier le tri rendu par le serveur.
        if (!(await cdp.waitFor(`location.search === ${JSON.stringify(`?${c.query}`)}`, 2500))) {
          reloads++;
          await cdp.goto(href, `location.search === ${JSON.stringify(`?${c.query}`)}`, 20000);
        }
        const expected = filmSuggestionTitles(c.sort)[0];
        assert(await cdp.waitFor(`${cardTitlesExpr}[0] === ${JSON.stringify(expected)}`, 20000), `Premier titre pour ${c.label} : ${await cdp.eval<string>(`${cardTitlesExpr}[0]`)} au lieu de ${expected}.`);
        const current = await cdp.eval<string | null>(`document.querySelector('nav[aria-label="Trier les recommandations"] a[aria-current="true"]')?.textContent?.trim() ?? null`);
        assert(current === c.label, `Onglet de tri actif : ${current} au lieu de ${c.label}.`);
      }
      return `1ers titres vérifiés : ${filmSuggestionTitles("note")[0]} / ${filmSuggestionTitles("annee")[0]} / ${filmSuggestionTitles("popularite")[0]} / ${filmSuggestionTitles("score")[0]}${reloads ? ` (${reloads} rechargement(s) de secours)` : ""}`;
    });

    await testCase("PC-18", "Recommandations : plateformes choisies dans Modifier mon profil, Afficher tous les films / Mes plateformes, chargement et nouvelles suggestions", async () => {
      const detailsExpr = `document.querySelector('details[aria-label="Plateformes et filtres"]')`;
      const openDetails = async () => {
        if (await cdp.eval<boolean>(`${detailsExpr}.open`)) return;
        await cdp.eval(`${detailsExpr}.querySelector("summary").click()`);
        assert(await cdp.waitFor(`${detailsExpr}.open`, 2000), "Bloc Plateformes non déplié.");
      };
      const modeButtons = () =>
        cdp.eval<string[]>(`[...${detailsExpr}.querySelectorAll('[role="group"] button')].map((b) => (b.textContent ?? "").trim())`);
      const editHref = () =>
        cdp.eval<string | null>(`${detailsExpr}.querySelector('a[href^="/profil/modifier"]')?.getAttribute("href") ?? null`);
      // La recherche de titres sur les plateformes dure : on la simule avec une réponse
      // retardée pour contrôler l'indicateur de chargement et le filtrage.
      const slowRefresh = () =>
        cdp.eval(`(() => {
          window.__refreshBodies = [];
          const original = window.fetch.bind(window);
          window.fetch = async (input, init) => {
            const url = typeof input === "string" ? input : (input && input.url) || "";
            if (url.includes("/api/refresh")) {
              window.__refreshBodies.push(String((init && init.body) || ""));
              await new Promise((r) => setTimeout(r, 900));
              return new Response(JSON.stringify({ ok: true, count: 60 }), { status: 200, headers: { "Content-Type": "application/json" } });
            }
            return original(input, init);
          };
        })()`);
      const refreshBodies = () => cdp.eval<string[]>(`(window.__refreshBodies || [])`);
      const reloads: string[] = [];
      const expectCards = async (expected: number, message: string, path = "/films") => {
        if (await cdp.waitFor(`${cardTitlesExpr}.length === ${expected}`, 3000)) return;
        reloads.push(path);
        await cdp.goto(`${path}?tri=note`, `${cardTitlesExpr}.length === ${expected}`, 20000);
        assert(await cdp.waitFor(`${cardTitlesExpr}.length === ${expected}`, 5000), message);
      };
      const modeRow = () => prisma.prefs.findUnique({ where: { id: "u_acc_e2e" }, select: { mode: true, platforms: true } });
      const cardsOn = (names: string[]) =>
        `[...document.querySelectorAll("article.suggestion-card")].every((card) => { const titles = [...card.querySelectorAll(".provider-dot")].map((d) => d.getAttribute("title") ?? ""); return titles.some((t) => ${JSON.stringify(names)}.includes(t)); })`;

      // Bloc Plateformes : Afficher tous les films (même hors plateformes) et Mes plateformes, plus de cases, lien toujours affiché.
      await cdp.goto("/films", `${cardTitlesExpr}.length > 0`, 30000);
      await openDetails();
      assert(JSON.stringify(await modeButtons()) === JSON.stringify(["Afficher tous les films", "Mes plateformes"]), `Boutons plateformes : ${(await modeButtons()).join(", ")}`);
      assert(!(await modeButtons()).includes("Toutes"), "Le bouton Toutes est encore là.");
      assert((await cdp.eval<number>(`${detailsExpr}.querySelectorAll('input[type="checkbox"]').length`)) === 0, "Cases plateformes encore dans le bloc Plateformes.");
      assert((await editHref()) === "/profil/modifier#plateformes", `Lien Modifier mes plateformes : ${await editHref()}`);
      assert(await cdp.eval<boolean>(`${detailsExpr}.innerText.includes("Modifier mes plateformes")`), "Lien « Modifier mes plateformes » absent.");
      assert(await cdp.eval<boolean>(`${detailsExpr}.innerText.includes("Aucune plateforme choisie")`), "Message « aucune plateforme choisie » absent.");
      // Sans plateforme : le clic sur Mes plateformes ne filtre pas et renvoie vers le choix.
      assert(await cdp.clickText('details[aria-label="Plateformes et filtres"] [role="group"] button', "Mes plateformes"), "Bouton Mes plateformes absent.");
      assert(await cdp.waitFor(`${detailsExpr}.innerText.includes("Aucune plateforme choisie. Ajoute-les")`, 2000), "Message après clic sans plateforme absent.");
      await waitDb(modeRow, (p: any) => p?.mode === "all" && JSON.parse(p?.platforms ?? "[]").length === 0, "mode inchangé sans plateforme");
      await openDetails();

      // Choix des plateformes dans Modifier mon profil : Netflix et Canal+.
      await cdp.goto("/profil/modifier#plateformes", `!!document.querySelector("#plateformes-titre")`, 20000);
      const pick = async (name: string) => {
        const expr = `[...document.querySelectorAll('#plateformes label')].find((l) => (l.textContent ?? "").includes(${JSON.stringify(name)}))?.querySelector('input[type="checkbox"]')`;
        assert(await cdp.eval<boolean>(`(() => { const b = ${expr}; if (!b) return false; b.click(); return true; })()`), `Case plateforme ${name} absente.`);
      };
      await pick("Netflix");
      await waitDb(modeRow, (p: any) => JSON.parse(p?.platforms ?? "[]").includes("netflix"), "Netflix coché");
      await pick("Canal+");
      await waitDb(modeRow, (p: any) => { const l = JSON.parse(p?.platforms ?? "[]") as string[]; return l.includes("netflix") && l.includes("canal"); }, "Canal+ coché");

      // Recommandations films : les plateformes remplies s'affichent, le lien reste là.
      await cdp.goto("/films", `${cardTitlesExpr}.length > 0`, 30000);
      await openDetails();
      assert((await editHref()) === "/profil/modifier#plateformes", `Lien Modifier mes plateformes (rempli) : ${await editHref()}`);
      assert(await cdp.eval<boolean>(`${detailsExpr}.innerText.includes("Netflix") && ${detailsExpr}.innerText.includes("Canal+")`), "Plateformes choisies non affichées dans le bloc.");

      // Clic sur Mes plateformes : la page reste, un indicateur de chargement s'affiche, puis la liste se met à jour.
      const filmMine = dbFilmSuggestions.filter((s) => (JSON.parse(s.providers) as { code: string }[]).some((p) => p.code === "netflix" || p.code === "canal")).length;
      const cardsBefore = await cdp.eval<number>(`${cardTitlesExpr}.length`);
      await slowRefresh();
      assert(await cdp.clickText('details[aria-label="Plateformes et filtres"] [role="group"] button', "Mes plateformes"), "Bouton Mes plateformes absent.");
      assert(await cdp.waitFor(`document.body.innerText.includes("Chargement des films…")`, 2500), "Indicateur de chargement des films absent.");
      assert(
        (await cdp.eval<number>(`${cardTitlesExpr}.length`)) === cardsBefore,
        `La page a changé pendant le chargement des films (${await cdp.eval<number>(`${cardTitlesExpr}.length`)} au lieu de ${cardsBefore}).`,
      );
      assert(
        await cdp.waitFor(`(window.__refreshBodies || []).some((b) => b.includes('"scope":"platforms"') && b.includes('"film"'))`, 2500),
        `Recherche plateformes non demandée : ${(await refreshBodies()).join(" ")}`,
      );
      await waitDb(modeRow, (p: any) => p?.mode === "only", "mode mes plateformes enregistré");
      assert(await cdp.waitFor(`!document.body.innerText.includes("Chargement des films…")`, 10000), "Indicateur de chargement des films resté affiché.");
      await expectCards(Math.min(30, filmMine), `Mes plateformes (films) : ${await cdp.eval<number>(`${cardTitlesExpr}.length`)} cartes au lieu de ${Math.min(30, filmMine)}.`);
      assert(await cdp.eval<boolean>(cardsOn(["Netflix", "Canal+"])), "Des films affichés hors des plateformes choisies.");

      // « Afficher tous les films » : la liste complète revient, même hors plateformes, avec chargement.
      await openDetails();
      await slowRefresh();
      assert(await cdp.clickText('details[aria-label="Plateformes et filtres"] [role="group"] button', "Afficher tous les films"), "Bouton Afficher tous les films absent.");
      assert(await cdp.waitFor(`document.body.innerText.includes("Chargement des films…")`, 2500), "Indicateur de chargement absent pour Afficher tous les films.");
      assert(await cdp.waitFor(`!document.body.innerText.includes("Chargement des films…")`, 10000), "Indicateur de chargement resté affiché pour Afficher tous les films.");
      await waitDb(modeRow, (p: any) => p?.mode === "all", "mode tous les films enregistré");
      await expectCards(Math.min(30, dbFilmSuggestions.length), `Retour à tous les films incorrect (${await cdp.eval<number>(`${cardTitlesExpr}.length`)} cartes).`);

      // Côté séries : même bloc, chargement des séries, liste limitée aux plateformes choisies.
      const tvMine = dbTvSuggestions.filter((s) => (JSON.parse(s.providers) as { code: string }[]).some((p) => p.code === "netflix" || p.code === "canal")).length;
      await cdp.goto("/series", `${cardTitlesExpr}.length > 0`, 30000);
      await openDetails();
      assert((await editHref()) === "/profil/modifier?type=tv#plateformes", `Lien Modifier mes plateformes (séries) : ${await editHref()}`);
      assert(JSON.stringify(await modeButtons()) === JSON.stringify(["Afficher toutes les séries", "Mes plateformes"]), `Boutons plateformes (séries) : ${(await modeButtons()).join(", ")}`);
      await slowRefresh();
      assert(await cdp.clickText('details[aria-label="Plateformes et filtres"] [role="group"] button', "Mes plateformes"), "Bouton Mes plateformes absent côté séries.");
      assert(await cdp.waitFor(`document.body.innerText.includes("Chargement des séries…")`, 2500), "Indicateur de chargement des séries absent.");
      await waitDb(modeRow, (p: any) => p?.mode === "only", "mode mes plateformes enregistré côté séries");
      assert(await cdp.waitFor(`!document.body.innerText.includes("Chargement des séries…")`, 10000), "Indicateur de chargement des séries resté affiché.");
      await expectCards(Math.min(30, tvMine), `Mes plateformes (séries) : ${await cdp.eval<number>(`${cardTitlesExpr}.length`)} cartes au lieu de ${Math.min(30, tvMine)}.`, "/series");
      assert(await cdp.eval<boolean>(cardsOn(["Netflix", "Canal+"])), "Des séries affichées hors des plateformes choisies.");

      // « Afficher toutes les séries » côté séries, avec chargement, puis retour sur les recommandations films.
      await openDetails();
      await slowRefresh();
      assert(await cdp.clickText('details[aria-label="Plateformes et filtres"] [role="group"] button', "Afficher toutes les séries"), "Bouton Afficher toutes les séries absent.");
      assert(await cdp.waitFor(`document.body.innerText.includes("Chargement des séries…")`, 2500), "Indicateur de chargement absent pour Afficher toutes les séries.");
      assert(await cdp.waitFor(`!document.body.innerText.includes("Chargement des séries…")`, 10000), "Indicateur de chargement resté affiché pour Afficher toutes les séries.");
      await waitDb(modeRow, (p: any) => p?.mode === "all", "mode toutes les séries enregistré");
      await expectCards(Math.min(30, dbTvSuggestions.length), `Retour à toutes les séries incorrect (${await cdp.eval<number>(`${cardTitlesExpr}.length`)} cartes).`, "/series");
      await cdp.goto("/films?tri=score", `${cardTitlesExpr}.length === ${Math.min(30, dbFilmSuggestions.length)}`, 20000);
      return `films ${filmMine}/${dbFilmSuggestions.length}, séries ${tvMine}/${dbTvSuggestions.length} sur Netflix et Canal+${reloads.length ? ` (${reloads.length} rechargement(s) de secours)` : ""}`;
    });
    // Filet de sécurité : si le cas PC-18 échoue, les préférences ne doivent pas rester filtrées.
    await prisma.prefs.update({ where: { id: "u_acc_e2e" }, data: { platforms: "[]", mode: "all", includeWatchlist: false } }).catch(() => undefined);

    await testCase("PC-19", "Panneau détail d'une suggestion : contenu, étoiles XL, Échap et focus", async () => {
      const firstTitle = await cdp.eval<string>(`${cardTitlesExpr}[0]`);
      await cdp.eval(`[...document.querySelectorAll("article.suggestion-card button[aria-label^='Voir la fiche de ']")][0].click()`);
      assert(await cdp.waitFor(`document.querySelector('[role="dialog"][aria-modal="true"]')`, 4000), "Panneau non ouvert.");
      const info = await cdp.eval<any>(`(() => {
        const d = document.querySelector('[role="dialog"][aria-modal="true"]');
        const t = d?.innerText ?? "";
        return {
          text: t,
          title: document.querySelector("#detail-titre")?.textContent?.trim() ?? "",
          picker: d?.querySelector('.star-picker[data-size="xl"]') ? d.querySelectorAll('.star-picker[data-size="xl"] [data-star-box]').length : 0,
          overflowBody: document.body.style.overflow,
        };
      })()`);
      assert(info.title === firstTitle, `Titre du panneau : ${info.title}`);
      for (const needle of ["Fiche film", "% de correspondance", "Note TMDB", "Synopsis", "Disponible en France", "Pays de production", "Voir sur TMDB", "Voir sur Letterboxd", "Fermer"]) {
        assert(info.text.includes(needle), `Texte absent du panneau : ${needle}`);
      }
      assert(info.picker === 5, `5 étoiles XL attendues, vu ${info.picker}`);
      assert(info.overflowBody === "hidden", "Défilement de la page non bloqué.");
      const wlTmdbId = dbFilmSuggestions.find((s) => s.title === firstTitle)?.tmdbId;
      assert(info.text.includes("Ajouter à ma watchlist"), "Bouton « Ajouter à ma watchlist » absent du panneau.");
      assert(await cdp.clickText('[role="dialog"] button', "Ajouter à ma watchlist"), "Clic watchlist impossible dans le panneau.");
      await waitDb(() => prisma.watchlistItem.count({ where: { ownerId: "u_acc_e2e", tmdbId: wlTmdbId } }), (n: number) => n === 1, "titre ajouté à la watchlist depuis le panneau");
      assert(await cdp.waitFor(`document.querySelector('[role="dialog"]')?.innerText.includes("Retirer de ma watchlist") ?? false`, 4000), "Bouton watchlist non mis à jour dans le panneau.");
      assert(await cdp.clickText('[role="dialog"] button', "Retirer de ma watchlist"), "Clic retrait watchlist impossible dans le panneau.");
      await waitDb(() => prisma.watchlistItem.count({ where: { ownerId: "u_acc_e2e", tmdbId: wlTmdbId } }), (n: number) => n === 0, "titre retiré de la watchlist depuis le panneau");
      assert(await cdp.waitFor(`document.querySelector('[role="dialog"]')?.innerText.includes("Ajouter à ma watchlist") ?? false`, 4000), "Bouton watchlist non revenu à « Ajouter ».");
      await cdp.key("Escape");
      assert(await cdp.waitFor(`!document.querySelector('[role="dialog"]')`, 3000), "Échap ne ferme pas le panneau.");
      assert(await cdp.waitFor(`document.body.style.overflow !== "hidden"`, 2000), "Défilement non rétabli.");
      const focused = await cdp.eval<string>(`document.activeElement?.getAttribute("aria-label") ?? ""`);
      assert(focused === `Voir la fiche de ${firstTitle}`, `Focus non rendu au déclencheur : ${focused}`);
      return firstTitle;
    });

    let excludedTitle = "";
    await testCase("PC-20", "Exclure un titre : annuler, confirmer, retrouver dans Exclus, enlever", async () => {
      excludedTitle = await cdp.eval<string>(`${cardTitlesExpr}[0]`);
      const exclBtn = `document.querySelector('article.suggestion-card button[aria-label="Exclure ${excludedTitle.replace(/"/g, '\\"')} des propositions"]')`;
      assert(await cdp.eval<boolean>(`(() => { const b = ${exclBtn}; if (!b) return false; b.click(); return true; })()`), "Bouton Exclure absent.");
      assert(await cdp.waitFor(`document.querySelector('[role="dialog"][aria-labelledby="exclude-titre"]')`, 3000), "Confirmation d'exclusion absente.");
      const heading = await cdp.text("#exclude-titre");
      assert(heading.includes(`Exclure « ${excludedTitle} » ?`), `Titre de confirmation : ${heading}`);
      assert(await cdp.clickText('[role="dialog"] button', "Annuler"), "Bouton Annuler absent.");
      assert(await cdp.waitFor(`!document.querySelector('[role="dialog"][aria-labelledby="exclude-titre"]')`, 3000), "Annuler ne ferme pas.");
      assert((await cdp.eval<string[]>(cardTitlesExpr)).includes(excludedTitle), "Le titre a disparu après Annuler.");
      assert(await cdp.eval<boolean>(`(() => { const b = ${exclBtn}; if (!b) return false; b.click(); return true; })()`), "Bouton Exclure absent (2e essai).");
      assert(await cdp.waitFor(`document.querySelector('[role="dialog"][aria-labelledby="exclude-titre"]')`, 3000), "Confirmation absente (2e essai).");
      assert(await cdp.eval<boolean>(`(() => { const d = document.querySelector('[role="dialog"][aria-labelledby="exclude-titre"]'); const b = [...d.querySelectorAll("button")].find((x) => (x.textContent ?? "").trim() === "Exclure"); if (!b) return false; b.click(); return true; })()`), "Bouton Exclure (confirmation) absent.");
      assert(await cdp.waitFor(`document.body.innerText.includes("« ${excludedTitle} » exclu des propositions.")`, 6000), "Message d'exclusion absent.");
      assert(await cdp.waitFor(`!${cardTitlesExpr}.includes(${JSON.stringify(excludedTitle)})`, 4000), "Carte encore affichée après exclusion.");
      const excludedRow = dbFilmSuggestions.find((s) => s.title === excludedTitle);
      await waitDb(() => prisma.excludedTitle.count({ where: { ownerId: "u_acc_e2e", tmdbId: excludedRow.tmdbId } }), (n: number) => n === 1, "exclusion enregistrée");
      assert(await cdp.clickText('[role="status"] a', "Voir les titres exclus"), "Lien « Voir les titres exclus » absent.");
      assert(await cdp.waitFor(`location.pathname === "/exclues"`, 6000), "Navigation vers /exclues absente.");
      assert(await cdp.waitFor(`document.querySelector("main h1")?.textContent?.trim() === "Titres exclus."`, 8000), "Titre /exclues absent.");
      const exclText = await cdp.text("main");
      assert(exclText.includes("1 film exclu"), "Compteur « 1 film exclu » absent.");
      assert(exclText.includes(excludedTitle), "Titre exclu absent de la liste.");
      assert(await cdp.clickText("button", "Enlever des exclus"), "Bouton Enlever absent.");
      assert(await cdp.waitFor(`document.body.innerText.includes("« ${excludedTitle} » n'est plus exclu")`, 6000), "Message de retrait absent.");
      assert(await cdp.waitFor(`document.body.innerText.includes("Aucun film exclu pour l'instant.")`, 4000), "État vide des exclus absent.");
      await waitDb(() => prisma.excludedTitle.count({ where: { ownerId: "u_acc_e2e" } }), (n: number) => n === 0, "exclusion retirée");
      await cdp.goto("/films", `document.querySelectorAll("article.suggestion-card").length > 0`, 60000);
      const backTitles = await cdp.eval<string[]>(cardTitlesExpr);
      if (!backTitles.includes(excludedTitle)) {
        const dbg = await prisma.suggestion.findMany({
          where: { profileId: "e2e-film", title: excludedTitle },
          select: { tmdbId: true, score: true, inWatchlist: true },
        });
        const prefsDbg = await prisma.prefs.findUnique({ where: { id: "u_acc_e2e" }, select: { mode: true, platforms: true, includeWatchlist: true } });
        const exclDbg = await prisma.excludedTitle.count({ where: { ownerId: "u_acc_e2e" } });
        const cacheKeys = await prisma.tmdbCache.findMany({ where: { key: { startsWith: "profile-scores:" } }, select: { key: true, body: true } });
        const html = await fetch(`${BASE}/films`, { headers: { Cookie: `regie_session=${SESSION_TOKEN}` } })
          .then((r) => r.text())
          .catch((e) => String(e));
        const htmlHas = html.includes(excludedTitle);
        const htmlHead = html.slice(0, 300).replace(/\s+/g, " ");
        throw new Error(`Le titre « ${excludedTitle} » n'est pas revenu (${backTitles.length} cartes : ${backTitles.slice(0, 3).join(", ")}; db ${JSON.stringify({ dbg, prefsDbg, exclDbg, cacheKeys: cacheKeys.map((c: any) => ({ key: c.key, body: c.body.slice(0, 120) })), htmlHas, htmlHead })}).`);
      }
      return excludedTitle;
    });

    await testCase("PC-21", "Filtre genre : clic sur Drame, page /films/genre/drame", async () => {
      const genreDetails = `[...document.querySelectorAll("details.collapsible")].find((d) => (d.querySelector("summary")?.textContent ?? "").trim() === "Genre")`;
      assert(await cdp.eval<boolean>(`(() => { const d = ${genreDetails}; if (!d) return false; d.querySelector("summary").click(); return true; })()`), "Filtre Genre absent.");
      assert(await cdp.eval<boolean>(`(() => { const d = ${genreDetails}; const a = [...d.querySelectorAll("a")].find((x) => (x.textContent ?? "").trim() === "Drame"); if (!a) return false; a.click(); return true; })()`), "Lien Drame absent.");
      assert(await cdp.waitFor(`location.pathname === "/films/genre/drame"`, 10000), "Navigation vers /films/genre/drame absente.");
      assert(await cdp.waitFor(`document.querySelector("main h1")?.textContent?.trim() === "Drame"`, 120000), "Titre de la page genre absent.");
      const info = await cdp.eval<any>(`({ text: document.querySelector("main")?.innerText ?? "", overflow: document.documentElement.scrollWidth > window.innerWidth, sorts: document.querySelectorAll('nav[aria-label="Trier"] a').length })`);
      assert(/titre(?:s)? recommand[ée]s? pour toi/.test(info.text), "Phrase de nombre de titres absente.");
      assert(info.sorts === 4, `4 tris attendus, vu ${info.sorts}`);
      assert(!info.overflow, "Débordement horizontal.");
      const count = await cdp.eval<number>(`document.querySelectorAll("article.suggestion-card").length`);
      return `${count} titre(s) sur la page Drame`;
    });

    await testCase("PC-22", "Filtres pays et continent : pays sans continent dans le menu, page /films/continent/asie", async () => {
      await cdp.goto("/films", `document.querySelector("main h1")`, 60000);
      const links = await cdp.eval<any>(`(() => {
        const pays = [...document.querySelectorAll("details.collapsible")].find((d) => (d.querySelector("summary")?.textContent ?? "").trim() === "Pays");
        const continent = [...document.querySelectorAll("details.collapsible")].find((d) => (d.querySelector("summary")?.textContent ?? "").trim() === "Continent");
        const hrefs = (root) => root ? [...root.querySelectorAll("a")].map((a) => a.getAttribute("href")) : [];
        return { pays: hrefs(pays), continents: hrefs(continent) };
      })()`);
      assert(links.pays.includes("/films/pays/coree-du-sud"), "Lien pays Corée du Sud absent.");
      assert(!links.pays.some((h: string) => h?.includes("/continent/")), "Lien continent présent dans le menu pays.");
      assert(links.pays.filter((h: string) => h?.includes("/films/pays/")).length >= 10, "Trop peu de liens pays dans le menu pays.");
      assert(links.continents.includes("/films/continent/asie"), "Lien continent Asie absent.");
      await cdp.goto("/films/continent/asie", `document.querySelector("main h1")`, 120000);
      const h1 = await cdp.text("main h1");
      assert(h1.trim() === "Asie", `Titre continent : ${h1}`);
      const text = await cdp.text("main");
      assert(text.includes("productions : Asie"), "Phrase productions Asie absente.");
      assert(await cdp.noOverflow(), "Débordement horizontal.");
    });

    /* ================================== Vus ================================= */

    await testCase("PC-23", "Vus films : titre, compteur, filtres, 27 cartes", async () => {
      await cdp.goto("/vus?type=film", `document.querySelectorAll("article.suggestion-card").length > 0`);
      const info = await cdp.eval<any>(`(() => ({
        h1: document.querySelector("main h1")?.textContent?.trim() ?? "",
        text: document.querySelector("main")?.innerText ?? "",
        cards: document.querySelectorAll("article.suggestion-card").length,
        sorted: document.querySelector('nav[aria-label="Trier les films vus"] a[aria-current="true"]')?.textContent?.trim() ?? "",
        order: document.querySelector('nav[aria-label="Ordre du tri"] a[aria-current="true"]')?.textContent?.trim() ?? "",
        filters: [...document.querySelectorAll('nav[aria-label="Filtrer les titres vus"] a')].map((a) => ({ text: (a.textContent ?? "").trim(), current: a.getAttribute("aria-current") })),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }))()`);
      assert(info.h1 === "Mes films vus", `Titre : ${info.h1}`);
      assert(info.text.includes("27 films dans ton historique."), `Compteur « 27 films » absent (${info.text.replace(/\n+/g, " | ").slice(0, 200)}).`);
      assert(info.cards === 27, `${info.cards} cartes au lieu de 27.`);
      assert(info.text.includes("Film sans note"), "Titre non noté absent.");
      assert(info.sorted === "Ma note" && info.order === "Décroissant", `Tri par défaut : ${info.sorted} / ${info.order}`);
      assert(info.filters[0].text === "Tous (27)" && info.filters[0].current === "true", "Filtre Tous incorrect.");
      assert(info.filters[1].text === "Non noté (1)", `Filtre non noté : ${info.filters[1].text}`);
      assert(!info.overflow, "Débordement horizontal.");
    });

    await testCase("PC-24", "Vus films : tris Année et Titre, ordre croissant/décroissant", async () => {
      assert(await clickSort("Trier les films vus", "Année"), "Lien Année absent.");
      const byYear = sortVus(filmEntries, "annee", "desc");
      if (!(await cdp.waitFor(`location.search === "?tri=annee"`, 2500))) {
        await cdp.goto("/vus?tri=annee", `document.querySelectorAll("article.suggestion-card").length > 0`, 10000);
      }
      assert(await cdp.waitFor(`location.search === "?tri=annee"`, 6000), `URL tri Année incorrecte (${await cdp.eval<string>("location.search")}).`);
      assert(await cdp.waitFor(`${cardTitlesExpr}[0] === ${JSON.stringify(byYear[0].title)}`, 8000), `1er titre par année : ${await cdp.eval<string>(`${cardTitlesExpr}[0]`)} au lieu de ${byYear[0].title}.`);
      assert(JSON.stringify(await cdp.eval<string[]>(cardTitlesExpr)) === JSON.stringify(byYear.map((e) => e.title)), "Ordre par année incorrect.");
      assert(await clickSort("Trier les films vus", "Titre"), "Lien Titre absent.");
      // L'ordre courant (décroissant) est conservé en changeant de tri.
      const byTitleDesc = sortVus(filmEntries, "titre", "desc");
      if (!(await cdp.waitFor(`location.search === "?tri=titre&ordre=desc"`, 2500))) {
        await cdp.goto("/vus?tri=titre&ordre=desc", `document.querySelectorAll("article.suggestion-card").length > 0`, 10000);
      }
      assert(await cdp.waitFor(`location.search === "?tri=titre&ordre=desc"`, 6000), `URL tri Titre incorrecte (${await cdp.eval<string>("location.search")}).`);
      assert(await cdp.waitFor(`${cardTitlesExpr}[0] === ${JSON.stringify(byTitleDesc[0].title)}`, 8000), "Premier titre alphabétique (décroissant) incorrect.");
      assert(JSON.stringify(await cdp.eval<string[]>(cardTitlesExpr)) === JSON.stringify(byTitleDesc.map((e) => e.title)), "Ordre alphabétique décroissant incorrect.");
      assert((await cdp.text('details summary[aria-label^="Ordre :"]')).includes("Décroissant"), "Libellé décroissant absent.");
      assert(await clickSort("Ordre du tri", "Croissant"), "Choix d'ordre croissant absent.");
      const byTitleAsc = sortVus(filmEntries, "titre", "asc");
      if (!(await cdp.waitFor(`location.search === "?tri=titre"`, 2500))) {
        await cdp.goto("/vus?tri=titre", `document.querySelectorAll("article.suggestion-card").length > 0`, 10000);
      }
      assert(await cdp.waitFor(`location.search === "?tri=titre"`, 6000), `URL ordre croissant (par défaut) incorrecte (${await cdp.eval<string>("location.search")}).`);
      assert(await cdp.waitFor(`${cardTitlesExpr}[0] === ${JSON.stringify(byTitleAsc[0].title)}`, 8000), "Premier titre alphabétique (croissant) incorrect.");
      assert(JSON.stringify(await cdp.eval<string[]>(cardTitlesExpr)) === JSON.stringify(byTitleAsc.map((e) => e.title)), "Ordre alphabétique croissant incorrect.");
      assert((await cdp.text('details summary[aria-label^="Ordre :"]')).includes("Croissant"), "Libellé croissant absent.");
      await cdp.goto("/vus?type=film", `document.querySelectorAll("article.suggestion-card").length > 0`);
      return `${byYear[0].title} / ${byTitleDesc[0].title} / ${byTitleAsc[0].title}`;
    });

    await testCase("PC-25", "Vus films : filtre « Non notés » puis retour à Tous", async () => {
      await cdp.goto("/vus?type=film", `document.querySelectorAll("article.suggestion-card").length > 0`);
      assert(await cdp.clickText('nav[aria-label="Filtrer les titres vus"] a', "Non noté (1)"), "Lien Non noté absent.");
      if (!(await cdp.waitFor(`location.search === "?filtre=non-notes"`, 2500))) {
        await cdp.goto("/vus?filtre=non-notes", `document.querySelectorAll("article.suggestion-card").length === 1`, 10000);
      }
      assert(await cdp.waitFor(`document.querySelectorAll("article.suggestion-card").length === 1`, 6000), "La liste filtrée ne contient pas 1 carte.");
      const titles = await cdp.eval<string[]>(cardTitlesExpr);
      assert(titles[0] === "Film sans note", `Titre filtré : ${titles[0]}`);
      assert((await cdp.text("main")).includes("1 film sans note dans ton historique."), "Phrase du filtre absente.");
      assert(await cdp.clickText('nav[aria-label="Filtrer les titres vus"] a', "Tous (27)"), "Lien Tous absent.");
      if (!(await cdp.waitFor(`document.querySelectorAll("article.suggestion-card").length === 27`, 2500))) {
        await cdp.goto("/vus", `document.querySelectorAll("article.suggestion-card").length === 27`, 10000);
      }
      assert(await cdp.waitFor(`document.querySelectorAll("article.suggestion-card").length === 27`, 6000), "Retour à 27 cartes absent.");
    });

    await testCase("PC-26", "Vus films : noter à la souris (4 étoiles puis 2,5 étoiles)", async () => {
      const pickerExpr = `(() => { const card = [...document.querySelectorAll("article.suggestion-card")].find((a) => a.querySelector('a[aria-label="Voir la fiche de Film sans note"]')); return card?.querySelector(".star-picker") ?? null; })()`;
      const idle = `![...(${pickerExpr}?.querySelectorAll("button") ?? [])].some((b) => b.disabled)`;
      assert(await cdp.waitFor(idle, 6000), "Étoiles de la carte encore occupées.");
      const p4 = await starPointStable(pickerExpr, 3, "right");
      await cdp.mouseClick(p4.x, p4.y);
      await waitDb(() => prisma.entry.findUnique({ where: { profileId_tmdbId: { profileId: "e2e-film", tmdbId: 900099 } }, select: { rating: true } }), (e: any) => e?.rating === 8, "note 8/10 (4 étoiles)");
      await resetDirty("film");
      assert(await cdp.waitFor(`JSON.stringify([...(${pickerExpr}?.querySelectorAll("button") ?? [])].map((b) => b.getAttribute("aria-pressed"))) === '["true","true","true","true","false"]'`, 4000), "Étoiles non mises à jour à 4.");
      assert(await cdp.waitFor(idle, 6000), "Étoiles de la carte encore occupées (2e note).");
      const p25 = await starPointStable(pickerExpr, 2, "left");
      await cdp.mouseClick(p25.x, p25.y);
      await waitDb(() => prisma.entry.findUnique({ where: { profileId_tmdbId: { profileId: "e2e-film", tmdbId: 900099 } }, select: { rating: true } }), (e: any) => e?.rating === 5, "note 5/10 (2,5 étoiles)");
      await resetDirty("film");
      assert(await cdp.waitFor(`JSON.stringify([...(${pickerExpr}?.querySelectorAll("button") ?? [])].map((b) => b.getAttribute("aria-pressed"))) === '["true","true","false","false","false"]'`, 4000), "Étoiles non mises à jour à 2,5.");
      await cdp.goto("/vus?type=film", `document.querySelectorAll("article.suggestion-card").length > 0`);
    });

    await testCase("PC-27", "Vus films : retirer un film des vus (confirmation puis suppression)", async () => {
      const eyeExpr = `document.querySelector('button[aria-label="Retirer Film sans note de mes films vus"]')`;
      assert(await cdp.eval<boolean>(`Boolean(${eyeExpr})`), "Bouton œil absent.");
      cdp.dialogAccept = true;
      await cdp.eval(`(() => { const b = ${eyeExpr}; b.scrollIntoView({ block: "center" }); b.click(); })()`);
      assert(await cdp.waitFor(`!${cardTitlesExpr}.includes("Film sans note")`, 6000), "Carte non retirée après confirmation.");
      assert(cdp.lastDialog?.includes("Retirer « Film sans note » de tes films vus ? Sa note sera aussi supprimée."), `Message de confirmation : ${cdp.lastDialog}`);
      assert(await cdp.waitFor(`document.body.innerText.includes("26 films dans ton historique.")`, 12000), `Compteur 26 absent (${(await cdp.text("main")).replace(/\n+/g, " | ").slice(0, 240)}).`);
      assert(await cdp.waitFor(`document.body.innerText.includes("Non noté (0)")`, 8000), "Compteur non noté à 0 absent.");
      await waitDb(() => prisma.entry.count({ where: { profileId: "e2e-film" } }), (n: number) => n === 26, "26 entrées");
      await resetDirty("film");
      await cdp.goto("/vus?type=film", `document.querySelectorAll("article.suggestion-card").length > 0`);
      assert(!(await cdp.eval<string[]>(cardTitlesExpr)).includes("Film sans note"), "Le film est revenu après rechargement.");
    });

    /* ================================= Noter ================================ */

    await testCase("PC-28", "Noter films : recherche trop courte, derniers films vus, état des propositions", async () => {
      await cdp.goto("/notes?type=film", `document.querySelector('h1')`, 150000);
      const heading = await cdp.waitFor(`!![...document.querySelectorAll("section[aria-label='Propositions'] h2")]`, 150000);
      assert(heading, "Section Propositions non chargée.");
      const info = await cdp.eval<any>(`(() => ({
        h1: document.querySelector("main h1")?.textContent?.trim() ?? "",
        text: document.querySelector("main")?.innerText ?? "",
        input: Boolean(document.querySelector('input[aria-label="Chercher un film"]')),
        recent: [...document.querySelectorAll("h2")].map((h) => (h.textContent ?? "").trim()).find((t) => t.startsWith("Derniers films vus")) ?? "",
        link: [...document.querySelectorAll("main a")].map((a) => (a.textContent ?? "").trim()).find((t) => t.startsWith("Voir tous mes films vus")) ?? "",
        refresh: Boolean([...document.querySelectorAll("button")].find((b) => (b.textContent ?? "").trim() === "Actualiser les propositions")),
        suggestionH2: document.querySelector("section[aria-label='Propositions'] h2")?.textContent?.trim() ?? "",
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }))()`);
      assert(info.h1 === "Note ce que tu as vu.", `Titre : ${info.h1}`);
      assert(info.text.includes("Propositions films"), "Libellé « Propositions films » absent.");
      assert(info.input, "Champ de recherche absent.");
      assert(info.recent === "Derniers films vus (5)", `Titre des derniers films : ${info.recent}`);
      assert(info.link === "Voir tous mes films vus (26)", `Lien des vus : ${info.link}`);
      assert(info.refresh, "Bouton « Actualiser les propositions » absent.");
      assert(info.suggestionH2 === "Films selon ton activité récente" || info.suggestionH2 === "Tes propositions arrivent", `Titre des propositions : ${info.suggestionH2}`);
      assert(!info.overflow, "Débordement horizontal.");
      await cdp.setInput('input[aria-label="Chercher un film"]', "a");
      assert(await cdp.clickText("form button[type=submit]", "Chercher"), "Bouton Chercher absent.");
      assert(await cdp.waitFor(`[...document.querySelectorAll('[role="alert"]')].some((e) => e.textContent.includes("Tape au moins deux lettres"))`, 4000), "Erreur de recherche courte absente.");
      return info.suggestionH2;
    });

    await testCase("PC-29", "Changement d'onglet : écran de chargement « Chargement des films vus… »", async () => {
      await cdp.goto("/notes?type=film", `document.querySelector('main h1')`, 150000);
      await cdp.waitHydrated(15000);
      // Retarde les requêtes RSC du routeur Next pour observer l'écran de chargement.
      const slowRsc = `(() => {
        if (window.__rscSlow) return true;
        window.__rscSlow = true;
        const original = window.fetch.bind(window);
        window.fetch = async (input, init) => {
          const url = typeof input === "string" ? input : (input && input.url) || "";
          if (url.includes("_rsc=")) await new Promise((r) => setTimeout(r, 2500));
          return original(input, init);
        };
        return true;
      })()`;
      await cdp.eval(slowRsc);
      let seen: string | null = null;
      let skeleton = false;
      assert(await cdp.clickText('nav[aria-label="Espace films"] a', "Mes films"), "Lien Mes films absent de la navigation.");
      const end = Date.now() + 6000;
      while (Date.now() < end) {
        const status = await cdp.eval<string | null>(`document.querySelector('main[aria-busy="true"] [role="status"]')?.textContent?.trim() ?? null`).catch(() => null);
        if (status?.includes("Chargement des films vus")) {
          seen = status;
          skeleton = await cdp.eval<boolean>(`Boolean(document.querySelector('main[aria-busy="true"] .animate-pulse'))`).catch(() => false);
          break;
        }
        await Bun.sleep(40);
      }
      assert(seen, "Écran de chargement non vu pendant la navigation.");
      assert(await cdp.waitFor(`location.pathname === "/vus" && document.querySelector("main h1")?.textContent?.trim() === "Mes films vus"`, 30000), "La page Vus n'est pas arrivée après le chargement.");
      // Watchlist : même écran de chargement quand on ouvre l'onglet Watchlist.
      let wlSeen: string | null = null;
      assert(await cdp.clickText('nav[aria-label="Espace films"] a', "Watchlist"), "Lien Watchlist absent de la navigation.");
      const wlEnd = Date.now() + 6000;
      while (Date.now() < wlEnd) {
        const status = await cdp.eval<string | null>(`document.querySelector('main[aria-busy="true"] [role="status"]')?.textContent?.trim() ?? null`).catch(() => null);
        if (status?.includes("Chargement des films de ta watchlist")) {
          wlSeen = status;
          break;
        }
        await Bun.sleep(40);
      }
      assert(wlSeen, "Écran de chargement de la watchlist non vu pendant la navigation.");
      assert(await cdp.waitFor(`location.pathname === "/watchlist" && document.querySelector("main h1")?.textContent?.trim() === "Ma watchlist."`, 30000), "La page Watchlist n'est pas arrivée après le chargement.");
      return `${seen}${skeleton ? " + squelette" : ""} ; watchlist : ${wlSeen}`;
    });

    /* =============================== Par genre ============================== */

    await testCase("PC-30", "Par genre films : deux genres, tous les genres, genre évité enregistré, réduire/modifier", async () => {
      await cdp.goto("/sans-compte?type=film", `document.querySelector('main form input[type="range"]')`, 60000);
      const first = await cdp.eval<any>(`(() => ({
        h1: document.querySelector("main h1")?.textContent?.trim() ?? "",
        ranges: document.querySelectorAll('main form input[type="range"]').length,
        text: document.querySelector("main")?.innerText ?? "",
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }))()`);
      assert(first.h1 === "Choisis tes genres.", `Titre : ${first.h1}`);
      assert(first.ranges === 2, `${first.ranges} curseurs au départ au lieu de 2.`);
      assert(!first.overflow, "Débordement horizontal.");
      const allLabel = await cdp.eval<string>(`[...document.querySelectorAll("button")].map((b) => (b.textContent ?? "").trim()).find((t) => t.startsWith("Afficher tous les genres")) ?? ""`);
      assert(allLabel, "Bouton « Afficher tous les genres » absent.");
      const total = Number(/\((\d+)\)/.exec(allLabel)?.[1] ?? "0");
      assert(total > 2, `Nombre de genres inattendu : ${total}`);
      assert(await cdp.clickText("button", "Afficher tous les genres", true), "Clic sur Afficher tous les genres impossible.");
      assert(await cdp.waitFor(`document.querySelectorAll('main form input[type="range"]').length === ${total}`, 3000), "Tous les genres non affichés.");
      assert(await cdp.setValue(`document.querySelector('input[aria-label="Note pour Drame sur 10"]')`, "2"), "Curseur Drame introuvable.");
      assert(await cdp.waitFor(`document.querySelector('input[aria-label="Note pour Drame sur 10"]')?.value === "2" && document.body.innerText.includes("Tout remettre à neutre")`, 3000), "Genre Drame non réglé à 2.");
      assert(await cdp.clickText("form button[type=submit]", "Voir les films par genre"), "Bouton de validation absent.");
      assert(await cdp.waitFor(`document.body.innerText.includes("Monte au moins un genre au-dessus de 5 (Neutre) pour voir des propositions.")`, 10000), "Message « aucun genre aimé » absent.");
      assert(await cdp.waitFor(`document.querySelector('input[aria-label="Note pour Drame sur 10"]')?.value === "2"`, 5000), "Note du genre non conservée.");
      await waitDb(() => prisma.prefs.findUnique({ where: { id: "u_acc_e2e" }, select: { filmUsername: true } }), (p: any) => JSON.parse(p?.filmUsername ?? "{}").drame === 2, "genre enregistré");
      assert(await cdp.clickText("button", "Réduire"), "Bouton Réduire absent.");
      assert(await cdp.waitFor(`document.body.innerText.includes("Tes genres sur 10") && document.body.innerText.includes("0 genre aimé, 1 évité — enregistré.")`, 3000), `Résumé replié absent (${(await cdp.text("main")).replace(/\n+/g, " | ").slice(0, 260)}).`);
      assert(await cdp.clickText("button", "Modifier mes genres"), "Bouton Modifier mes genres absent.");
      assert(await cdp.waitFor(`document.querySelectorAll('main form input[type="range"]').length >= 2`, 3000), "Formulaire non rouvert.");
      return `${total} genres disponibles`;
    });

    await testCase("PC-31", "Exclus films : état vide", async () => {
      await cdp.goto("/exclues?type=film", `document.querySelector("main h1")`);
      const text = await cdp.text("main");
      assert(text.includes("Titres exclus."), "Titre absent.");
      assert(text.includes("0 film exclu"), "Compteur 0 absent.");
      assert(text.includes("Aucun film exclu pour l'instant."), "État vide absent.");
    });

    /* ============================ Fiche titre ============================== */

    await testCase("PC-32", "Fiche film : en-tête, note, analyse, repères et liens", async () => {
      await cdp.goto("/films/900001", `document.querySelector("main h1")`, 90000);
      await cdp.waitFor(`!!document.querySelector("header .star-picker")`, 30000);
      const info = await cdp.eval<any>(`(() => {
        const main = document.querySelector("main");
        const header = main?.querySelector("header");
        const status = header?.querySelector(".star-picker + span")?.textContent?.trim() ?? header?.querySelector(".star-picker")?.parentElement?.innerText ?? "";
        const facts = [...main.querySelectorAll('section[aria-labelledby="reperes"] dl > div')].map((row) => [(row.querySelector("dt")?.textContent ?? "").trim(), (row.querySelector("dd")?.textContent ?? "").trim()]);
        return {
          h1: main?.querySelector("h1")?.textContent?.trim() ?? "",
          headerText: header?.innerText ?? "",
          status,
          picker: header?.querySelector('.star-picker[data-size="lg"]') ? [...header.querySelectorAll('.star-picker [data-star-box]')].length : 0,
          pressed: [...(header?.querySelectorAll(".star-picker button") ?? [])].map((b) => b.getAttribute("aria-pressed")),
          toggle: { pressed: header?.querySelector("button.seen-toggle")?.getAttribute("aria-pressed"), label: (header?.querySelector("button.seen-toggle")?.textContent ?? "").trim(), aria: header?.querySelector("button.seen-toggle")?.getAttribute("aria-label") },
          text: main?.innerText ?? "",
          analytics: main?.querySelector('section[aria-labelledby="analyse"]')?.innerText ?? "",
          facts,
          tmdbLink: [...main.querySelectorAll("a")].find((a) => (a.textContent ?? "").includes("Voir sur TMDB"))?.getAttribute("href") ?? "",
          seriesGraph: [...main.querySelectorAll("a")].some((a) => (a.textContent ?? "").includes("Series Graph")),
          back: Boolean([...main.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes("Retour"))),
          overflow: document.documentElement.scrollWidth > window.innerWidth,
        };
      })()`);
      assert(info.h1 === "Parasite", `Titre : ${info.h1} (page ${await cdp.eval<string>("location.pathname")} : ${(await cdp.text("main")).replace(/\n+/g, " | ").slice(0, 160)}).`);
      assert(info.headerText.includes("Ma note"), "Libellé « Ma note » absent de l'en-tête.");
      assert(info.headerText.includes("2019") && info.headerText.includes("Corée du Sud") && info.headerText.includes("Thriller"), "Ligne d'informations incomplète.");
      assert(info.headerText.includes("Bong Joon-ho"), "Réalisateur absent.");
      assert(info.status.includes("10/10"), `Note affichée : ${info.status}`);
      assert(info.picker === 5 && info.pressed.every((p: string) => p === "true"), "Étoiles de la fiche incorrectes.");
      assert(info.toggle.pressed === "true" && info.toggle.aria === "Retirer ce film de tes vus", `Bouton Vu : ${JSON.stringify(info.toggle)}`);
      for (const needle of ["Résumé", "Où regarder en France", "Images", "Analyse", "Repères"]) {
        assert(info.text.includes(needle), `Section absente : ${needle}`);
      }
      assert(info.analytics.includes("Tu lui as mis 10/10."), "Analyse : note personnelle absente.");
      assert(info.analytics.includes("Ta moyenne est de"), "Analyse : moyenne absente.");
      const factMap = new Map<string, string>(info.facts);
      assert(factMap.get("Année") === "2019", `Fait Année : ${factMap.get("Année")}`);
      assert(factMap.get("Pays") === "Corée du Sud", `Fait Pays : ${factMap.get("Pays")}`);
      assert(factMap.get("Réalisation") === "Bong Joon-ho", `Fait Réalisation : ${factMap.get("Réalisation")}`);
      assert(factMap.get("Ta note") === "10/10", `Fait Ta note : ${factMap.get("Ta note")}`);
      assert(info.tmdbLink.includes("themoviedb.org/movie/900001"), `Lien TMDB : ${info.tmdbLink}`);
      assert(!info.seriesGraph, "Lien Series Graph présent sur un film.");
      assert(info.back, "Bouton Retour absent.");
      assert(!info.overflow, "Débordement horizontal.");
      assert(await cdp.clickText("header button", "Ajouter à ma watchlist"), "Bouton watchlist absent de la fiche.");
      await waitDb(() => prisma.watchlistItem.count({ where: { ownerId: "u_acc_e2e", tmdbId: 900001 } }), (n: number) => n === 1, "titre ajouté à la watchlist depuis la fiche");
      assert(await cdp.waitFor(`[...document.querySelectorAll("header button")].some((b) => (b.textContent ?? "").trim() === "Retirer de ma watchlist")`, 4000), "Bouton watchlist non mis à jour sur la fiche.");
      await cdp.goto("/watchlist", `document.querySelector("main h1")`, 30000);
      const wlText = await cdp.text("main");
      assert(wlText.includes("Ma watchlist."), "Titre watchlist absent.");
      assert(wlText.includes("1 film à voir plus tard."), `Compteur watchlist : ${wlText.replace(/\n+/g, " | ").slice(0, 200)}`);
      assert(wlText.includes("Parasite"), "Film absent de la watchlist.");
      // Films et séries restent séparés : un titre série n'apparaît que dans l'onglet Séries.
      const addTv = await cdp.eval<number>(`fetch("/api/watchlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "add", kind: "tv", tmdbId: 900101, title: "Série watchlist test", year: 2022 }) }).then((r) => r.status)`);
      assert(Number(addTv) === 200, `Ajout série à la watchlist : ${addTv}`);
      await cdp.goto("/watchlist", `document.querySelector("main h1")`, 30000);
      const filmList = await cdp.text("main");
      assert(filmList.includes("1 film à voir plus tard.") && filmList.includes("Parasite"), `Onglet Films : ${filmList.replace(/\n+/g, " | ").slice(0, 200)}`);
      assert(!filmList.includes("Série watchlist test"), "Une série apparaît dans l'onglet Films.");
      // Le choix Films/Séries est la pastille fixée en bas de l'écran, et la watchlist films a les couleurs de l'espace films.
      assert(await cdp.waitFor(`document.documentElement.dataset.space === "film"`, 4000), "Thème films absent sur la watchlist films.");
      const filmTheme = await cdp.eval<any>(`(() => { const r = document.querySelector('nav[aria-label="Choisir le type de la watchlist"]')?.getBoundingClientRect(); return { bottom: r ? Math.round(window.innerHeight - r.bottom) : -1, bg: getComputedStyle(document.body).backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue("--color-accent").trim() }; })()`);
      assert(filmTheme.bottom >= 0 && filmTheme.bottom <= 40, `Choix Films/Séries pas en bas : ${filmTheme.bottom}px du bas.`);
      assert(filmTheme.accent === "#4fc9c4", `Couleur accent films : ${filmTheme.accent}`);
      // Attend l'hydratation de l'onglet avant de ralentir le réseau (sinon le clic fait un rechargement complet).
      assert(await cdp.waitFor(`(() => { const a = [...document.querySelectorAll('nav[aria-label="Choisir le type de la watchlist"] a')].find((e) => (e.textContent ?? "").trim() === "Séries"); return !!a && Object.keys(a).some((k) => k.startsWith("__reactProps$")); })()`, 60000), "Onglet Séries non hydraté.");
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 5000, downloadThroughput: -1, uploadThroughput: -1 });
      let tabSeen: string | null = null;
      try {
        assert(await cdp.clickText('nav[aria-label="Choisir le type de la watchlist"] a', "Séries"), "Onglet Séries absent.");
        const end = Date.now() + 12000;
        while (Date.now() < end) {
          const status = await cdp.eval<string | null>(`document.querySelector('main[aria-busy="true"] [role="status"]')?.textContent?.trim() ?? null`).catch(() => null);
          if (status?.includes("Chargement des séries de ta watchlist")) {
            tabSeen = status;
            break;
          }
          await Bun.sleep(50);
        }
      } finally {
        await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      }
      assert(tabSeen, "Écran de chargement non vu au passage à l'onglet Séries.");
      assert(await cdp.waitFor(`location.pathname === "/watchlist/series" && document.querySelector("main")?.innerText.includes("1 série à voir plus tard.")`, 30000), "Onglet Séries non chargé.");
      const tvList = await cdp.text("main");
      assert(tvList.includes("Série watchlist test"), "Série absente de l'onglet Séries.");
      assert(!tvList.includes("Parasite"), "Un film apparaît dans l'onglet Séries.");
      // La watchlist séries a les couleurs de l'espace séries, avec le choix toujours en bas.
      assert(await cdp.waitFor(`document.documentElement.dataset.space === "tv"`, 4000), "Thème séries absent sur la watchlist séries.");
      const tvTheme = await cdp.eval<any>(`(() => { const r = document.querySelector('nav[aria-label="Choisir le type de la watchlist"]')?.getBoundingClientRect(); return { bottom: r ? Math.round(window.innerHeight - r.bottom) : -1, bg: getComputedStyle(document.body).backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue("--color-accent").trim() }; })()`);
      assert(tvTheme.accent === "#ff4fae" && tvTheme.bg !== filmTheme.bg, `Couleurs séries attendues : ${tvTheme.bg}/${tvTheme.accent} (films : ${filmTheme.bg}/${filmTheme.accent}).`);
      assert(tvTheme.bottom >= 0 && tvTheme.bottom <= 40, `Choix Films/Séries pas en bas côté séries : ${tvTheme.bottom}px du bas.`);
      // En espace séries, l'entrée Watchlist du menu du profil mène à la page des séries.
      await cdp.eval(`document.querySelector('header button[aria-haspopup="menu"]').click()`);
      assert(await cdp.waitFor(`!!document.querySelector('[role="menu"]')`, 4000), "Menu du profil non ouvert en espace séries.");
      const seriesMenuHref = await cdp.eval<string | null>(`[...document.querySelectorAll('[role="menu"] [role="menuitem"]')].find((e) => (e.textContent ?? "").trim() === "Watchlist")?.getAttribute("href") ?? null`);
      assert(seriesMenuHref === "/watchlist/series", `Lien Watchlist en espace séries : ${seriesMenuHref}`);
      await cdp.key("Escape");
      assert(await cdp.waitFor(`!document.querySelector('[role="menu"]')`, 3000), "Échap ne ferme pas le menu.");
      // Un ancien lien /watchlist?type=tv mène aussi à l'onglet Séries.
      await cdp.send("Page.navigate", { url: BASE + "/watchlist?type=tv" });
      assert(await cdp.waitFor(`location.pathname === "/watchlist/series" && document.querySelector("main h1")?.textContent?.trim() === "Ma watchlist."`, 30000), `Redirection ?type=tv : ${await cdp.eval<string>("location.pathname")}`);
      await cdp.waitHydrated(20000);
      await cdp.goto("/watchlist", `document.querySelector("main h1")`, 30000);
      assert(await cdp.clickText("button", "Retirer de ma watchlist"), "Bouton retrait watchlist absent.");
      await waitDb(() => prisma.watchlistItem.count({ where: { ownerId: "u_acc_e2e", tmdbId: 900001 } }), (n: number) => n === 0, "titre retiré depuis la watchlist");
      assert(await cdp.waitFor(`document.body.innerText.includes("Aucun film dans ta watchlist pour l'instant.")`, 4000), "État vide watchlist absent.");
      await cdp.goto("/watchlist/series", `document.querySelector("main h1")`, 30000);
      assert(await cdp.clickText("button", "Retirer de ma watchlist"), "Bouton retrait watchlist absent côté séries.");
      await waitDb(() => prisma.watchlistItem.count({ where: { ownerId: "u_acc_e2e", tmdbId: 900101 } }), (n: number) => n === 0, "série retirée depuis la watchlist");
      assert(await cdp.waitFor(`document.body.innerText.includes("Aucune série dans ta watchlist pour l'instant.")`, 4000), "État vide watchlist séries absent.");
      await cdp.goto("/films/900001", `document.querySelector("main h1")`, 30000);
      return `verdict analysé, ${info.facts.length} repères, watchlist ajoutée puis retirée`;
    });

    await testCase("PC-33", "Fiche film : note 4★ → 3,5★ → 5★ puis retrait des vus", async () => {
      const statusText = `document.querySelector("header .star-picker")?.parentElement?.querySelector("span.text-xs.tabular-nums")?.textContent?.trim() ?? ""`;
      const pickerExpr = `document.querySelector("header .star-picker")`;
      const ratingRow = () => prisma.entry.findUnique({ where: { profileId_tmdbId: { profileId: "e2e-film", tmdbId: 900001 } }, select: { rating: true } });
      const idle = `![...document.querySelectorAll("header .star-picker button")].some((b) => b.disabled)`;
      let p = await starPointStable(pickerExpr, 3, "right");
      await cdp.mouseClick(p.x, p.y);
      await waitDb(ratingRow, (e: any) => e?.rating === 8, "fiche notée 8/10");
      await resetDirty("film");
      assert(await cdp.waitFor(`${statusText} === "8/10"`, 4000), `Statut après 4★ : ${await cdp.eval<string>(statusText)}`);
      assert(await cdp.waitFor(idle, 6000), "Étoiles de la fiche encore occupées (2e note).");
      p = await starPointStable(pickerExpr, 3, "left");
      await cdp.mouseClick(p.x, p.y);
      await waitDb(ratingRow, (e: any) => e?.rating === 7, "fiche notée 7/10");
      await resetDirty("film");
      assert(await cdp.waitFor(`${statusText} === "7/10"`, 4000), `Statut après 3,5★ : ${await cdp.eval<string>(statusText)}`);
      assert(await cdp.waitFor(idle, 6000), "Étoiles de la fiche encore occupées (3e note).");
      p = await starPointStable(pickerExpr, 4, "right");
      await cdp.mouseClick(p.x, p.y);
      await waitDb(ratingRow, (e: any) => e?.rating === 10, "fiche notée 10/10");
      await resetDirty("film");
      assert(await cdp.waitFor(`${statusText} === "10/10"`, 4000), `Statut après 5★ : ${await cdp.eval<string>(statusText)}`);
      assert(await cdp.waitFor(`(() => { const b = document.querySelector("header button.seen-toggle"); return !!b && !b.disabled; })()`, 6000), "Bouton Vu encore occupé.");
      // Retrait des vus : l'état local change tout de suite, avant le rafraîchissement serveur.
      await cdp.eval(`document.querySelector("header button.seen-toggle").click()`);
      assert(await cdp.waitFor(`document.querySelector("header button.seen-toggle")?.getAttribute("aria-pressed") === "false"`, 1500, 60), "Bouton Vu encore actif.");
      assert(await cdp.waitFor(`${statusText} === "Non vu, non noté"`, 1500, 60), `Statut après retrait : ${await cdp.eval<string>(statusText)}`);
      const aria = await cdp.eval<string>(`document.querySelector("header button.seen-toggle")?.getAttribute("aria-label") ?? ""`);
      assert(aria === "Marquer ce film comme vu sans note", `Libellé du bouton Vu : ${aria}`);
      await waitDb(() => ratingRow(), (e: any) => e === null, "film retiré des vus");
      await resetDirty("film");
      return "8/10 → 7/10 → 10/10 → non vu";
    });

    await testCase("PC-44", "Panneau détail : noter une suggestion puis choisir le jour de visionnage", async () => {
      await cdp.goto("/films", `${cardTitlesExpr}.length > 0`, 30000);
      const title = await cdp.eval<string>(`${cardTitlesExpr}[0]`);
      const row = dbFilmSuggestions.find((s) => s.title === title);
      assert(Boolean(row), `Suggestion ${title} absente de la base de test.`);
      await cdp.eval(`[...document.querySelectorAll("article.suggestion-card button[aria-label^='Voir la fiche de ']")][0].click()`);
      assert(await cdp.waitFor(`!!document.querySelector('[role="dialog"] #detail-titre')`, 4000), "Panneau non ouvert.");
      const dateInput = `document.querySelector('[role="dialog"] input[type="date"][aria-label="Jour de visionnage"]')`;
      assert(!(await cdp.eval<boolean>(`Boolean(${dateInput})`)), "Champ de date affiché avant la note.");
      const pickerExpr = `document.querySelector('[role="dialog"] .star-picker[data-size="xl"]')`;
      const p = await starPointStable(pickerExpr, 3, "right");
      await cdp.mouseClick(p.x, p.y);
      const entryRow = () =>
        prisma.entry.findUnique({ where: { profileId_tmdbId: { profileId: "e2e-film", tmdbId: row.tmdbId } }, select: { rating: true, watchedAt: true } });
      await waitDb(entryRow, (e: any) => e?.rating === 8, "suggestion notée 8/10 depuis le panneau");
      await resetDirty("film");
      assert(await cdp.waitFor(`Boolean(${dateInput})`, 6000), "Champ de date absent après la note.");
      const today = await cdp.eval<string>(`(() => { const d = new Date(); return \`\${d.getFullYear()}-\${String(d.getMonth() + 1).padStart(2, "0")}-\${String(d.getDate()).padStart(2, "0")}\`; })()`);
      assert(await cdp.waitFor(`${dateInput}?.value === ${JSON.stringify(today)}`, 6000), `Date par défaut : ${await cdp.eval<string>(`${dateInput}?.value ?? ""`)}`);
      assert(await cdp.waitFor(`(${dateInput} && !${dateInput}.disabled) ?? false`, 6000), "Champ de date encore occupé.");
      await cdp.eval(`(() => {
        const input = ${dateInput};
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        setter.call(input, "2024-03-15");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      })()`);
      await waitDb(entryRow, (e: any) => e?.watchedAt === "2024-03-15", "jour de visionnage 2024-03-15 enregistré");
      assert(await cdp.waitFor(`${dateInput}?.value === "2024-03-15"`, 4000), `Date affichée : ${await cdp.eval<string>(`${dateInput}?.value ?? ""`)}`);
      // Retire le titre des vus pour laisser l'historique de test comme avant.
      await cdp.eval(`fetch("/api/seen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "film", tmdbId: ${row.tmdbId}, seen: false }) }).then((r) => r.status)`);
      await waitDb(entryRow, (e: any) => e === null, "suggestion retirée des vus après le test");
      await resetDirty("film");
      return `${title} · 4★ · 2024-03-15`;
    });

    /* ================================= Séries =============================== */

    await testCase("PC-34", "Espace séries : recommandations, thème rose, sélecteur d'espace vers Films", async () => {
      await cdp.goto("/series", `document.querySelectorAll("article.suggestion-card").length > 0`, 90000);
      assert(await cdp.waitFor(`document.documentElement.dataset.space === "tv"`, 4000), "Thème série (data-space=tv) absent.");
      const info = await cdp.eval<any>(`(() => ({
        h1: document.querySelector("main h1")?.textContent?.trim() ?? "",
        text: document.querySelector("main")?.innerText ?? "",
        cards: document.querySelectorAll("article.suggestion-card").length,
        switcher: Boolean(document.querySelector('nav[aria-label="Passer de l\\'espace films à l\\'espace séries"]')),
        tvCurrent: [...document.querySelectorAll('nav[aria-label="Passer de l\\'espace films à l\\'espace séries"] a')].find((a) => (a.textContent ?? "").trim() === "Séries")?.getAttribute("aria-current") ?? null,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }))()`);
      assert(info.h1 === "Testeur PC", `Titre : ${info.h1}`);
      assert(info.text.includes("Profil séries"), "Libellé « Profil séries » absent.");
      assert(info.cards === dbTvSuggestions.length, `${info.cards} cartes au lieu de ${dbTvSuggestions.length}.`);
      assert(info.switcher && info.tvCurrent === "page", "Sélecteur d'espace ou onglet Séries actif absent.");
      assert(!info.overflow, "Débordement horizontal.");
      assert(await cdp.clickText('nav[aria-label="Passer de l\'espace films à l\'espace séries"] a', "Films"), "Lien Films du sélecteur absent.");
      assert(await cdp.waitFor(`location.pathname === "/films"`, 8000), "Passage vers /films absent.");
      assert(await cdp.waitFor(`document.documentElement.dataset.space === "film"`, 4000), "Thème film non rétabli.");
      return `${info.cards} suggestions séries`;
    });

    await testCase("PC-35", "Vus séries : titre, compteur et 16 cartes", async () => {
      await cdp.goto("/vus?type=tv", `document.querySelectorAll("article.suggestion-card").length > 0`);
      const info = await cdp.eval<any>(`({ h1: document.querySelector("main h1")?.textContent?.trim() ?? "", text: document.querySelector("main")?.innerText ?? "", cards: document.querySelectorAll("article.suggestion-card").length, overflow: document.documentElement.scrollWidth > window.innerWidth })`);
      assert(info.h1 === "Mes séries vues", `Titre : ${info.h1}`);
      assert(info.text.includes("16 séries dans ton historique."), "Compteur « 16 séries » absent.");
      assert(info.cards === 16, `${info.cards} cartes au lieu de 16.`);
      assert(await cdp.waitFor(`document.documentElement.dataset.space === "tv"`, 4000), "Thème série absent.");
      assert(!info.overflow, "Débordement horizontal.");
    });

    await testCase("PC-36", "Noter séries : page, derniers titres et bouton d'actualisation", async () => {
      await cdp.goto("/notes?type=tv", `document.querySelector("main h1")`, 150000);
      assert(await cdp.waitFor(`!!document.querySelector("section[aria-label='Propositions'] h2")`, 150000), "Section Propositions non chargée.");
      const info = await cdp.eval<any>(`(() => ({
        h1: document.querySelector("main h1")?.textContent?.trim() ?? "",
        text: document.querySelector("main")?.innerText ?? "",
        input: Boolean(document.querySelector('input[placeholder^="Titre d"]')),
        recent: [...document.querySelectorAll("h2")].map((h) => (h.textContent ?? "").trim()).find((t) => t.startsWith("Dernières séries vues")) ?? "",
        refresh: Boolean([...document.querySelectorAll("button")].find((b) => (b.textContent ?? "").trim() === "Actualiser les propositions")),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }))()`);
      assert(info.h1 === "Note ce que tu as vu.", `Titre : ${info.h1}`);
      assert(info.text.includes("Propositions séries"), "Libellé « Propositions séries » absent.");
      assert(info.input, "Champ de recherche séries absent.");
      assert(info.recent === "Dernières séries vues (5)", `Titre des dernières séries : ${info.recent}`);
      assert(info.refresh, "Bouton d'actualisation absent.");
      assert(!info.overflow, "Débordement horizontal.");
    });

    await testCase("PC-37", "Exclus séries : état vide", async () => {
      await cdp.goto("/exclues?type=tv", `document.querySelector("main h1")`);
      const text = await cdp.text("main");
      assert(text.includes("Titres exclus."), "Titre absent.");
      assert(text.includes("0 série exclu"), "Compteur 0 absent.");
      assert(text.includes("Aucun série exclu pour l'instant."), "État vide absent.");
    });

    await testCase("PC-38", "Par genre séries : formulaire et espace séries", async () => {
      await cdp.goto("/sans-compte?type=tv", `document.querySelector('main form input[type="range"]')`, 60000);
      const info = await cdp.eval<any>(`({ h1: document.querySelector("main h1")?.textContent?.trim() ?? "", text: document.querySelector("main")?.innerText ?? "", ranges: document.querySelectorAll('main form input[type="range"]').length, overflow: document.documentElement.scrollWidth > window.innerWidth })`);
      assert(info.h1 === "Choisis tes genres.", `Titre : ${info.h1}`);
      assert(info.ranges === 2, `${info.ranges} curseurs au lieu de 2.`);
      assert(!info.overflow, "Débordement horizontal.");
    });

    /* ============================ Communs et fin =========================== */

    await testCase("PC-39", "Bouton « Remonter en haut » visible après défilement, puis masqué", async () => {
      await cdp.goto("/vus?type=tv", `document.querySelectorAll("article.suggestion-card").length > 0`);
      await cdp.eval(`(() => { window.scrollTo(0, 700); window.dispatchEvent(new Event("scroll")); })()`);
      assert(await cdp.waitFor(`document.querySelector('button[aria-label="Remonter en haut de la page"]')?.getAttribute("aria-hidden") === "false"`, 3000), "Bouton retour en haut non visible.");
      await cdp.eval(`document.querySelector('button[aria-label="Remonter en haut de la page"]').click()`);
      assert(await cdp.waitFor(`window.scrollY < 5`, 5000), "La page n'est pas remontée.");
      assert(await cdp.waitFor(`document.querySelector('button[aria-label="Remonter en haut de la page"]')?.getAttribute("aria-hidden") === "true"`, 3000), "Bouton retour en haut toujours visible.");
    });

    await testCase("PC-40", "Pied de page : mentions JustWatch et TMDB", async () => {
      const text = await cdp.text("footer");
      assert(text.includes("Données de streaming : JustWatch."), "Mention JustWatch absente.");
      assert(text.includes("Ce site utilise l'API TMDB mais n'est ni approuvé ni certifié par TMDB."), "Mention TMDB absente.");
      const href = await cdp.eval<string>(`[...document.querySelectorAll("footer a")].find((a) => (a.textContent ?? "").includes("Recommencer une analyse"))?.getAttribute("href") ?? ""`);
      assert(href === "/", `Lien « Recommencer une analyse » : ${href}`);
    });

    await testCase("PC-41", "Déconnexion : retour à l'accueil, en-tête invité, /profil redirigé vers /compte", async () => {
      assert(await cdp.waitFor(`!!document.querySelector('header button[aria-haspopup="menu"]')`, 6000), "Bouton « Mon profil » absent dans l'en-tête.");
      await cdp.eval(`document.querySelector('header button[aria-haspopup="menu"]').click()`);
      assert(await cdp.waitFor(`!!document.querySelector('[role="menu"]')`, 3000), "Menu non ouvert.");
      assert(await cdp.clickText('[role="menuitem"]', "Se déconnecter"), "Action Se déconnecter absente.");
      assert(await cdp.waitFor(`location.pathname === "/"`, 8000), "Pas de retour à l'accueil.");
      assert(await cdp.waitFor(`!!document.querySelector('header a[href="/compte?mode=login"]')`, 5000), "En-tête invité non rétabli.");
      await cdp.send("Page.navigate", { url: BASE + "/profil" });
      assert(await cdp.waitFor(`location.pathname === "/compte" && Boolean(document.querySelector("main h1"))`, 15000), `La page /profil n'a pas redirigé vers /compte (${await cdp.eval<string>("location.pathname")}).`);
    });

    await testCase("PC-42", "Invité : démo Camille, rappel « Sans compte » et fermeture", async () => {
      await cdp.goto("/", `document.querySelector("main h1")`);
      const status = await cdp.eval<number>(`fetch("/api/demo", { method: "POST" }).then((r) => r.status)`);
      assert(status === 200, `API démo : code ${status}`);
      await cdp.goto("/films", `document.querySelector("main h1")`, 60000);
      assert(await cdp.waitFor(`document.querySelectorAll("article.suggestion-card").length > 0`, 60000), "Suggestions de la démo absentes.");
      const h1 = await cdp.text("main h1");
      assert(h1.trim() === "Camille", `Profil de la démo : ${h1}`);
      const aside = await cdp.waitFor(`!!document.querySelector('aside[aria-label="Compte et sauvegarde"]')`, 6000);
      assert(aside, "Rappel « Sans compte » absent.");
      const noteText = await cdp.text('aside[aria-label="Compte et sauvegarde"]');
      assert(noteText.includes("Sans compte") && noteText.includes("Données sauvegardées pour une durée limitée."), "Texte du rappel incomplet.");
      assert(await cdp.clickText('aside[aria-label="Compte et sauvegarde"] button', "×"), "Bouton de fermeture du rappel absent.");
      assert(await cdp.waitFor(`!document.querySelector('aside[aria-label="Compte et sauvegarde"]')`, 3000), "Rappel non fermé.");
      await cdp.goto("/films", `document.querySelectorAll("article.suggestion-card").length > 0`, 60000);
      await Bun.sleep(1200);
      assert(await cdp.eval<boolean>(`!document.querySelector('aside[aria-label="Compte et sauvegarde"]')`), "Le rappel réapparaît après fermeture.");
    });

    await testCase("PC-43", "Invité : démo séries et thème rose", async () => {
      await cdp.goto("/series", `document.querySelector("main h1")`, 60000);
      assert(await cdp.waitFor(`document.querySelectorAll("article.suggestion-card").length > 0`, 60000), "Suggestions séries de la démo absentes.");
      assert((await cdp.text("main h1")).trim() === "Camille", "Profil séries de la démo attendu : Camille.");
      assert(await cdp.waitFor(`document.documentElement.dataset.space === "tv"`, 4000), "Thème série absent.");
      assert(await cdp.noOverflow(), "Débordement horizontal.");
    });
  } finally {
    cdp?.close();
    chrome.kill();
    try {
      Bun.spawnSync({ cmd: ["taskkill", "/PID", String(chrome.pid), "/T", "/F"], stdout: "ignore", stderr: "ignore" });
    } catch {
      // déjà arrêté
    }
    rmSync(profileDir, { recursive: true, force: true });
    void server;
  }
}

/* --------------------------------- Lancement -------------------------------- */

async function main(): Promise<void> {
  console.log("Préparation de la base SQLite de test…");
  for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(DB_FILE + suffix, { force: true });
  rmSync(join(ROOT, DIST_DIR), { recursive: true, force: true });

  // Le client Prisma généré peut être verrouillé (DLL Windows) ou régénéré en Postgres par un
  // autre processus du projet : on vérifie qu'il est bien SQLite, avec plusieurs essais.
  const isSqliteClient = () => {
    try {
      return readFileSync(join(ROOT, "node_modules", ".prisma", "client", "schema.prisma"), "utf8").includes('provider = "sqlite"');
    } catch {
      return false;
    }
  };
  async function ensureSqliteClient() {
    for (let i = 0; i < 10; i++) {
      if (isSqliteClient()) return;
      try {
        run([process.execPath, "x", "prisma", "generate", "--schema", "prisma/schema.prisma"], { DATABASE_URL: DBURL });
      } catch {
        // DLL verrouillée : nouvel essai.
      }
      await Bun.sleep(400);
    }
    if (!isSqliteClient()) throw new Error("Client Prisma SQLite indisponible (régénéré par un autre processus).");
  }
  await ensureSqliteClient();
  run([process.execPath, "x", "prisma", "db", "push", "--schema", "prisma/schema.prisma", "--skip-generate"], { DATABASE_URL: DBURL });
  await ensureSqliteClient();

  process.env.DATABASE_URL = DBURL;
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient({ log: [] });

  // Next réécrit tsconfig.json pour y ajouter son dossier de types : on le restaure à la fin.
  const tsconfigPath = join(ROOT, "tsconfig.json");
  const tsconfigBefore = readFileSync(tsconfigPath, "utf8");

  // Build de production isolé (.next-e2e) : pages stables, sans recompilation ni Fast Refresh.
  console.log("Construction du site de test (next build)…");
  let built = false;
  let buildLog = "";
  for (let attempt = 0; attempt < 3 && !built; attempt++) {
    await ensureSqliteClient();
    try {
      run([process.execPath, "x", "next", "build"], { DATABASE_URL: DBURL, NEXT_TELEMETRY_DISABLED: "1", REGIE_DIST_DIR: DIST_DIR });
      built = true;
    } catch (err) {
      buildLog = err instanceof Error ? err.message : String(err);
      await Bun.sleep(1500);
    }
  }
  if (!built) {
    writeFileSync(tsconfigPath, tsconfigBefore);
    throw new Error("next build a échoué :\n" + buildLog.slice(-2000));
  }

  console.log(`Démarrage du serveur local sur ${BASE}…`);
  const logPath = join(tmpdir(), "regie-e2e-server.log");
  const logFd = openSync(logPath, "w");
  const server = Bun.spawn({
    cmd: [process.execPath, "x", "next", "start", "-H", "127.0.0.1", "-p", String(PORT)],
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: DBURL, NEXT_TELEMETRY_DISABLED: "1", REGIE_DIST_DIR: DIST_DIR },
    stdout: logFd,
    stderr: logFd,
  });

  let ready = false;
  const start = Date.now();
  while (Date.now() - start < 180000) {
    try {
      const res = await fetch(`${BASE}/`);
      if (res.status < 500) {
        ready = true;
        break;
      }
    } catch {
      // serveur en cours de démarrage
    }
    await Bun.sleep(500);
  }
  if (!ready) {
    try {
      Bun.spawnSync({ cmd: ["taskkill", "/PID", String(server.pid), "/T", "/F"], stdout: "ignore", stderr: "ignore" });
    } catch {
      // rien
    }
    const tail = (() => { try { return readFileSync(logPath, "utf8").slice(-1500); } catch { return ""; } })();
    throw new Error("Le serveur local n'a pas démarré.\n" + tail);
  }
  console.log("Serveur prêt. Lancement des cas de test PC…\n");

  try {
    await runScenario(prisma, server);
  } finally {
    await prisma.$disconnect().catch(() => undefined);
    try {
      Bun.spawnSync({ cmd: ["taskkill", "/PID", String(server.pid), "/T", "/F"], stdout: "ignore", stderr: "ignore" });
    } catch {
      // déjà arrêté
    }
    await Bun.sleep(600);
    closeSync(logFd);
    rmSync(join(ROOT, DIST_DIR), { recursive: true, force: true });
    writeFileSync(tsconfigPath, tsconfigBefore);
    for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(DB_FILE + suffix, { force: true });
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  console.log(`\nRésultat : ${passed}/${results.length} cas réussis, ${failed} échec(s).`);
  if (failed > 0) {
    for (const r of results.filter((x) => !x.ok)) console.log(`  ÉCHEC ${r.id} — ${r.name} : ${r.note}`);
  }
  writeFileSync(join(ROOT, "tests", "e2e", "resultats-pc.json"), JSON.stringify(results, null, 2));
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Erreur fatale :", err);
  process.exit(1);
});
