import { buildAffinities, scoreCandidate } from "./recommend";
import { platformLabel } from "./providers";
import type { Provider } from "./types";

/**
 * Données de démonstration : aucun appel réseau, clé TMDB inutile.
 * Les affiches sont absentes volontairement : l'interface dessine une couverture typographique.
 * Les scores et raisons suivent la même formule que le moteur réel.
 */

type DemoEntry = [title: string, year: number, rating: number, genres: string[], country: string];
type DemoSuggestion = [title: string, year: number, genres: string[], country: string, providers: string[], seedTitle: string, score: number, overview: string];

export const DEMO_FILM_PROFILE = {
  username: "camille",
  displayName: "Camille",
  bio: "Cinéma lent, films coréens et SF à idées. Je note peu, mais fort.",
  entries: [
    ["Portrait de la jeune fille en feu", 2019, 10, ["Drame", "Romance"], "France"],
    ["Parasite", 2019, 10, ["Thriller", "Drame", "Comédie"], "Corée du Sud"],
    ["Anatomie d'une chute", 2023, 9, ["Drame", "Thriller"], "France"],
    ["Oldboy", 2003, 9, ["Thriller", "Mystère", "Action"], "Corée du Sud"],
    ["Memories of Murder", 2003, 9, ["Crime", "Thriller", "Drame"], "Corée du Sud"],
    ["Burning", 2018, 8.5, ["Drame", "Mystère", "Thriller"], "Corée du Sud"],
    ["Drive My Car", 2021, 9, ["Drame", "Romance"], "Japon"],
    ["Aftersun", 2022, 9, ["Drame"], "Royaume-Uni"],
    ["Dune : Deuxième partie", 2024, 9, ["Science-fiction", "Aventure", "Action"], "États-Unis"],
    ["The Substance", 2024, 8.5, ["Horreur", "Science-fiction", "Drame"], "France"],
    ["Midsommar", 2019, 8, ["Horreur", "Drame", "Mystère"], "États-Unis"],
    ["The Lighthouse", 2019, 8, ["Horreur", "Drame", "Thriller"], "États-Unis"],
    ["Alien", 1979, 9, ["Horreur", "Science-fiction"], "États-Unis"],
    ["Mulholland Drive", 2001, 9, ["Mystère", "Thriller", "Drame"], "États-Unis"],
    ["Everything Everywhere All at Once", 2022, 8.5, ["Science-fiction", "Comédie", "Aventure"], "États-Unis"],
    ["La Haine", 1995, 9, ["Drame", "Crime"], "France"],
    ["Le Samouraï", 1967, 8.5, ["Crime", "Thriller", "Drame"], "France"],
    ["Cléo de 5 à 7", 1962, 8, ["Drame"], "France"],
    ["Past Lives", 2023, 8.5, ["Romance", "Drame"], "États-Unis"],
    ["Perfect Days", 2023, 8.5, ["Drame"], "Japon"],
    ["Roma", 2018, 8, ["Drame"], "Mexique"],
    ["Bacurau", 2019, 8, ["Thriller", "Western", "Science-fiction"], "Brésil"],
    ["Mad Max: Fury Road", 2015, 8.5, ["Action", "Aventure", "Science-fiction"], "États-Unis"],
    ["Spider-Man: Across the Spider-Verse", 2023, 9, ["Animation", "Aventure", "Action"], "États-Unis"],
    ["Le Voyage de Chihiro", 2001, 9, ["Animation", "Fantastique", "Aventure"], "Japon"],
    ["Do the Right Thing", 1989, 8.5, ["Drame", "Comédie", "Crime"], "États-Unis"],
  ] as DemoEntry[],
  suggestions: [
    ["Get Out", 2017, ["Horreur", "Thriller", "Mystère"], "États-Unis", ["netflix", "prime"], "Midsommar", 94, "Un couple blanc, une famille trop accueillante, et une horreur sociale qui se referme lentement."],
    ["Titane", 2021, ["Horreur", "Drame", "Science-fiction"], "France", ["canal", "mubi"], "The Substance", 91, "Une body horror française sur le corps, l'amour et la transformation."],
    ["The Witch", 2015, ["Horreur", "Drame", "Mystère"], "États-Unis", ["prime", "mubi"], "The Lighthouse", 88, "Une famille puritaine livrée au doute et à la forêt. Une horreur de langage et de lumière."],
    ["Cure", 1997, ["Horreur", "Thriller", "Mystère"], "Japon", ["mubi", "arte"], "Drive My Car", 86, "Un thriller hypnotique où le mal se transmet comme une suggestion."],
    ["Decision to Leave", 2022, ["Mystère", "Romance", "Thriller"], "Corée du Sud", ["mubi", "canal"], "Oldboy", 96, "Un flic, une veuve, et une enquête qui devient une histoire d'amour impossible."],
    ["The Handmaiden", 2016, ["Thriller", "Drame", "Romance"], "Corée du Sud", ["prime", "canal"], "Memories of Murder", 93, "Une escroquerie en trois mouvements, sensuelle et vertigineuse."],
    ["Poetry", 2010, ["Drame"], "Corée du Sud", ["mubi", "arte"], "Burning", 90, "Une grand-mère apprend à écrire un poème pendant que le monde se dérobe."],
    ["A Taxi Driver", 2017, ["Drame", "Action", "Histoire"], "Corée du Sud", ["netflix", "prime"], "Parasite", 85, "Les heures sombres de Gwangju vues par un chauffeur ordinaire."],
    ["Arrival", 2016, ["Science-fiction", "Drame", "Mystère"], "États-Unis", ["prime", "paramount"], "Dune : Deuxième partie", 92, "Une linguiste face à des visiteurs dont le langage change la perception du temps."],
    ["Blade Runner 2049", 2017, ["Science-fiction", "Drame", "Mystère"], "États-Unis", ["netflix", "canal"], "Dune : Deuxième partie", 89, "Une SF contemplative sur la mémoire, l'image et ce qui reste de l'humain."],
    ["Annihilation", 2018, ["Science-fiction", "Horreur", "Mystère"], "États-Unis", ["prime", "paramount"], "Alien", 87, "Une zone qui réécrit le vivant, filmée comme un rêve lucide."],
    ["Ex Machina", 2015, ["Science-fiction", "Thriller", "Drame"], "Royaume-Uni", ["prime"], "Alien", 84, "Trois corps dans une maison isolée, et une intelligence qui apprend à mentir."],
    ["La Chimera", 2023, ["Drame", "Aventure", "Fantastique"], "Italie", ["mubi", "canal"], "Portrait de la jeune fille en feu", 90, "Des pilleurs d'antiquités, un amour perdu, une Italie de terre et de tombeaux."],
    ["The Worst Person in the World", 2021, ["Drame", "Romance", "Comédie"], "Norvège", ["mubi"], "Past Lives", 88, "Douze chapitres d'une vie amoureuse qui cherche sa forme."],
    ["Close", 2022, ["Drame"], "Belgique", ["mubi", "canal"], "Aftersun", 87, "Une amitié d'enfance brisée, filmée à hauteur d'épaule."],
    ["Tár", 2022, ["Drame", "Musique"], "États-Unis", ["prime", "canal"], "Anatomie d'une chute", 85, "Une cheffe d'orchestre, son pouvoir, et un abîme qui s'ouvre sous la musique."],
    ["The Zone of Interest", 2023, ["Histoire", "Drame", "Guerre"], "Royaume-Uni", ["canal", "prime"], "Anatomie d'une chute", 91, "La banalité d'une famille nazie, cadrée au ras du mur."],
    ["Les Graines du figuier sauvage", 2024, ["Drame", "Thriller"], "Iran", ["mubi"], "Aftersun", 86, "Un juge et sa famille quand la rue devient une menace intérieure."],
    ["Le Garçon et le Héron", 2023, ["Animation", "Fantastique", "Aventure"], "Japon", ["netflix"], "Le Voyage de Chihiro", 93, "Miyazaki filme le deuil comme un monde derrière le monde."],
    ["Wolfwalkers", 2020, ["Animation", "Aventure", "Famille"], "Irlande", ["appletv", "francetv"], "Spider-Man: Across the Spider-Verse", 82, "Une animation dessinée à la main, sauvage et politique."],
    ["Un prophète", 2009, ["Crime", "Drame", "Thriller"], "France", ["netflix", "francetv"], "La Haine", 89, "Un prisonnier qui apprend le pouvoir, cellule par cellule."],
    ["Heat", 1995, ["Crime", "Thriller", "Drame"], "États-Unis", ["prime", "canal"], "Le Samouraï", 87, "Le flic et le braqueur, même code, même solitude urbaine."],
    ["The Big Lebowski", 1998, ["Comédie", "Crime", "Mystère"], "États-Unis", ["prime", "ocs"], "Do the Right Thing", 80, "Un détective de canapé, une histoire de tapis, un humour de dérive."],
    ["En liberté !", 2018, ["Comédie", "Crime", "Drame"], "France", ["canal", "francetv"], "La Haine", 79, "Une comédie policière qui lâche ses personnages dans le réel."],
    ["Furiosa : une saga Mad Max", 2024, ["Action", "Aventure", "Science-fiction"], "Australie", ["max", "canal"], "Mad Max: Fury Road", 88, "Une mécanique de débâcle, de poursuite et de survie, au grain du désert."],
    ["In the Mood for Love", 2000, ["Romance", "Drame"], "Hong Kong", ["mubi", "canal"], "Portrait de la jeune fille en feu", 94, "Deux voisins, un amour retenu, des couloirs et des tissus."],
    ["Carol", 2015, ["Romance", "Drame"], "Royaume-Uni", ["mubi", "arte"], "Portrait de la jeune fille en feu", 92, "Un amour impossible filmé avec une élégance de vitrine et de vertige."],
    ["Sans soleil", 1983, ["Documentaire", "Drame"], "France", ["mubi", "arte"], "Cléo de 5 à 7", 81, "Une lettre-film sur le temps, le Japon et la mémoire des images."],
    ["Grizzly Man", 2005, ["Documentaire"], "États-Unis", ["mubi", "arte"], "Roma", 80, "Un homme, des ours, et une caméra qui filme l'obsession."],
    ["The Power of the Dog", 2021, ["Western", "Drame"], "Nouvelle-Zélande", ["netflix"], "Bacurau", 84, "Un western qui retourne la virilité comme un gant."],
    ["The Green Knight", 2021, ["Fantastique", "Aventure", "Drame"], "États-Unis", ["prime", "mubi"], "The Lighthouse", 83, "Un conte arthurien de brume, de désir et de décapitation."],
    ["1917", 2019, ["Guerre", "Drame", "Action"], "Royaume-Uni", ["netflix", "prime"], "Dune : Deuxième partie", 82, "Deux soldats, un plan-séquence, la guerre au ras du sol."],
    ["Whiplash", 2014, ["Drame", "Musique"], "États-Unis", ["netflix", "prime"], "Tár", 81, "Un batteur, un professeur, et la violence de l'excellence."],
  ] as DemoSuggestion[],
};

