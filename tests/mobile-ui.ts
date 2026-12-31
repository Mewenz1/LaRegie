/**
 * Cas de test d'affichage mobile (et non-régression ordinateur).
 *
 * Prérequis :
 *   1. bun run tests/mobile-db-setup.ts
 *   2. DATABASE_URL="file:./mobile-test.db" bun run dev
 *   3. bun run tests/mobile-ui.ts
 *
 * Variables : MOBILE_TEST_URL (défaut http://127.0.0.1:3000),
 * MOBILE_REAL_TOKEN, MOBILE_DEMO_TOKEN.
 * Les tests sont en lecture seule : aucune note, aucun import, aucune exclusion.
 */
import { chromium, type Browser, type Page } from "playwright-core";

const BASE = (process.env.MOBILE_TEST_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const REAL_TOKEN = process.env.MOBILE_REAL_TOKEN ?? "11111111111111111111111111111111";
const DEMO_TOKEN = process.env.MOBILE_DEMO_TOKEN ?? "22222222222222222222222222222222";

const MOBILE = { width: 390, height: 844 };
const MOBILE_SMALL = { width: 360, height: 800 };
const MOBILE_TINY = { width: 320, height: 568 };
const DESKTOP = { width: 1280, height: 900 };

type Result = { id: string; name: string; ok: boolean; detail?: string };
const results: Result[] = [];
const pageErrors: string[] = [];

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

async function caseRun(id: string, name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ id, name, ok: true });
    console.log(`PASS  ${id}  ${name}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ id, name, ok: false, detail });
    console.log(`FAIL  ${id}  ${name}\n      ${detail}`);
  }
}

async function openContext(browser: Browser, viewport: { width: number; height: number }, token?: string, mobile = true) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
    locale: "fr-FR",
  });
  if (token) await context.addCookies([{ name: "regie_invite", value: token, url: BASE }]);
  // Masque le rappel « Sans compte » fixé en bas à droite, qui recouvrirait les boutons en bas de l'écran.
  await context.addInitScript(() => {
    try {
      window.sessionStorage.setItem("regie:guest-notice-dismissed", "1");
    } catch {
      // stockage indisponible : le rappel s'affichera, sans conséquence pour les tests
    }
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${viewport.width}px ${page.url()} : ${e.message}`));
  return { context, page };
}

