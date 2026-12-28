-- Films vus au cinéma, souvenir de séance et objectif annuel de séances.
ALTER TABLE "Entry" ADD COLUMN "cinema" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Entry" ADD COLUMN "cinemaNote" TEXT;
ALTER TABLE "Prefs" ADD COLUMN "cinemaGoal" INTEGER;
