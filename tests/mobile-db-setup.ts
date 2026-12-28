/**
 * Prépare une copie de la base locale pour les tests d'affichage mobile.
 * La base d'origine (prisma/dev.db) n'est jamais modifiée.
 *
 * Usage : bun run tests/mobile-db-setup.ts
 * Puis mettre le schéma à jour sur la copie :
 *   DATABASE_URL="file:./mobile-test.db" bunx prisma db push --skip-generate
 * Puis lancer le serveur avec DATABASE_URL="file:./mobile-test.db".
 */
import { Database } from "bun:sqlite";
import { copyFileSync, existsSync, rmSync } from "node:fs";

/** Invité de test avec de vrais profils (bouton « Détail » affiché dans le panneau). */
export const REAL_TOKEN = "11111111111111111111111111111111";
/** Invité de test avec les profils de démonstration (réponses rapides, sans réseau). */
export const DEMO_TOKEN = "22222222222222222222222222222222";

const source = "prisma/dev.db";
const target = "prisma/mobile-test.db";

if (!existsSync(source)) {
  console.error(`Base introuvable : ${source}`);
  process.exit(1);
}
if (existsSync(target)) rmSync(target);
copyFileSync(source, target);

const db = new Database(target);
const upsert = db.prepare(
  `INSERT INTO Prefs (id, platforms, mode, includeWatchlist, filmProfileId, tvProfileId)
   VALUES (?, '[]', 'all', 0, ?, ?)
   ON CONFLICT(id) DO UPDATE SET
     platforms = '[]', mode = 'all', includeWatchlist = 0,
     filmProfileId = excluded.filmProfileId, tvProfileId = excluded.tvProfileId`,
);
upsert.run(`g_${REAL_TOKEN}`, "film-letterboxd-sam", "tv-serializd-Mewenz");
upsert.run(`g_${DEMO_TOKEN}`, "demo-film", "demo-tv");
// Agenda : date trois films du profil réel (invité 1111…) pour l'affichage mobile.
const dateEntry = db.prepare(
  `UPDATE Entry SET watchedAt = ?
   WHERE id = (SELECT id FROM Entry WHERE profileId = ? ORDER BY id DESC LIMIT 1 OFFSET ?)`,
);
["2026-12-27", "2026-12-20", "2026-12-12"].forEach((day, i) => dateEntry.run(day, "film-letterboxd-sam", i));
db.close();

console.log(`Base de test prête : ${target}`);