async function visit(page: Page, path: string) {
  let response = null;
  try {
    response = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  } catch (err) {
    // En développement, Next.js peut recharger la page (compilation) : un nouvel essai suffit.
    const retryable = err instanceof Error && (err.message.includes("ERR_ABORTED") || err.message.includes("Timeout"));
    if (!retryable) throw err;
    response = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 45000 });
  }
  // Laisse le temps aux scripts de la page de se charger et à React de s'hydrater.
  await page.waitForLoadState("load", { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(700);
  return response;
}

/** Texte brut du contenu principal (sans les majuscules CSS de innerText). */
async function mainText(page: Page) {
  return page.evaluate(() => document.querySelector("main")?.textContent ?? "");
}

async function overflowOf(page: Page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const { scrollWidth, innerWidth } = await overflowOf(page);
  assert(scrollWidth <= innerWidth + 1, `${label} : débordement horizontal (${scrollWidth}px pour ${innerWidth}px)`);
}

type RectInfo = { text: string; left: number; right: number; top: number; bottom: number };

async function visibleRects(page: Page, selector: string): Promise<RectInfo[]> {
  return page.evaluate((sel) => {
    const out: RectInfo[] = [];
    for (const el of Array.from(document.querySelectorAll(sel))) {
      const style = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (style.display === "none" || style.visibility === "hidden" || r.width === 0 || r.height === 0) continue;
      out.push({
        text: (el.textContent ?? "").replace(/\s+/g, " ").trim(),
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
      });
    }
    return out;
  }, selector);
}

function assertOneLine(rects: RectInfo[], label: string, expectedCount: number) {
  assert(rects.length === expectedCount, `${label} : ${rects.length} élément(s) visible(s), ${expectedCount} attendu(s)`);
  const top = Math.min(...rects.map((r) => r.top));
  const bottom = Math.max(...rects.map((r) => r.bottom));
  const lineCount = new Set(rects.map((r) => Math.round(r.top))).size;
  assert(lineCount === 1, `${label} : ${lineCount} lignes au lieu d'une (top ${rects.map((r) => Math.round(r.top)).join(", ")})`);
  assert(bottom - top <= 48, `${label} : hauteur de ligne anormale (${Math.round(bottom - top)}px)`);
}

/** Vérifie qu'une rangée tient sur une ligne ET dans la largeur de l'écran. */
async function assertRowFits(page: Page, selector: string, label: string, expectedCount: number) {
  const rects = await visibleRects(page, selector);
  assertOneLine(rects, label, expectedCount);
  const width = page.viewportSize()?.width ?? 0;
  const maxRight = Math.max(...rects.map((r) => r.right));
  const minLeft = Math.min(...rects.map((r) => r.left));
  assert(maxRight <= width + 0.5, `${label} : dépasse à droite (${Math.round(maxRight)}px pour ${width}px)`);
  assert(minLeft >= -0.5, `${label} : dépasse à gauche (${Math.round(minLeft)}px)`);
  return rects;
}

/** Ouvre le panneau Détail de la première suggestion (réessaie si l'hydratation n'est pas finie). */
async function openFirstDetail(page: Page) {
  const dialog = page.locator('[role="dialog"]');
  const openBtn = page.locator('article.suggestion-card button[aria-label^="Voir la fiche de"]').first();
  await openBtn.waitFor({ timeout: 5000 });
  await page.waitForTimeout(600);
  for (let attempt = 0; attempt < 3; attempt++) {
    await openBtn.click();
    try {
      await dialog.waitFor({ state: "visible", timeout: 2500 });
      await page.waitForTimeout(300);
      return dialog;
    } catch {
      await page.waitForTimeout(400);
    }
  }
  throw new Error("le panneau Détail ne s'est pas ouvert");
}

const SPACE_NAV = (kind: "films" | "séries") =>
  `nav[aria-label="Espace ${kind}"] a`;
const SORT_NAV = 'nav[aria-label="Trier les recommandations"] a';
const SORT_MENU = 'details:has(nav[aria-label="Trier les recommandations"])';

/** Rectangles des paragraphes visibles dont le texte exact est donné (ou contient le texte). */
async function visibleParagraph(page: Page, wanted: string, mode: "exact" | "contains" = "exact"): Promise<RectInfo[]> {
  return page.evaluate(
    ({ wanted, mode }) => {
      const out: RectInfo[] = [];
      for (const el of Array.from(document.querySelectorAll("main p"))) {
        const text = (el.textContent ?? "").trim();
        if (mode === "exact" ? text !== wanted : !text.includes(wanted)) continue;
        const style = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (style.display === "none" || style.visibility === "hidden" || r.width === 0 || r.height === 0) continue;
        out.push({ text, left: r.left, right: r.right, top: r.top, bottom: r.bottom });
      }
      return out;
    },
    { wanted, mode },
  );
}

async function main() {
  // Vérifie que le serveur répond avant de lancer le navigateur.
  try {
    const res = await fetch(BASE, { redirect: "manual" });
    if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    console.error(`Serveur injoignable sur ${BASE} : ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    // ---------- 1. Mobile sans cookie : accueil et page d'entrée ----------
    {
      const { context, page } = await openContext(browser, MOBILE);

      await caseRun("M01", "Accueil mobile : titre, deux espaces, aucun débordement", async () => {
        const res = await visit(page, "/");
        assert(res?.status() === 200, `statut ${res?.status()}`);
        await page.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 5000 });
        const links = await visibleRects(page, 'main a[href="/films"], main a[href="/series"]');
        assert(links.length >= 2, "liens Films et Séries absents");
        await assertNoHorizontalOverflow(page, "accueil");
      });

      await caseRun("M02", "Barre d'espace (Recommandations, Vus, Noter, Par genre, Exclus) sur une ligne", async () => {
        for (const viewport of [MOBILE, MOBILE_SMALL, MOBILE_TINY]) {
          await page.setViewportSize(viewport);
          await visit(page, "/films");
          await assertRowFits(page, SPACE_NAV("films"), `barre d'espace à ${viewport.width}px`, 5);
          await assertNoHorizontalOverflow(page, `page d'entrée films à ${viewport.width}px`);
        }
        await page.setViewportSize(MOBILE);
      });

      await caseRun("M03", "Page d'entrée films : genres sur 10 et import visibles sur mobile", async () => {
        await visit(page, "/films");
        const body = await mainText(page);
        assert(body.includes("Choisir en fonction des genres sur 10"), "section genres absente");
        assert(body.includes("Ou importer un export"), "section import absente");
        assert(body.includes("Importer Letterboxd"), "carte d'import Letterboxd absente");
        assert(body.includes("Voir les films par genre"), "bouton de validation des genres absent");
        const plus = await visibleRects(page, 'button[aria-label^="Monter "]');
        assert(plus.length >= 1, "boutons + des genres absents sur mobile");
      });

      await context.close();
    }

    // ---------- 2. Mobile avec profil réel : page reco ----------
    {
      const { context, page } = await openContext(browser, MOBILE, REAL_TOKEN);

      await caseRun("M04", "Reco films mobile : barre d'espace sur une ligne, liste et filtres affichés", async () => {
        const res = await visit(page, "/films");
        assert(res?.status() === 200, `statut ${res?.status()}`);
        await assertRowFits(page, SPACE_NAV("films"), "barre d'espace", 5);
        const body = await mainText(page);
        assert(body.includes("suggestions"), "compteur de suggestions absent");
        assert(body.includes("Comment c'est calculé"), "explication des poids absente");
        const cards = await page.locator("article.suggestion-card").count();
        assert(cards > 0, "aucune carte de suggestion");
        await assertNoHorizontalOverflow(page, "reco films");
      });

      await caseRun("M05", "Tri mobile : menu « Trier par : » visible et 4 choix dans l'écran", async () => {
        for (const viewport of [MOBILE, MOBILE_SMALL, MOBILE_TINY]) {
          await page.setViewportSize(viewport);
          await visit(page, "/films");
          const summary = page.locator(`${SORT_MENU} summary`);
          await summary.waitFor({ state: "visible", timeout: 5000 });
          assert((await summary.innerText()).includes("Trier par :"), `libellé « Trier par : » absent à ${viewport.width}px`);
          await summary.click();
          const chips = await visibleRects(page, SORT_NAV);
          assert(chips.length === 4, `${chips.length} choix de tri visibles à ${viewport.width}px`);
          assert(Math.max(...chips.map((r) => r.right)) <= viewport.width + 0.5, `menu de tri hors écran à ${viewport.width}px`);
          assert(chips.some((r) => r.text === "Recommandation"), `choix Recommandation absent à ${viewport.width}px`);
          await assertNoHorizontalOverflow(page, `reco films à ${viewport.width}px`);
        }
        await page.setViewportSize(MOBILE);
      });

      await caseRun("M06", "Liens « Importer un export… » et « Titres exclus » en bas de page, sur une ligne", async () => {
        for (const viewport of [MOBILE, MOBILE_SMALL, MOBILE_TINY]) {
          await page.setViewportSize(viewport);
          await visit(page, "/films");
          const links = (await visibleRects(page, "main a")).filter(
            (r) => r.text.startsWith("Importer un export") || r.text.startsWith("Titres exclus ("),
          );
          const importRects = links.filter((r) => r.text.startsWith("Importer un export"));
          const excludedRects = links.filter((r) => r.text.startsWith("Titres exclus ("));
          assert(
            importRects.length === 1 && excludedRects.length === 1,
            `liens visibles à ${viewport.width}px : ${links.map((l) => `« ${l.text} »`).join(", ")}`,
          );
          const all = [...importRects, ...excludedRects];
          assertOneLine(all, `liens du bas à ${viewport.width}px`, 2);
          const width = viewport.width;
          assert(Math.max(...all.map((r) => r.right)) <= width + 0.5, `liens hors écran à ${viewport.width}px`);
          const note = await visibleParagraph(page, "Comment c'est calculé", "contains");
          assert(note.length === 1, "paragraphe de calcul absent");
          assert(all[0].top >= note[0].bottom, `les liens ne sont pas en bas de page à ${viewport.width}px`);
        }
        await page.setViewportSize(MOBILE);
      });

      await caseRun("M07", "Bloc Vus / Moyenne / Coups de cœur + graphique compact sur mobile", async () => {
        await visit(page, "/films");
        const stats = await page.evaluate(() => {
          const aside = document.querySelector('aside[aria-label="Profil de goûts"]');
          const card = aside?.querySelector(".card-surface");
          if (!card) return null;
          const text = card.textContent ?? "";
          const dd = card.querySelector("dd");
          const chart = card.querySelector(".rating-chart");
          const barBox = chart?.querySelector("div > span.flex, div > span");
          const firstBarColumn = chart?.querySelector("div");
          const bar = firstBarColumn?.querySelector("span.flex");
          const style = getComputedStyle(card);
          const ddStyle = dd ? getComputedStyle(dd) : null;
          const dtStyle = card.querySelector("dt") ? getComputedStyle(card.querySelector("dt")!) : null;
          return {
            text,
            cardPad: style.paddingTop,
            ddFont: ddStyle?.fontSize,
            dtFont: dtStyle?.fontSize,
            barHeight: bar ? bar.getBoundingClientRect().height : null,
            bars: chart ? chart.querySelectorAll(".rating-bar").length : 0,
            barBoxExists: Boolean(barBox),
          };
        });
        assert(stats, "bloc de statistiques introuvable");
        for (const word of ["Vus", "Moyenne", "Coups de cœur", "Notes par étoile"]) {
          assert(stats.text.includes(word), `« ${word} » absent du bloc`);
        }
        assert(stats.cardPad === "16px", `marge intérieure mobile ${stats.cardPad}, 16px attendu`);
        assert(stats.ddFont === "20px", `chiffres à ${stats.ddFont}, 20px attendu`);
        assert(stats.dtFont === "10px", `libellés à ${stats.dtFont}, 10px attendu`);
        assert(stats.barHeight === 56, `graphique haut de ${stats.barHeight}px, 56px attendu`);
        assert(stats.bars > 0, "aucune barre dans le graphique");
      });

      await caseRun("M08", "Tri « Note TMDB » : clic mobile, choix actif et URL mise à jour", async () => {
        await visit(page, "/films");
        let navigated = false;
        for (let attempt = 0; attempt < 3 && !navigated; attempt++) {
          await page.locator(`${SORT_MENU} summary`).click();
          const chip = page.locator(SORT_NAV).filter({ hasText: "Note TMDB" });
          await chip.waitFor({ state: "visible", timeout: 3000 });
          await chip.click();
          navigated = await page
            .waitForURL(/tri=note/, { timeout: 4000 })
            .then(() => true)
            .catch(() => false);
        }
        assert(navigated, `URL sans tri=note après clic : ${page.url()}`);
        await page.waitForTimeout(300);
        assert(page.url().includes("tri=note"), `URL sans tri=note : ${page.url()}`);
        await page.locator(`${SORT_MENU} summary`).click();
        const current = await page.locator(`${SORT_NAV}[aria-current="true"]`).innerText();
        assert(current.trim() === "Note TMDB", `choix actif : ${current}`);
        assert((await page.locator("article.suggestion-card").count()) > 0, "plus de suggestions après le tri");
      });

      await caseRun("M09", "Filtre Genre : le bloc se déplie au toucher", async () => {
        await visit(page, "/films");
        const summary = page.locator("summary").filter({ hasText: "Genre" }).first();
        await summary.click();
        await page.waitForTimeout(200);
        const chips = await visibleRects(page, '[aria-label="Filtres genre, continent et pays"] details[open] a.chip');
        assert(chips.length > 0, "aucun genre affiché après ouverture");
      });

      await caseRun("M10", "Panneau Détail mobile : « Détail » hors du bloc des étoiles", async () => {
        await visit(page, "/films");
        const openBtn = page.locator('article.suggestion-card button[aria-label^="Voir la fiche de"]').first();
        await openBtn.click();
        const dialog = page.locator('[role="dialog"]');
        await dialog.waitFor({ timeout: 5000 });
        await page.waitForTimeout(300);
        const info = await page.evaluate(() => {
          const dlg = document.querySelector('[role="dialog"]');
          if (!dlg) return null;
          const visible = (el: Element) => {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden";
          };
          const picker = Array.from(dlg.querySelectorAll('[role="group"]')).find((g) =>
            (g.getAttribute("aria-label") ?? "").includes("Ma note sur 5 étoiles"),
          );
          const block = picker?.closest("div.rounded-card") ?? null;
          const detailLinks = Array.from(dlg.querySelectorAll("a")).filter(
            (a) => (a.textContent ?? "").includes("Détail") && visible(a),
          );
          const stars = Array.from(dlg.querySelectorAll("button[data-star]")).filter(visible).length;
          const link = detailLinks[0];
          const rLink = link?.getBoundingClientRect();
          const rBlock = block?.getBoundingClientRect();
          return {
            hasPicker: Boolean(picker),
            hasBlock: Boolean(block),
            detailCount: detailLinks.length,
            insideBlock: Boolean(link && block && block.contains(link)),
            linkBottom: rLink?.bottom ?? null,
            blockTop: rBlock?.top ?? null,
            stars,
          };
        });
        assert(info, "panneau introuvable");
        assert(info.hasPicker && info.hasBlock, "bloc des étoiles introuvable");
        assert(info.stars === 5, `${info.stars} étoile(s) visible(s), 5 attendues`);
        assert(info.detailCount === 1, `${info.detailCount} bouton(s) « Détail » visible(s)`);
        assert(!info.insideBlock, "le bouton « Détail » est encore dans le bloc des étoiles");
        assert(
          info.linkBottom != null && info.blockTop != null && info.linkBottom <= info.blockTop + 1,
          `le bouton « Détail » n'est pas au-dessus du bloc (bas ${info.linkBottom}px, haut du bloc ${info.blockTop}px)`,
        );
        await dialog.getByRole("button", { name: "Fermer", exact: true }).click();
        await page.waitForTimeout(300);
        assert((await page.locator('[role="dialog"]').count()) === 0, "le panneau ne s'est pas fermé");
      });

      await caseRun("M11", "Séries et pages Vus, Noter, Par genre, Exclus : une ligne, aucun débordement", async () => {
        for (const path of ["/series", "/vus?type=film", "/notes?type=film", "/sans-compte?type=film", "/exclues?type=film"]) {
          const res = await visit(page, path);
          assert(res && res.status() < 400, `${path} : statut ${res?.status()}`);
          const navs = await visibleRects(page, 'nav[aria-label^="Espace "] a');
          assertOneLine(navs, `barre d'espace de ${path}`, 5);
          await assertNoHorizontalOverflow(page, path);
        }
      });

      await caseRun("M16", "Toutes les pages mobiles : aucun défilement gauche-droite, pas de zoom des champs", async () => {
        // Pages de la fiche détail : premier film et première série vus.
        await page.setViewportSize(MOBILE);
        await visit(page, "/vus?type=film");
        const filmHref = await page.evaluate(() => {
          const a = Array.from(document.querySelectorAll('a[href^="/films/"]')).find((el) => /^\/films\/\d+$/.test(el.getAttribute("href") ?? ""));
          return a?.getAttribute("href") ?? null;
        });
        await visit(page, "/vus?type=tv");
        const tvHref = await page.evaluate(() => {
          const a = Array.from(document.querySelectorAll('a[href^="/series/"]')).find((el) => /^\/series\/\d+$/.test(el.getAttribute("href") ?? ""));
          return a?.getAttribute("href") ?? null;
        });
        assert(filmHref, "aucun lien vers une fiche film depuis Mes films");
        assert(tvHref, "aucun lien vers une fiche série depuis Mes séries");
        const pages = [
          "/", "/films", "/series", "/vus", "/vus?type=tv", "/en-cours", "/a-l-arret",
          "/prochainement", "/agenda?type=film", "/agenda?type=tv", "/notes?type=film",
          "/sans-compte?type=film", "/exclues?type=film", "/stats?type=film", "/profil", "/watchlist",
          filmHref!, tvHref!,
        ];
        const failures: string[] = [];
        for (const viewport of [MOBILE, MOBILE_TINY]) {
          await page.setViewportSize(viewport);
          for (const path of pages) {
            await visit(page, path);
            const state = await page.evaluate(() => {
              const vw = window.innerWidth;
              const html = getComputedStyle(document.documentElement);
              const body = getComputedStyle(document.body);
              const meta = document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "";
                    const smallFields: string[] = [];
              for (const el of Array.from(document.querySelectorAll("input, select, textarea"))) {
                const s = getComputedStyle(el);
                if (s.display === "none" || s.visibility === "hidden") continue;
                const type = (el.getAttribute("type") ?? "text").toLowerCase();
                if (["checkbox", "radio", "range", "file", "hidden"].includes(type)) continue;
                if (parseFloat(s.fontSize) < 16) smallFields.push(`${type}:${s.fontSize}`);
              }
              const wide: string[] = [];
              for (const el of Array.from(document.querySelectorAll("main *"))) {
                const s = getComputedStyle(el);
                if (s.display === "none" || s.visibility === "hidden") continue;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) continue;
                if (r.right > vw + 0.5 || r.left < -0.5) {
                  let p: Element | null = el.parentElement;
                  let clipped = false;
                  while (p && p !== document.body) {
                    const ps = getComputedStyle(p);
                    if (["auto", "scroll", "hidden", "clip"].includes(ps.overflowX)) { clipped = true; break; }
                    p = p.parentElement;
                  }
                  if (!clipped) wide.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`);
                }
              }
              return {
                scrollW: document.documentElement.scrollWidth,
                clientW: document.documentElement.clientWidth,
                htmlOx: html.overflowX,
                bodyOx: body.overflowX,
                meta,
                smallFields: smallFields.slice(0, 5),
                wide: wide.slice(0, 5),
              };
            });
            const label = `${path} à ${viewport.width}px`;
            if (state.scrollW > state.clientW + 1) failures.push(`${label} : page large de ${state.scrollW}px pour ${state.clientW}px`);
            if (!["clip", "hidden"].includes(state.htmlOx) || !["clip", "hidden"].includes(state.bodyOx)) {
              failures.push(`${label} : défilement horizontal non bloqué (html ${state.htmlOx}, body ${state.bodyOx})`);
            }
            if (!/maximum-scale=1/.test(state.meta) || !/user-scalable=no/.test(state.meta)) {
              failures.push(`${label} : zoom autorisé par la balise viewport (${state.meta})`);
            }
            if (state.smallFields.length) failures.push(`${label} : champ sous 16 px (${state.smallFields.join(", ")})`);
            if (state.wide.length) failures.push(`${label} : élément hors écran (${state.wide.join(", ")})`);
          }
        }
        assert(failures.length === 0, failures.slice(0, 8).join(" ; "));
        // Panneau Détail ouvert : il reste dans l'écran et ne défile pas de gauche à droite.
        await page.setViewportSize(MOBILE);
        await visit(page, "/films");
        const openBtn = page.locator('article.suggestion-card button[aria-label^="Voir la fiche de"]').first();
        await openBtn.waitFor({ timeout: 5000 });
        await openBtn.click();
        const dialog = page.locator('[role="dialog"]');
        await dialog.waitFor({ timeout: 5000 });
        await page.waitForTimeout(300);
        const panel = await page.evaluate(() => {
          const aside = document.querySelector('[role="dialog"] aside');
          if (!aside) return null;
          const s = getComputedStyle(aside);
          const r = aside.getBoundingClientRect();
          return {
            scrollW: aside.scrollWidth,
            clientW: aside.clientWidth,
            overflowX: s.overflowX,
            left: r.left,
            right: r.right,
            vw: window.innerWidth,
          };
        });
        assert(panel != null, "panneau Détail introuvable");
        assert(panel.vw >= 0 && panel.left >= -0.5 && panel.right <= panel.vw + 0.5, `panneau Détail hors écran (${Math.round(panel.left)}..${Math.round(panel.right)} pour ${panel.vw}px)`);
        assert(panel.scrollW <= panel.clientW + 1, `panneau Détail défilable de gauche à droite (${panel.scrollW}px pour ${panel.clientW}px)`);
        assert(panel.overflowX !== "auto" && panel.overflowX !== "scroll", `panneau Détail défilable horizontalement (${panel.overflowX})`);
        await dialog.getByRole("button", { name: "Fermer", exact: true }).click();
      });

      await caseRun("M13", "Mobile : choix Films / Séries en haut, onglets fixés en bas, contenu non masqué", async () => {
        for (const viewport of [MOBILE, MOBILE_SMALL, MOBILE_TINY]) {
          await page.setViewportSize(viewport);
          await visit(page, "/films");
          const info = await page.evaluate(() => {
            const visible = (el: Element) => {
              const r = el.getBoundingClientRect();
              const s = getComputedStyle(el);
              return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden";
            };
            const tabsNav = Array.from(document.querySelectorAll('nav[aria-label^="Espace "]')).find(visible);
            const dock = tabsNav?.closest("div.fixed") ?? null;
            const dr = dock?.getBoundingClientRect();
            const topSwitch = Array.from(document.querySelectorAll("nav")).find(
              (n) =>
                visible(n) &&
                !n.closest("div.fixed") &&
                n.textContent?.includes("Films") &&
                n.textContent?.includes("Séries"),
            );
            const sw = topSwitch?.getBoundingClientRect();
            const title = document.querySelector("main h1")?.getBoundingClientRect();
            const tabs = tabsNav
              ? Array.from(tabsNav.querySelectorAll("a")).map((a) => ({
                  text: (a.textContent ?? "").trim(),
                  active: a.getAttribute("aria-current"),
                  top: Math.round(a.getBoundingClientRect().top),
                  left: Math.round(a.getBoundingClientRect().left),
                  width: Math.round(a.getBoundingClientRect().width),
                  right: Math.round(a.getBoundingClientRect().right),
                  hasIcon: Boolean(a.querySelector(".bottom-nav-icon svg")),
                }))
              : [];
            const ind = tabsNav?.querySelector(".bottom-nav-indicator");
            const ir = ind?.getBoundingClientRect();
            const nav = tabsNav?.getBoundingClientRect();
            return {
              hasDock: Boolean(dock),
              dockBottom: dr ? Math.round(dr.bottom) : null,
              dockTop: dr ? Math.round(dr.top) : null,
              innerHeight: window.innerHeight,
              navRect: nav ? { left: Math.round(nav.left), right: Math.round(nav.right), bottom: Math.round(nav.bottom) } : null,
              indicator: ir ? { left: Math.round(ir.left), width: Math.round(ir.width), opacity: getComputedStyle(ind!).opacity } : null,
              tabs,
              hasTopSwitch: Boolean(topSwitch),
              switchHrefs: topSwitch
                ? Array.from(topSwitch.querySelectorAll("a")).map((a) => a.getAttribute("href"))
                : [],
              switchBottom: sw ? Math.round(sw.bottom) : null,
              switchTop: sw ? Math.round(sw.top) : null,
              titleTop: title ? Math.round(title.top) : null,
              switchInDock: Boolean(topSwitch && dock && dock.contains(topSwitch)),
              switchCount: Array.from(document.querySelectorAll("nav")).filter(
                (n) => visible(n) && n.textContent?.includes("Films") && n.textContent?.includes("Séries"),
              ).length,
              overflow: document.documentElement.scrollWidth > window.innerWidth,
            };
          });
          assert(info.hasDock, `pas de barre fixée à ${viewport.width}px`);
          assert(
            info.dockBottom != null && Math.abs(info.dockBottom - info.innerHeight) <= 1,
            `barre pas collée en bas à ${viewport.width}px (bas ${info.dockBottom}, écran ${info.innerHeight})`,
          );
          // Barre flottante : elle reste à 4 px du bord, avec un curseur sous l'onglet actif.
          assert(
            info.navRect != null && info.innerHeight - info.navRect.bottom >= 3 && info.innerHeight - info.navRect.bottom <= 6,
            `barre pas flottante à ${viewport.width}px (écart ${info.innerHeight - (info.navRect?.bottom ?? 0)}px)`,
          );
          assert(info.indicator != null && info.indicator.opacity === "1", `curseur de l'onglet actif absent à ${viewport.width}px`);
          const firstTab = info.tabs[0];
          assert(
            info.indicator != null && firstTab != null && Math.abs(info.indicator.left - firstTab.left) <= 1 && Math.abs(info.indicator.width - firstTab.width) <= 1,
            `curseur pas sous l'onglet actif à ${viewport.width}px (curseur ${info.indicator?.left}/${info.indicator?.width}, onglet ${firstTab?.left}/${firstTab?.width})`,
          );
          assert(info.tabs.every((t) => t.hasIcon), `icône manquante dans la barre à ${viewport.width}px`);
          assert(info.hasTopSwitch, `choix Films / Séries absent en haut à ${viewport.width}px`);
          assert(info.switchCount === 1, `${info.switchCount} choix Films / Séries visibles à ${viewport.width}px`);
          assert(!info.switchInDock, `le choix Films / Séries est encore dans la barre du bas à ${viewport.width}px`);
          assert(
            info.titleTop != null && info.switchBottom != null && info.switchBottom <= info.titleTop + 1,
            `le choix Films / Séries n'est pas au-dessus du titre à ${viewport.width}px (bas ${info.switchBottom}, titre ${info.titleTop})`,
          );
          assert(
            info.switchTop != null && info.dockTop != null && info.switchTop < info.dockTop,
            `le choix Films / Séries n'est pas en haut de l'écran à ${viewport.width}px`,
          );
          assert(
            info.switchHrefs.join("|") === "/films|/series",
            `liens Films / Séries à ${viewport.width}px : ${info.switchHrefs.join("|")}`,
          );
          const texts = info.tabs.map((t) => t.text);
          assert(
            texts.join("|") === "Recos|Agenda|Noter|Mes films|À voir",
            `onglets à ${viewport.width}px : ${texts.join("|")}`,
          );
          assert(info.tabs.every((t) => t.top === info.tabs[0].top), `onglets sur plusieurs lignes à ${viewport.width}px`);
          assert(Math.max(...info.tabs.map((t) => t.right)) <= viewport.width + 0.5, `onglets hors écran à ${viewport.width}px`);
          const activeTabs = info.tabs.filter((t) => t.active === "page").map((t) => t.text);
          assert(activeTabs.join("|") === "Recos", `onglet actif à ${viewport.width}px : ${activeTabs.join("|") || "aucun"}`);
          assert(!info.overflow, `débordement horizontal à ${viewport.width}px`);
          // En bas de page, le contenu du pied de page reste au-dessus de la barre.
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          await page.waitForTimeout(200);
          const gap = await page.evaluate(() => {
            const footer = document.querySelector("footer");
            const last = footer?.lastElementChild?.getBoundingClientRect().bottom ?? 0;
            const dock = Array.from(document.querySelectorAll("div.fixed")).find((d) => {
              const r = d.getBoundingClientRect();
              return r.width > 0 && getComputedStyle(d).display !== "none" && d.querySelector('nav[aria-label^="Espace "]');
            });
            return { last, dockTop: dock?.getBoundingClientRect().top ?? 0 };
          });
          assert(gap.last <= gap.dockTop + 1, `pied de page masqué par la barre à ${viewport.width}px (${Math.round(gap.last)} > ${Math.round(gap.dockTop)})`);
          // La flèche « Remonter en haut » reste au-dessus de la barre.
          await page.evaluate(() => { window.scrollTo(0, 600); window.dispatchEvent(new Event("scroll")); });
          await page.waitForTimeout(400);
          const arrow = await page.evaluate(() => {
            const btn = document.querySelector('button[aria-label="Remonter en haut de la page"]');
            const nav = document.querySelector("nav.bottom-nav");
            if (!btn || !nav) return null;
            const b = btn.getBoundingClientRect();
            const n = nav.getBoundingClientRect();
            return { bottom: Math.round(b.bottom), navTop: Math.round(n.top), shown: btn.getAttribute("aria-hidden") === "false" };
          });
          assert(arrow != null && arrow.shown, `flèche « Remonter en haut » absente à ${viewport.width}px`);
          assert(
            arrow != null && arrow.bottom <= arrow.navTop - 4,
            `flèche chevauchée par la barre à ${viewport.width}px (flèche ${arrow?.bottom}, barre ${arrow?.navTop})`,
          );
        }
        // Sur l'agenda, l'onglet Agenda est actif et le choix du haut garde la page.
        await page.setViewportSize(MOBILE);
        await visit(page, "/agenda?type=film");
        const agenda = await page.evaluate(() => {
          const visible = (el: Element) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none";
          };
          const nav = Array.from(document.querySelectorAll('nav[aria-label^="Espace "]')).find(visible);
          const active = nav ? Array.from(nav.querySelectorAll("a")).filter((a) => a.getAttribute("aria-current") === "page").map((a) => (a.textContent ?? "").trim()) : [];
          const sw = Array.from(document.querySelectorAll("nav")).find(
            (n) => visible(n) && !n.closest("div.fixed") && n.textContent?.includes("Films") && n.textContent?.includes("Séries"),
          );
          return { active, hrefs: sw ? Array.from(sw.querySelectorAll("a")).map((a) => a.getAttribute("href")) : [] };
        });
        assert(agenda.active.join("|") === "Agenda", `onglet actif de l'agenda : ${agenda.active.join("|") || "aucun"}`);
        const ind = await page.evaluate(() => {
          const nav = document.querySelector("nav.bottom-nav");
          const link = nav?.querySelector('a[aria-current="page"]');
          const bar = nav?.querySelector(".bottom-nav-indicator");
          if (!link || !bar) return null;
          const l = link.getBoundingClientRect();
          const b = bar.getBoundingClientRect();
          return { gap: Math.abs(Math.round(l.left) - Math.round(b.left)), opacity: getComputedStyle(bar).opacity };
        });
        assert(ind != null && ind.opacity === "1" && ind.gap <= 1, `curseur pas sous l'onglet Agenda (${JSON.stringify(ind)})`);
        assert(agenda.hrefs.join("|") === "/agenda|/agenda?type=tv", `liens Films / Séries sur l'agenda : ${agenda.hrefs.join("|")}`);
      });

      await caseRun("M14", "Agenda mobile : filtres repliés, lignes compactes sur une ligne, date retirée des lignes", async () => {
        for (const viewport of [MOBILE, MOBILE_SMALL, MOBILE_TINY]) {
          await page.setViewportSize(viewport);
          await visit(page, "/agenda?type=film");
          await page.locator("main section ul li").first().waitFor({ state: "visible", timeout: 5000 });
          await assertNoHorizontalOverflow(page, `agenda à ${viewport.width}px`);
          const row = await page.evaluate(() => {
            const visible = (el: Element) => {
              const r = el.getBoundingClientRect();
              const s = getComputedStyle(el);
              return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden";
            };
            const li = document.querySelector("main section ul li");
            if (!li) return null;
            const box = li.getBoundingClientRect();
            const picker = li.querySelector(".star-picker")?.getBoundingClientRect();
            const buttons = Array.from(li.querySelectorAll("button")).filter(visible);
            const centers = buttons.map((b) => {
              const r = b.getBoundingClientRect();
              return r.top + r.height / 2;
            });
            const oneLine = picker
              ? centers.every((c) => Math.abs(c - (picker.top + picker.height / 2)) < 4)
              : false;
            return {
              h: Math.round(box.height),
              dateInputs: Array.from(li.querySelectorAll('input[type="date"]')).filter(visible).length,
              pickerW: picker ? Math.round(picker.width) : 0,
              pickerRight: picker ? Math.round(picker.right) : 0,
              buttons: buttons.length,
              oneLine,
            };
          });
          assert(row, `aucune ligne d'agenda à ${viewport.width}px`);
          assert(row.h <= 150, `ligne d'agenda haute de ${row.h}px à ${viewport.width}px`);
          assert(row.dateInputs === 0, `champ date encore visible dans une ligne à ${viewport.width}px`);
          assert(row.pickerRight <= viewport.width + 0.5, `étoiles hors écran à ${viewport.width}px`);
          assert(row.buttons >= 5, `${row.buttons} bouton(s) dans une ligne à ${viewport.width}px`);
          assert(row.oneLine, `étoiles et boutons sur plusieurs lignes à ${viewport.width}px`);
        }
        // Filtres Note et Année repliés par défaut, puis dépliés au toucher.
        await page.setViewportSize(MOBILE);
        await visit(page, "/agenda?type=film");
        const filters = () =>
          page.evaluate(() => {
            const visible = (el: Element) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none";
            };
            const btn = Array.from(document.querySelectorAll("main button")).find((b) =>
              (b.textContent ?? "").trim().startsWith("Filtres"),
            );
            if (!btn) return null;
            const card = btn.closest(".card-surface");
            const pickers = card ? Array.from(card.querySelectorAll(".star-picker")).filter(visible).length : 0;
            const years = card
              ? Array.from(card.querySelectorAll("button")).filter(
                  (b) => /^20\d\d$/.test((b.textContent ?? "").trim()) && visible(b),
                ).length
              : 0;
            return {
              expanded: btn.getAttribute("aria-expanded"),
              pickers,
              years,
              count: card ? (card.textContent ?? "").match(/\d+ films?/)?.[0] ?? "" : "",
            };
          });
        const closed = await filters();
        assert(closed, "bouton Filtres absent sur l'agenda mobile");
        assert(closed.expanded === "false", `Filtres ouvert par défaut (${closed.expanded})`);
        assert(closed.pickers === 0 && closed.years === 0, "filtres Note ou Année visibles alors que repliés");
        assert(/\d+ films?/.test(closed.count), `compteur de films absent (${closed.count})`);
        await page.locator("main button", { hasText: /^Filtres/ }).first().click();
        await page.waitForTimeout(250);
        const opened = await filters();
        assert(opened?.expanded === "true", "Filtres ne s'est pas déplié au toucher");
        assert((opened?.pickers ?? 0) >= 1, "étoiles de filtre Note absentes une fois déplié");
        assert((opened?.years ?? 0) >= 1, "années absentes une fois déplié");
        await assertNoHorizontalOverflow(page, "agenda filtres dépliés");
      });

      await caseRun("M15", "Barre repliée au défilement vers le bas, geste de glissement vers la gauche et la droite", async () => {
        await page.setViewportSize(MOBILE);
        await visit(page, "/films");
        const barState = () =>
          page.evaluate(() => {
            const nav = document.querySelector("nav.bottom-nav");
            const link = nav?.querySelector('a[aria-current="page"]');
            const ind = nav?.querySelector(".bottom-nav-indicator");
            const label = nav?.querySelector(".bottom-nav-label");
            if (!nav || !link || !ind) return null;
            const n = nav.getBoundingClientRect();
            const l = link.getBoundingClientRect();
            const b = ind.getBoundingClientRect();
            return {
              compact: nav.classList.contains("is-compact"),
              width: Math.round(n.width),
              height: Math.round(n.height),
              labelOpacity: label ? getComputedStyle(label).opacity : null,
              indGap: Math.abs(Math.round(l.left) - Math.round(b.left)),
              indWidth: Math.abs(Math.round(l.width) - Math.round(b.width)),
              active: (link.textContent ?? "").trim(),
            };
          });
        const open = await barState();
        assert(open != null, "barre du bas introuvable");
        assert(!open.compact && open.width > 300, `barre dépliée attendue en haut de page (${open.width}px)`);
        // Défilement vers le bas : la barre se replie (icônes seules).
        await page.evaluate(() => window.scrollTo(0, 420));
        await page.waitForTimeout(650);
        const folded = await barState();
        assert(folded?.compact, "la barre ne se replie pas au défilement vers le bas");
        assert(folded.width <= 281 && folded.width < open.width, `barre repliée large de ${folded.width}px`);
        assert(folded.labelOpacity === "0", `libellés encore visibles une fois repliée (opacité ${folded.labelOpacity})`);
        assert(folded.indGap <= 1 && folded.indWidth <= 1, `curseur décalé une fois la barre repliée (${folded.indGap}/${folded.indWidth})`);
        // Défilement vers le haut : la barre se redéplie.
        await page.evaluate(() => window.scrollTo(0, 200));
        await page.waitForTimeout(650);
        const reopened = await barState();
        assert(reopened != null && !reopened.compact && reopened.width > 300, "la barre ne se redéplie pas au défilement vers le haut");
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(250);
        // Glissement vers la gauche : onglet suivant (Agenda).
        const cdp = await context.newCDPSession(page);
        const swipe = async (fromX: number, toX: number) => {
          const y = 300;
          await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: fromX, y }] });
          await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: (fromX + toX) / 2, y }] });
          await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: toX, y }] });
          await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        };
        await swipe(330, 90);
        await page.waitForURL((u) => u.pathname === "/agenda", { timeout: 6000 });
        await page.waitForTimeout(300);
        const afterLeft = await barState();
        assert(afterLeft?.active === "Agenda", `glissement à gauche : onglet actif ${afterLeft?.active ?? "aucun"} au lieu d'Agenda`);
        // Glissement vers la droite : onglet précédent (Recos).
        await swipe(90, 330);
        await page.waitForURL((u) => u.pathname === "/films", { timeout: 6000 });
        await page.waitForTimeout(300);
        const afterRight = await barState();
        assert(afterRight?.active === "Recos", `glissement à droite : onglet actif ${afterRight?.active ?? "aucun"} au lieu de Recos`);
        await assertNoHorizontalOverflow(page, "/films après glissement");
      });
      await context.close();
    }

    // ---------- 3. Mobile profil démo : pages secondaires ----------
    {
      const { context, page } = await openContext(browser, MOBILE, DEMO_TOKEN);
      await caseRun("M12", "Démo mobile : reco films et séries sans débordement, graphique présent", async () => {
        for (const path of ["/films", "/series"]) {
          const res = await visit(page, path);
          assert(res?.status() === 200, `${path} : statut ${res?.status()}`);
          const body = await mainText(page);
          assert(body.includes("Camille"), `${path} : profil démo absent`);
          assert(body.includes("Notes par étoile"), `${path} : graphique absent`);
          const summary = page.locator(`${SORT_MENU} summary`);
          await summary.waitFor({ state: "visible", timeout: 5000 });
          await summary.click();
          const options = await visibleRects(page, SORT_NAV);
          assert(options.length === 4, `${path} : ${options.length} choix de tri visibles`);
          await assertNoHorizontalOverflow(page, path);
        }
      });
      await context.close();
    }

    // ---------- 4. Non-régression ordinateur (inchangé) ----------
    {
      const { context, page } = await openContext(browser, DESKTOP, REAL_TOKEN, false);

      await caseRun("D01", "Ordinateur : menu « Trier par : » visible, liens d'import en haut", async () => {
        await visit(page, "/films");
        const summary = page.locator(`${SORT_MENU} summary`);
        await summary.waitFor({ state: "visible", timeout: 5000 });
        assert((await summary.innerText()).includes("Trier par : Recommandation"), "menu de tri absent sur ordinateur");
        await summary.click();
        const options = await visibleRects(page, SORT_NAV);
        assert(options.length === 4, `${options.length} choix de tri visibles sur ordinateur`);
        const links = (await visibleRects(page, "main a")).filter(
          (r) => r.text.startsWith("Importer un export") || r.text.startsWith("Titres exclus ("),
        );
        const imports = links.filter((r) => r.text.startsWith("Importer un export"));
        const excluded = links.filter((r) => r.text.startsWith("Titres exclus (")).sort((a, b) => a.top - b.top);
        assert(imports.length === 1, `${imports.length} lien(s) d'import visibles`);
        assert(excluded.length >= 1, "lien Titres exclus absent");
        assert(imports[0].top < 300, `lien d'import en haut attendu (top ${Math.round(imports[0].top)}px)`);
        assert(excluded[0].top < 350, `lien Titres exclus en haut attendu (top ${Math.round(excluded[0].top)}px)`);
        assert(imports[0].bottom <= excluded[0].top + 1, "sur ordinateur, les liens doivent rester l'un sous l'autre");
      });

      await caseRun("D02", "Ordinateur : bloc de statistiques et graphique à leur taille d'origine", async () => {
        await visit(page, "/films");
        const stats = await page.evaluate(() => {
          const aside = document.querySelector('aside[aria-label="Profil de goûts"]');
          const card = aside?.querySelector(".card-surface");
          if (!card) return null;
          const dd = card.querySelector("dd");
          const chart = card.querySelector(".rating-chart");
          const bar = chart?.querySelector("div")?.querySelector("span.flex");
          return {
            cardPad: getComputedStyle(card).paddingTop,
            ddFont: dd ? getComputedStyle(dd).fontSize : null,
            barHeight: bar ? bar.getBoundingClientRect().height : null,
          };
        });
        assert(stats, "bloc de statistiques introuvable");
        assert(stats.cardPad === "20px", `marge intérieure ordinateur ${stats.cardPad}, 20px attendue`);
        assert(stats.ddFont === "24px", `chiffres à ${stats.ddFont}, 24px attendus`);
        assert(stats.barHeight === 80, `graphique haut de ${stats.barHeight}px, 80px attendu`);
      });

      await caseRun("D03", "Ordinateur : « Détail » reste dans le bloc des étoiles", async () => {
        await visit(page, "/films");
        const dialog = await openFirstDetail(page);
        const info = await page.evaluate(() => {
          const dlg = document.querySelector('[role="dialog"]');
          if (!dlg) return null;
          const visible = (el: Element) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none";
          };
          const picker = Array.from(dlg.querySelectorAll('[role="group"]')).find((g) =>
            (g.getAttribute("aria-label") ?? "").includes("Ma note sur 5 étoiles"),
          );
          const block = picker?.closest("div.rounded-card") ?? null;
          const links = Array.from(dlg.querySelectorAll("a")).filter(
            (a) => (a.textContent ?? "").includes("Détail") && visible(a),
          );
          return { count: links.length, inside: Boolean(links[0] && block && block.contains(links[0])) };
        });
        assert(info, "panneau introuvable");
        assert(info.count === 1, `${info.count} bouton(s) « Détail » visible(s)`);
        assert(info.inside, "« Détail » n'est plus dans le bloc des étoiles sur ordinateur");
        await dialog.getByRole("button", { name: "Fermer", exact: true }).click();
      });

      await caseRun("D04", "Ordinateur : liens en haut, pastille Films / Séries flottante en bas, pas de barre mobile", async () => {
        await visit(page, "/films");
        const info = await page.evaluate(() => {
          const visible = (el: Element) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none";
          };
          const navs = Array.from(document.querySelectorAll('nav[aria-label^="Espace "]')).filter(visible);
          const top = navs.find((n) => !n.closest("div.fixed"));
          const inFixed = navs.find((n) => n.closest("div.fixed"));
          const pill = Array.from(document.querySelectorAll("nav")).find(
            (n) => visible(n) && n.closest("div.fixed") && n.textContent?.includes("Films") && n.textContent?.includes("Séries"),
          );
          return {
            topChips: top ? top.querySelectorAll("a").length : 0,
            topText: top ? (top.textContent ?? "") : "",
            fixedTabs: Boolean(inFixed),
            pill: pill ? visible(pill) : false,
          };
        });
        assert(info.topChips === 6, `${info.topChips} lien(s) en haut, 6 attendus`);
        assert(
          info.topText.includes("Recommandations") && info.topText.includes("Par genre"),
          `liens du haut : ${info.topText}`,
        );
        assert(!info.fixedTabs, "la barre d'onglets mobile est visible sur ordinateur");
        assert(info.pill, "pastille Films / Séries absente sur ordinateur");
      });

      await caseRun("D05", "Ordinateur : agenda inchangé (filtres visibles, pas de bouton Filtres, date dans la ligne)", async () => {
        await visit(page, "/agenda?type=film");
        await page.locator("main section ul li").first().waitFor({ state: "visible", timeout: 5000 });
        const info = await page.evaluate(() => {
          const visible = (el: Element) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none";
          };
          const details = document.querySelector('main details:has(nav[aria-label="Trier l\'agenda"])');
          const toolbar = details?.closest(".card-surface") ?? null;
          const filtersBtn = Array.from(document.querySelectorAll("main button")).find((b) =>
            (b.textContent ?? "").trim().startsWith("Filtres"),
          );
          const li = document.querySelector("main section ul li");
          const box = li?.querySelector(".star-picker [data-star-box]");
          return {
            hasToolbar: Boolean(toolbar),
            pickers: toolbar ? Array.from(toolbar.querySelectorAll(".star-picker")).filter(visible).length : 0,
            years: toolbar
              ? Array.from(toolbar.querySelectorAll("button")).filter(
                  (b) => /^20\d\d$/.test((b.textContent ?? "").trim()) && visible(b),
                ).length
              : 0,
            filtersBtn: Boolean(filtersBtn && visible(filtersBtn)),
            dateInputs: li ? Array.from(li.querySelectorAll('input[type="date"]')).filter(visible).length : 0,
            starBox: box ? Math.round(box.getBoundingClientRect().width) : 0,
          };
        });
        assert(info.hasToolbar, "barre de filtres de l'agenda absente sur ordinateur");
        assert(info.pickers === 1, `${info.pickers} filtre(s) Note visible(s), 1 attendu sur ordinateur`);
        assert(info.years >= 1, "filtre Année absent sur ordinateur");
        assert(!info.filtersBtn, "bouton Filtres visible sur ordinateur");
        assert(info.dateInputs === 1, `${info.dateInputs} champ(s) date dans la ligne, 1 attendu sur ordinateur`);
        assert(info.starBox === 22, `étoiles d'agenda à ${info.starBox}px sur ordinateur, 22px attendues`);
      });

      await context.close();
    }
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} cas réussis, ${failed.length} en échec, sur ${results.length}.`);
  if (pageErrors.length) {
    console.log(`Erreurs JavaScript dans la page (${pageErrors.length}) :`);
    for (const e of pageErrors.slice(0, 10)) console.log(`  - ${e}`);
  }
  if (failed.length) process.exit(1);
}

await main();
