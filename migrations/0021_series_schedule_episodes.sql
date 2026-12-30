-- Prochain épisode, saison sans date et plateformes dans le cache Prochainement.
ALTER TABLE "SeriesSchedule" ADD COLUMN "undatedSeason" INTEGER;
ALTER TABLE "SeriesSchedule" ADD COLUMN "nextEpSeason" INTEGER;
ALTER TABLE "SeriesSchedule" ADD COLUMN "nextEpNumber" INTEGER;
ALTER TABLE "SeriesSchedule" ADD COLUMN "nextEpAirDate" TEXT;
ALTER TABLE "SeriesSchedule" ADD COLUMN "providers" TEXT NOT NULL DEFAULT '[]';
