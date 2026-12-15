-- Marque les profils « notes » dont les préférences restent à recalculer.
ALTER TABLE "Profile" ADD COLUMN "prefsDirty" BOOLEAN NOT NULL DEFAULT false;
