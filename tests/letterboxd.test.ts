import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseDiaryPage, parseFilmsPage, parseProfilePage } from "../lib/letterboxd";

const html = readFileSync(join(import.meta.dir, "../fixtures/letterboxd-films.html"), "utf8");

describe("Letterboxd — parsing de la grille /films/", () => {
  test("extrait les titres, années et notes (étoiles -> /10)", () => {
    const { titles, hasNext, nextUrl } = parseFilmsPage(html);
    expect(titles).toHaveLength(3);
    expect(titles[0]).toMatchObject({
      title: "Portrait de la jeune fille en feu",
      year: 2019,
      rating: 10,
      sourceId: "portrait-of-a-lady-on-fire",
    });
    expect(titles[1]).toMatchObject({ title: "Parasite", year: 2019, rating: 9 });
    expect(titles[2]).toMatchObject({ title: "Un prophète", year: 2009, rating: 8 });
    expect(hasNext).toBe(true);
    expect(nextUrl).toBe("/demo/films/ratings/page/2/");
  });

  test("détecte une page vide invalide", () => {
    const { titles, looksValid } = parseFilmsPage("<html><body>Erreur</body></html>");
    expect(titles).toHaveLength(0);
    expect(looksValid).toBe(false);
  });

  test("parse le diary : jour de visionnage et slug", () => {
    const diary = `
      <table id="diary-table"><tbody>
        <tr class="diary-entry-row" data-viewing-id="1">
          <td class="col-daydate"><a href="/camille/diary/films/for/2026/12/22/">22</a></td>
          <td class="col-production"><div class="react-component" data-item-slug="parasite" data-item-name="Parasite (2019)" data-item-year="2019"></div></td>
          <td class="col-actions" data-film-slug="parasite" data-film-name="Parasite" data-film-release-year="2019"></td>
        </tr>
        <tr class="diary-entry-row" data-viewing-id="2">
          <td class="col-daydate"><a href="/camille/diary/films/for/2025/01/05/">5</a></td>
          <td class="col-production"><div class="react-component" data-item-slug="heat-1995" data-item-name="Heat (1995)"></div></td>
        </tr>
      </tbody></table>`;
    const { entries, hasMore } = parseDiaryPage(diary);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ slug: "parasite", title: "Parasite", year: 2019, date: "2026-12-22" });
    expect(entries[1]).toMatchObject({ slug: "heat-1995", title: "Heat", year: 1995, date: "2025-01-05" });
    expect(hasMore).toBe(false);
    expect(parseDiaryPage("<html><body>Rien</body></html>")
  .entries).toHaveLength(0);
  });

  test("parse le profil (nom, bio, avatar)", () => {
    const profile = parseProfilePage(`
      <h1 class="person-display-name js-display-name">
        <span class="displayname tooltip" title="camille"><span class="label">Camille</span></span>
        <span class="tail"><span class="badge -patron">Patron</span></span>
      </h1>
      <div class="profile-avatar">
        <span class="avatar -a110 -large"><img src="https://a.ltrbxd.com/avatar.jpg" alt="Camille" /></span>
      </div>
      <meta name="description" content="camille uses Letterboxd to share film reviews. 412 films watched. Bio: Ciné lent et coréen." />
      <a href="/camille/films/" class="thousands"><span class="value">3,495</span></a>
    `);
    expect(profile.displayName).toBe("Camille");
    expect(profile.bio).toBe("Ciné lent et coréen.");
    expect(profile.filmsCount).toBe("3495");
    expect(profile.avatarUrl).toContain("avatar.jpg");
  });
});
