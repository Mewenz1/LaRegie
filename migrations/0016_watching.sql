-- Séries commencées mais pas terminées (réponse « Non » à « Vus en entier ? »).
ALTER TABLE "Entry" ADD COLUMN "watching" BOOLEAN NOT NULL DEFAULT false;
