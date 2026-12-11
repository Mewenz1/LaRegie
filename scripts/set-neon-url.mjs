// Écrit l'URL Postgres dans .env (DATABASE_URL) sans l'afficher.
// Usage : DATABASE_URL_PG="postgresql://..." bun scripts/set-neon-url.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const url = process.env.DATABASE_URL_PG?.trim();
if (!url) {
  console.error("DATABASE_URL_PG absent.");
  process.exit(1);
}
// Prisma refuse les paramètres libpq inconnus : on ne garde que sslmode.
const clean = url.replace(/[&?]channel_binding=[^&]*/g, "");

const line = `DATABASE_URL="${clean}"`;
const path = ".env";
let text = existsSync(path) ? readFileSync(path, "utf8") : "";
if (/^DATABASE_URL=.*$/m.test(text)) text = text.replace(/^DATABASE_URL=.*$/m, line);
else text = text.trimEnd() + `\n${line}\n`;

writeFileSync(path, text);
console.log("DATABASE_URL mis à jour dans .env (valeur masquée).");