export const DEMO_TV_PROFILE = {
  username: "camille",
  displayName: "Camille",
  bio: "Séries chorales, science-fiction mélancolique et humour anglais.",
  entries: [
    ["The Sopranos", 1999, 10, ["Drame", "Crime"], "États-Unis"],
    ["Breaking Bad", 2008, 10, ["Drame", "Crime", "Thriller"], "États-Unis"],
    ["Succession", 2018, 9.5, ["Drame", "Comédie"], "États-Unis"],
    ["Fleabag", 2016, 9, ["Comédie", "Drame"], "Royaume-Uni"],
    ["Dark", 2017, 9, ["Science-fiction", "Mystère", "Drame"], "Allemagne"],
    ["Severance", 2022, 9, ["Science-fiction", "Thriller", "Drame"], "États-Unis"],
    ["Arcane", 2021, 9, ["Animation", "Science-fiction", "Action"], "États-Unis"],
    ["Pachinko", 2022, 9, ["Drame"], "États-Unis"],
    ["Le Bureau des légendes", 2015, 9, ["Thriller", "Drame"], "France"],
    ["Chernobyl", 2019, 9, ["Drame", "Histoire"], "États-Unis"],
    ["Barry", 2018, 8.5, ["Comédie", "Crime", "Drame"], "États-Unis"],
    ["Normal People", 2020, 8.5, ["Romance", "Drame"], "Irlande"],
    ["Shōgun", 2024, 9, ["Drame", "Histoire", "Guerre"], "États-Unis"],
    ["The Bear", 2022, 8.5, ["Comédie", "Drame"], "États-Unis"],
    ["Twin Peaks", 1990, 9, ["Mystère", "Drame", "Horreur"], "États-Unis"],
    ["Dix pour cent", 2015, 8, ["Comédie", "Drame"], "France"],
  ] as DemoEntry[],
  suggestions: [
    ["The Leftovers", 2014, ["Drame", "Science-fiction", "Mystère"], "États-Unis", ["max", "prime"], "The Sopranos", 95, "Après une disparition collective, une ville apprend à vivre avec l'absence."],
    ["The Wire", 2002, ["Crime", "Drame", "Thriller"], "États-Unis", ["max", "prime"], "Breaking Bad", 94, "Baltimore, ses institutions, et la façon dont chacune fabrique les autres."],
    ["Better Call Saul", 2015, ["Crime", "Drame"], "États-Unis", ["netflix"], "Breaking Bad", 93, "La lente fabrication d'un homme qui choisit enfin son pire moi."],
    ["Mad Men", 2007, ["Drame"], "États-Unis", ["prime", "canal"], "Succession", 90, "Une famille de publicitaires, le pouvoir et les années 1960 qui basculent."],
    ["Six Feet Under", 2001, ["Drame", "Comédie"], "États-Unis", ["max", "prime"], "Succession", 89, "Une entreprise de pompes funèbres, et chaque épisode qui commence par une mort."],
    ["My Brilliant Friend", 2018, ["Drame"], "Italie", ["canal", "arte"], "Pachinko", 91, "Deux amies de Naples, une amitié qui traverse les décennies et les classes."],
    ["The Handmaid's Tale", 2017, ["Science-fiction", "Drame", "Thriller"], "États-Unis", ["canal", "prime"], "Dark", 84, "Une dystopie au présent, filmée comme un cauchemar domestique."],
    ["Devs", 2020, ["Science-fiction", "Mystère", "Thriller"], "États-Unis", ["disney"], "Severance", 88, "Un déterminisme total, et des personnages qui tentent d'y échapper."],
    ["Mr. Robot", 2015, ["Thriller", "Drame", "Crime"], "États-Unis", ["prime"], "Severance", 86, "Un hacker, une dette, une réalité qui se fissure."],
    ["The Americans", 2013, ["Drame", "Thriller"], "États-Unis", ["disney"], "Le Bureau des légendes", 87, "Deux espions soviétiques qui élèvent leurs enfants en Amérique."],
    ["Slow Horses", 2022, ["Thriller", "Comédie", "Drame"], "Royaume-Uni", ["appletv"], "Le Bureau des légendes", 85, "Le renseignement vu par ses ratés, avec un humour très britannique."],
    ["Peaky Blinders", 2013, ["Crime", "Drame"], "Royaume-Uni", ["netflix"], "Breaking Bad", 80, "Un gang de Birmingham qui monte, comme une entreprise."],
    ["Engrenages", 2005, ["Crime", "Drame", "Thriller"], "France", ["francetv", "canal"], "Le Bureau des légendes", 83, "La justice française, du commissariat au tribunal, sans vernis."],
    ["Trapped", 2015, ["Crime", "Mystère", "Thriller"], "Islande", ["arte", "mubi"], "Twin Peaks", 82, "Une petite ville islandaise coupée du monde par la neige et un meurtre."],
    ["Borgen", 2010, ["Drame"], "Danemark", ["arte", "netflix"], "Succession", 84, "Une première ministre, sa famille, et le prix du pouvoir."],
    ["The Underground Railroad", 2021, ["Drame", "Histoire"], "États-Unis", ["prime"], "Pachinko", 86, "Un chemin de fer secret devient une odyssée visuelle et politique."],
    ["Station Eleven", 2021, ["Science-fiction", "Drame"], "États-Unis", ["max", "prime"], "The Leftovers", 88, "Une pandémie, une troupe de théâtre, et la survie par l'art."],
    ["Reservation Dogs", 2021, ["Comédie", "Drame"], "États-Unis", ["disney"], "Barry", 81, "Quatre adolescents dans une réserve, entre deuil et blagues."],
    ["Blue Eye Samurai", 2023, ["Animation", "Action", "Drame"], "États-Unis", ["netflix"], "Arcane", 85, "Un sabre, une vengeance, une animation qui assume le sang et le geste."],
    ["Pluto", 2023, ["Animation", "Science-fiction", "Mystère"], "Japon", ["netflix"], "Arcane", 83, "Un robot détective et des crimes qui posent la question de l'humanité."],
    ["Frieren", 2023, ["Animation", "Fantastique", "Aventure"], "Japon", ["netflix", "prime"], "Arcane", 86, "Une elfe apprend le temps long et le deuil des amis mortels."],
    ["Years and Years", 2019, ["Science-fiction", "Drame"], "Royaume-Uni", ["max"], "Chernobyl", 82, "Une famille britannique traversée par quinze ans de politique et de technologie."],
  ] as DemoSuggestion[],
};

