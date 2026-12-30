-- Entrée de série ajoutée uniquement par les cases « vu » d'épisodes.
ALTER TABLE "Entry" ADD COLUMN "autoWatching" BOOLEAN NOT NULL DEFAULT false;
