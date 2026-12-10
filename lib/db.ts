import { PrismaClient } from "@prisma/client";
import { PrismaD1 } from "@prisma/adapter-d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type D1Binding = ConstructorParameters<typeof PrismaD1>[0];

let client: PrismaClient | undefined;

/** Base D1 attachée au Worker (voir la section d1_databases de wrangler.jsonc). */
function d1Binding(): D1Binding | null {
  try {
    const env = getCloudflareContext()?.env as { DB?: unknown } | undefined;
    return (env?.DB as D1Binding | undefined) ?? null;
  } catch {
    // Hors Worker : développement local ou build.
    return null;
  }
}

function build(): PrismaClient {
  const binding = d1Binding();
  if (binding) return new PrismaClient({ adapter: new PrismaD1(binding) });
  // Local : fichier SQLite (DATABASE_URL="file:./dev.db").
  return new PrismaClient({ log: ["error"] });
}

function getClient(): PrismaClient {
  if (!client) client = build();
  return client;
}

/**
 * Client Prisma créé au premier accès : D1 sur Cloudflare Workers, SQLite en local.
 * L'accès est différé car le binding D1 n'existe que pendant une requête.
 */
export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const real = getClient() as unknown as Record<string | symbol, unknown>;
    const value = real[prop];
    return typeof value === "function" ? value.bind(real) : value;
  },
});
