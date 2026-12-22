-- Affiche personnalisée choisie par un compte (ou un invité) pour un titre.
CREATE TABLE "PosterOverride" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "tmdbId" INTEGER NOT NULL,
    "poster" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PosterOverride_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PosterOverride_ownerId_kind_tmdbId_key" ON "PosterOverride"("ownerId", "kind", "tmdbId");
CREATE INDEX "PosterOverride_ownerId_idx" ON "PosterOverride"("ownerId");
