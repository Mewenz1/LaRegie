-- Série « ne plus suivre » : reste dans Vus avec ses notes, retirée d'En cours et d'À l'arrêt.
ALTER TABLE "Entry" ADD COLUMN "untracked" BOOLEAN NOT NULL DEFAULT false;
