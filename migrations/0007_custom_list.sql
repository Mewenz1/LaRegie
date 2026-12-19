-- Liste de recommandations personnalisée du profil (10 titres max, par espace).
ALTER TABLE "Account" ADD COLUMN "filmList" TEXT;
ALTER TABLE "Account" ADD COLUMN "tvList" TEXT;
