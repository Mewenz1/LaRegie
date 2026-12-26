-- Nombre de visionnages supplémentaires (revoir un titre).
ALTER TABLE "Entry" ADD COLUMN "rewatchCount" INTEGER NOT NULL DEFAULT 0;
