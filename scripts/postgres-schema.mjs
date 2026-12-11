// Génère prisma/schema.postgres.prisma à partir de prisma/schema.prisma.
// Le schéma SQLite reste la source unique : seul le provider change.
// Utilisé par `vercel-build` (Vercel + Neon) et `db:pg:push`.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../prisma/schema.prisma", import.meta.url));
const target = fileURLToPath(new URL("../prisma/schema.postgres.prisma", import.meta.url));

const schema = await readFile(source, "utf8");
const postgres = schema.replace('provider = "sqlite"', 'provider = "postgresql"');

if (postgres === schema) {
  throw new Error('prisma/schema.prisma : `provider = "sqlite"` introuvable.');
}

await writeFile(target, postgres);
console.log("prisma/schema.postgres.prisma : généré (provider = postgresql).");
