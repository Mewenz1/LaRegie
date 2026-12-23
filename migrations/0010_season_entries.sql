-- Notes et dates de fin par saison de série.
CREATE TABLE "SeasonEntry" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "tmdbId" INTEGER NOT NULL,
    "season" INTEGER NOT NULL,
    "rating" DOUBLE PRECISION,
    "watchedAt" TEXT,
    CONSTRAINT "SeasonEntry_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SeasonEntry_profileId_tmdbId_season_key" ON "SeasonEntry"("profileId", "tmdbId", "season");
CREATE INDEX "SeasonEntry_profileId_tmdbId_idx" ON "SeasonEntry"("profileId", "tmdbId");
