-- Coup de cœur manuel (like Letterboxd).
ALTER TABLE "Entry" ADD COLUMN "favorite" BOOLEAN NOT NULL DEFAULT false;
