-- CreateTable
CREATE TABLE "Profile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "displayName" TEXT,
    "avatarUrl" TEXT,
    "bio" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "totalCount" INTEGER,
    "historyRead" INTEGER NOT NULL DEFAULT 0,
    "historyComplete" BOOLEAN NOT NULL DEFAULT true,
    "watchedKeys" TEXT NOT NULL DEFAULT '[]',
    "excludedCount" INTEGER NOT NULL DEFAULT 0,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastError" TEXT
);

-- CreateTable
CREATE TABLE "Entry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "tmdbId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "year" INTEGER,
    "rating" REAL,
    "watchedAt" TEXT,
    "poster" TEXT,
    "genres" TEXT NOT NULL DEFAULT '[]',
    "countryCode" TEXT,
    "countryName" TEXT,
    "director" TEXT,
    CONSTRAINT "Entry_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WatchItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "tmdbId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "year" INTEGER,
    "poster" TEXT,
    "genres" TEXT NOT NULL DEFAULT '[]',
    "countryName" TEXT,
    CONSTRAINT "WatchItem_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Suggestion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "tmdbId" INTEGER NOT NULL,
    "mediaKind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "year" INTEGER,
    "poster" TEXT,
    "overview" TEXT,
    "genres" TEXT NOT NULL DEFAULT '[]',
    "countryCode" TEXT,
    "countryName" TEXT,
    "director" TEXT,
    "providers" TEXT NOT NULL DEFAULT '[]',
    "score" INTEGER NOT NULL DEFAULT 0,
    "inWatchlist" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT NOT NULL,
    "common" TEXT NOT NULL,
    "seedTmdbId" INTEGER,
    "seedTitle" TEXT,
    "seedRating" REAL,
    "voteAverage" REAL NOT NULL DEFAULT 0,
    "voteCount" INTEGER NOT NULL DEFAULT 0,
    "popularity" REAL NOT NULL DEFAULT 0,
    "tmdbLink" TEXT,
    CONSTRAINT "Suggestion_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TmdbCache" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Prefs" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "platforms" TEXT NOT NULL DEFAULT '[]',
    "mode" TEXT NOT NULL DEFAULT 'all',
    "filmSource" TEXT,
    "tvSource" TEXT,
    "filmUsername" TEXT,
    "tvUsername" TEXT,
    "filmProfileId" TEXT,
    "tvProfileId" TEXT,
    "includeWatchlist" BOOLEAN NOT NULL DEFAULT false
);

-- CreateIndex
CREATE UNIQUE INDEX "Profile_kind_source_username_key" ON "Profile"("kind", "source", "username");

-- CreateIndex
CREATE INDEX "Entry_profileId_idx" ON "Entry"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "Entry_profileId_tmdbId_key" ON "Entry"("profileId", "tmdbId");

-- CreateIndex
CREATE UNIQUE INDEX "WatchItem_profileId_tmdbId_key" ON "WatchItem"("profileId", "tmdbId");

-- CreateIndex
CREATE INDEX "Suggestion_profileId_idx" ON "Suggestion"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "Suggestion_profileId_tmdbId_key" ON "Suggestion"("profileId", "tmdbId");

