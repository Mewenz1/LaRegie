-- Hauteur du bandeau de fond du profil (en pixels).
ALTER TABLE "Account" ADD COLUMN "backdropHeight" INTEGER NOT NULL DEFAULT 320;
