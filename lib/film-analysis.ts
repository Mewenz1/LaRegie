import type { EnrichedTitle, MediaKind } from "./types";

/**
 * Analyse d'un titre vu, écrite à partir des données du profil.
 * Aucun appel réseau, aucun texte inventé : les chiffres viennent des entrées
 * et, quand TMDB répond, de la note du public.
 */

export type FilmAnalysis = {
  verdict: string;
  paragraphs: string[];
  facts: { label: string; value: string }[];
};

function count(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;
}

/** Note sur 10 -> « 8,5/10 » (entier sans décimale). */
export function formatNote10(value: number) {
  const rounded = Math.round(value * 10) / 10;
  const text = Number.isInteger(rounded)
    ? rounded.toLocaleString("fr-FR")
    : rounded.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${text}/10`;
}

/** Durée d'un film en minutes -> « 1 h 52 » (ou « 52 min » sous une heure). */
export function formatRuntime(minutes: number) {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

/** « 8 saisons · 177 épisodes » (seulement les valeurs connues). */
export function formatSeriesLength(seasons: number | null, episodes: number | null) {
  const parts: string[] = [];
  if (seasons && seasons > 0) parts.push(count(seasons, "saison", "saisons"));
  if (episodes && episodes > 0) parts.push(count(episodes, "épisode", "épisodes"));
  return parts.join(" · ");
}

/** Note sur 10 -> « 8,5 » (entier sans décimale). */
function bareNote(value: number) {
  return formatNote10(value).replace("/10", "");
}

export function analyzeTitle(
  entry: EnrichedTitle,
  entries: EnrichedTitle[],
  consensus: { voteAverage: number; voteCount: number } | null = null,
  kind: MediaKind = "film",
): FilmAnalysis {
  const isFilm = kind === "film";
  const one = isFilm ? "film" : "série";
  const many = isFilm ? "films" : "séries";
  const notéOne = isFilm ? "film noté" : "série notée";
  const notéMany = isFilm ? "films notés" : "séries notées";
  const vuOne = isFilm ? "film vu" : "série vue";
  const vuMany = isFilm ? "films vus" : "séries vues";
  const otherOne = isFilm ? "autre film" : "autre série";
  const otherMany = isFilm ? "autres films" : "autres séries";
  const thisOne = isFilm ? "ce film" : "cette série";
  const thisUpper = isFilm ? "Ce film" : "Cette série";

  const rated = entries.filter((e) => e.rating != null);
  const inHistory = entries.some((e) => e.tmdbId === entry.tmdbId);
  const average = rated.length ? rated.reduce((sum, e) => sum + (e.rating ?? 0), 0) / rated.length : null;
  const rating = entry.rating;
  const below = rating != null ? rated.filter((e) => (e.rating ?? 0) < rating).length : 0;
  const percentile = rating != null && rated.length ? Math.round((below / rated.length) * 100) : null;

  const verdict =
    rating == null
      ? inHistory
        ? "Vu, non noté"
        : "Non vu, non noté"
      : average == null
        ? "Ta note"
        : rating >= average + 1.5
          ? "Coup de cœur"
          : rating >= average + 0.5
            ? "Au-dessus de ta moyenne"
            : rating > average - 0.5
              ? "Dans ta moyenne"
              : "Sous ta moyenne";

  // 1. La note personnelle, comparée à la moyenne du profil.
  const favoriteWord = isFilm ? "l'un" : "l'une";
  const note =
    rating != null && average != null
      ? `Tu lui as mis ${formatNote10(rating)}. Ta moyenne est de ${formatNote10(average)} sur ${count(rated.length, notéOne, notéMany)}. ${
          percentile != null && percentile > 0
            ? `${thisUpper} passe devant ${percentile} % de tes notes.`
            : `C'est ${favoriteWord} de tes ${many} les moins noté${isFilm ? "s" : "es"}.`
        }`
      : rating != null
        ? `Tu lui as mis ${formatNote10(rating)}. Tu n'as pas encore assez de notes pour comparer.`
        : inHistory
          ? `Tu n'as pas noté ${thisOne}. ${isFilm ? "Il figure" : "Elle figure"} parmi tes ${count(entries.length, vuOne, vuMany)}, mais ${isFilm ? "il" : "elle"} ne compte pas dans ta moyenne.`
          : `Tu n'as pas vu ${thisOne} et tu ne l'as pas ${isFilm ? "noté" : "notée"}. ${isFilm ? "Marque-le vu" : "Marque-la vue"} sans note ou donne-lui des étoiles si ${isFilm ? "il" : "elle"} t'intéresse.`;

  // 2. Sa place dans tes goûts : genres, réalisateur/créateur, pays.
  const genreParts = entry.genres
    .map((g) => ({ name: g, n: entries.filter((e) => e.genres.includes(g)).length }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 2)
    .map((g) => `${g.name} (${count(g.n, one, many)})`);
  const directorCount = entry.director ? entries.filter((e) => e.director === entry.director).length : 0;
  const countryCount = entry.countryName ? entries.filter((e) => e.countryName === entry.countryName).length : 0;
  const tasteParts: string[] = [];
  if (genreParts.length) tasteParts.push(`Genres : ${genreParts.join(", ")} dans ton historique.`);
  if (entry.director && directorCount > 1) {
    tasteParts.push(`Tu as ${count(directorCount - 1, otherOne, otherMany)} ${isFilm ? "de" : "de"} ${entry.director}.`);
  } else if (entry.director && directorCount === 1) {
    tasteParts.push(`C'est ${isFilm ? "ton seul film" : "ta seule série"} de ${entry.director}.`);
  }
  if (entry.countryName && countryCount > 1) {
    tasteParts.push(`Pays d'origine : ${entry.countryName}, ${count(countryCount, one, many)} de ce pays dans ton historique.`);
  }
  const taste = tasteParts.length
    ? tasteParts.join(" ")
    : `TMDB n'a pas donné de genre ni de pays pour ${thisOne}, ${isFilm ? "il reste" : "elle reste"} hors des statistiques de goût.`;

  // 3. Toi face au public TMDB.
  let publicNote: string;
  if (consensus && consensus.voteCount >= 20 && consensus.voteAverage > 0) {
    const gap = rating != null ? rating - consensus.voteAverage : null;
    const compare =
      gap == null
        ? inHistory
          ? `${isFilm ? "Il est" : "Elle est"} dans ton historique sans note de ta part.`
          : `${isFilm ? "Il n'est pas" : "Elle n'est pas"} dans ton historique.`
        : gap >= 0.8
          ? `Tu es plus généreux que le public (+${bareNote(gap)}).`
          : gap <= -0.8
            ? `Tu es plus sévère que le public (−${bareNote(-gap)}).`
            : "Tu es proche du public.";
    publicNote = `TMDB lui donne ${formatNote10(consensus.voteAverage)} sur ${count(consensus.voteCount, "vote")}. ${compare}`;
  } else {
    publicNote = `TMDB n'a pas assez de votes pour ${thisOne}, il n'y a pas de note du public à comparer.`;
  }

  const facts: { label: string; value: string }[] = [
    { label: "Année", value: entry.year ? String(entry.year) : "—" },
    { label: "Genres", value: entry.genres.length ? entry.genres.join(" · ") : "—" },
    { label: "Pays", value: entry.countryName ?? "—" },
    { label: isFilm ? "Réalisation" : "Création", value: entry.director ?? "—" },
    { label: "Ta note", value: rating != null ? formatNote10(rating) : "Non noté" },
    {
      label: "Note TMDB",
      value: consensus && consensus.voteCount >= 20 && consensus.voteAverage > 0 ? formatNote10(consensus.voteAverage) : "—",
    },
  ];

  return { verdict, paragraphs: [note, taste, publicNote], facts };
}

export function analyzeFilm(
  entry: EnrichedTitle,
  entries: EnrichedTitle[],
  consensus: { voteAverage: number; voteCount: number } | null = null,
): FilmAnalysis {
  return analyzeTitle(entry, entries, consensus, "film");
}
