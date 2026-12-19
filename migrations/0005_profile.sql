-- Profil : favoris choisis et image de fond (compte).
ALTER TABLE "Account" ADD COLUMN "filmFavourites" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Account" ADD COLUMN "tvFavourites" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Account" ADD COLUMN "filmBackdrop" TEXT;
ALTER TABLE "Account" ADD COLUMN "tvBackdrop" TEXT;