/**
 * Réalisateur (film) ou créateur (série) des suggestions de la démo.
 * Titre absent : la carte garde la phrase de raison.
 */
const DEMO_DIRECTORS: Record<string, string> = {
  "Get Out": "Jordan Peele",
  Titane: "Julia Ducournau",
  "The Witch": "Robert Eggers",
  Cure: "Kiyoshi Kurosawa",
  "Decision to Leave": "Park Chan-wook",
  "The Handmaiden": "Park Chan-wook",
  Poetry: "Lee Chang-dong",
  "A Taxi Driver": "Jang Hoon",
  Arrival: "Denis Villeneuve",
  "Blade Runner 2049": "Denis Villeneuve",
  Annihilation: "Alex Garland",
  "Ex Machina": "Alex Garland",
  "La Chimera": "Alice Rohrwacher",
  "The Worst Person in the World": "Joachim Trier",
  Close: "Lukas Dhont",
  Tár: "Todd Field",
  "The Zone of Interest": "Jonathan Glazer",
  "Les Graines du figuier sauvage": "Mohammad Rasoulof",
  "Le Garçon et le Héron": "Hayao Miyazaki",
  Wolfwalkers: "Tomm Moore et Ross Stewart",
  "Un prophète": "Jacques Audiard",
  Heat: "Michael Mann",
  "The Big Lebowski": "Joel Coen",
  "En liberté !": "Pierre Salvadori",
  "Furiosa : une saga Mad Max": "George Miller",
  "In the Mood for Love": "Wong Kar-wai",
  Carol: "Todd Haynes",
  "Sans soleil": "Chris Marker",
  "Grizzly Man": "Werner Herzog",
  "The Power of the Dog": "Jane Campion",
  "The Green Knight": "David Lowery",
  "1917": "Sam Mendes",
  Whiplash: "Damien Chazelle",
  "The Leftovers": "Damon Lindelof",
  "The Wire": "David Simon",
  "Better Call Saul": "Vince Gilligan",
  "Mad Men": "Matthew Weiner",
  "Six Feet Under": "Alan Ball",
  "My Brilliant Friend": "Saverio Costanzo",
  "The Handmaid's Tale": "Bruce Miller",
  Devs: "Alex Garland",
  "Mr. Robot": "Sam Esmail",
  "The Americans": "Joe Weisberg",
  "Peaky Blinders": "Steven Knight",
  Engrenages: "Alexandra Clert",
  Trapped: "Baltasar Kormákur",
  Borgen: "Adam Price",
  "The Underground Railroad": "Barry Jenkins",
  "Station Eleven": "Patrick Somerville",
  "Reservation Dogs": "Sterlin Harjo",
  "Blue Eye Samurai": "Amber Noizumi et Michael Green",
  "Years and Years": "Russell T Davies",
  "Slow Horses": "Will Smith",
  Pluto: "Toshio Kawaguchi",
  Frieren: "Keiichirō Saitō",
};

