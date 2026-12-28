-- Choix du titre évolutif et du badge affichés à côté du pseudo.
ALTER TABLE "Account" ADD COLUMN "shownTitle" TEXT;
ALTER TABLE "Account" ADD COLUMN "shownBadge" TEXT;
