-- Cache des prochaines saisons de séries (page Prochainement).
CREATE TABLE "SeriesSchedule" (
    "tmdbId" INTEGER NOT NULL,
    "status" TEXT,
    "nextSeason" INTEGER,
    "nextAirDate" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SeriesSchedule_pkey" PRIMARY KEY ("tmdbId")
);
