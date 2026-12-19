-- Titres exclus des propositions par un invité ou un compte.
CREATE TABLE "ExcludedTitle" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "tmdbId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "year" INTEGER,
    "poster" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExcludedTitle_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ExcludedTitle_ownerId_kind_tmdbId_key" ON "ExcludedTitle"("ownerId", "kind", "tmdbId");
CREATE INDEX "ExcludedTitle_ownerId_idx" ON "ExcludedTitle"("ownerId");
