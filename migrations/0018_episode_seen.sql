-- Épisodes marqués « vus » un par un, par propriétaire.
CREATE TABLE "EpisodeSeen" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "tmdbId" INTEGER NOT NULL,
    "season" INTEGER NOT NULL,
    "episode" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EpisodeSeen_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EpisodeSeen_ownerId_tmdbId_season_episode_key" ON "EpisodeSeen"("ownerId", "tmdbId", "season", "episode");
CREATE INDEX "EpisodeSeen_ownerId_tmdbId_idx" ON "EpisodeSeen"("ownerId", "tmdbId");
