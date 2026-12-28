-- Choix séparés des titres et badges pour l'espace séries.
ALTER TABLE "Account" ADD COLUMN "shownTvTitle" TEXT;
ALTER TABLE "Account" ADD COLUMN "shownTvBadge" TEXT;
