import { purgeOldCaches } from "../lib/cache-purge";
import { db } from "../lib/db";

/** Supprime les anciennes clés de la table TmdbCache. À lancer avec DATABASE_URL du bon environnement. */
const result = await purgeOldCaches();
console.log(
  `Cache purgé : ${result.deletedOldVersions} ancienne(s) version(s), ${result.deletedExpired} entrée(s) expirée(s).`,
);
await db.$disconnect().catch(() => undefined);
