-- Séries mises « à l'arrêt » : commencées, pas terminées, mais on ne les regarde plus.
ALTER TABLE "Entry" ADD COLUMN "stopped" BOOLEAN NOT NULL DEFAULT false;