function buildProviders(codes: string[]): Provider[] {
  return codes.map((code) => ({ code, name: platformLabel(code), type: "flatrate" as const }));
}

export type DemoTitleRow = {
  tmdbId: number;
  title: string;
  year: number | null;
  rating: number | null;
  genres: string[];
  countryName: string;
};

export type DemoSuggestionRow = {
  tmdbId: number;
  mediaKind: "film" | "tv";
  title: string;
  year: number | null;
  poster: null;
  overview: string;
  genres: string[];
  countryCode: null;
  countryName: string;
  director: string | null;
  providers: Provider[];
  score: number;
  reason: string;
  common: string;
  seedTmdbId: number | null;
  seedTitle: string;
  seedRating: number;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  tmdbLink: string;
  inWatchlist: boolean;
};

export function buildDemo(kind: "film" | "tv") {
  const source = kind === "film" ? DEMO_FILM_PROFILE : DEMO_TV_PROFILE;
  const entries: DemoTitleRow[] = source.entries.map(([title, year, rating, genres, country], i) => ({
    tmdbId: 900000 + i,
    title,
    year,
    rating,
    genres,
    countryName: country,
  }));
  const byTitle = new Map(entries.map((e) => [e.title, e]));
  // Mêmes affinités que le moteur réel : les scores de la démo suivent la formule.
  const affinities = buildAffinities(
    entries.map((e) => ({ ...e, poster: null, countryCode: null })),
  );

  const suggestions: DemoSuggestionRow[] = source.suggestions.map(
    ([title, year, genres, country, providers, seedTitle, baseScore, overview], i) => {
      const seed = byTitle.get(seedTitle);
      const seedRating = seed?.rating ?? 8;
      const voteAverage = 7 + ((baseScore % 15) / 10);
      const voteCount = 400 + ((baseScore * 37) % 5000);
      const scored = scoreCandidate(
        {
          tmdbId: 950000 + i,
          title,
          year,
          genres,
          countryName: country,
          voteAverage,
          voteCount,
          seeds: seed
            ? [{ title: seed.title, rating: seedRating, genres: seed.genres, countryName: seed.countryName }]
            : [],
          kind,
        },
        affinities,
      );
      return {
        tmdbId: 950000 + i,
        mediaKind: kind,
        title,
        year,
        poster: null,
        overview,
        genres,
        countryCode: null,
        countryName: country,
        director: DEMO_DIRECTORS[title] ?? null,
        providers: buildProviders(providers),
        score: scored.score,
        reason: scored.reason,
        common: scored.common,
        seedTmdbId: seed?.tmdbId ?? null,
        seedTitle,
        seedRating,
        voteAverage,
        voteCount,
        popularity: 20 + ((baseScore * 13) % 80),
        tmdbLink: `https://www.themoviedb.org/search?query=${encodeURIComponent(title)}`,
        inWatchlist: false,
      };
    },
  );

  return { ...source, entries, suggestions };
}
