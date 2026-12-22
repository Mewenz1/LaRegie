-- Watchlist d'un invité ou d'un compte : titres à voir plus tard.
CREATE TABLE "WatchlistItem" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "tmdbId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "year" INTEGER,
    "poster" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WatchlistItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WatchlistItem_ownerId_kind_tmdbId_key" ON "WatchlistItem"("ownerId", "kind", "tmdbId");
CREATE INDEX "WatchlistItem_ownerId_idx" ON "WatchlistItem"("ownerId");
