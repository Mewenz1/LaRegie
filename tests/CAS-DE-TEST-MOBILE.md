# Cas de test — fonctionnalités, calculs et affichage mobile

Deux niveaux de tests :

| Niveau | Commande | Ce qui est testé | Nombre |
| --- | --- | --- | --- |
| Calculs et fonctionnalités | `bun test` | moteur de recommandation, imports, analyse de fiche, filtres, tri, plateformes, profils, démo… | 181 tests dans 20 fichiers |
| Affichage mobile + non-régression ordinateur | `bun run test:mobile` | mise en page réelle dans Chrome au format téléphone (390, 360 et 320 px) et ordinateur (1280 px) | 21 cas (M01–M16, D01–D05) |

## 1. Lancer les tests de calculs

```bash
bun test
```

Fichiers ajoutés :

- `tests/film-analysis.test.ts` : notes (`8,5/10`), durées (`1 h 52`, `52 min`), saisons et épisodes, verdicts (coup de cœur, au-dessus, dans, sous la moyenne), pourcentage de classement, comparaison au public TMDB, repères, formulation au féminin pour les séries.
- `tests/providers.test.ts` : codes et libellés des plateformes, variantes TMDB (`Paramount+ Amazon Channel`…), lecture des disponibilités France uniquement, dédoublonnage, types d'offre, lien « où regarder ».
- `tests/profile.test.ts` : nettoyage des avertissements d'import, favoris (3 max, sans doublon), liste de recommandations (10 max), lecture JSON tolérante, nom de profil affiché.
- `tests/results.test.ts` : les 4 tris (score, note TMDB, année, popularité) et leurs égalités, filtre plateformes (`all`, `only`, `hide`), compteurs de genres et de pays, sélection par genre / pays / continent, genres exclus dans l'URL (3 max), liens qui gardent tri et exclusion, libellés et poids affichés.
- `tests/genre-picks.test.ts` : part de genre (60 % du meilleur, 40 % de la moyenne), score de genre 50–99 (60 % genres aimés, 40 % qualité TMDB lissée).
- `tests/geo.test.ts` : slugs accentués, noms et codes de pays, variantes (`usa`, `uk`…), liste des pays, continents et alias.
- `tests/misc.test.ts` : lecture CSV (guillemets, virgules, points-virgules), notes de genres enregistrées, ordre des titres récents, cohérence des données de démo (films et séries).

### Défaut trouvé et corrigé

`tests/misc.test.ts` a révélé un défaut dans `sortByRecency` (`lib/recent-picks.ts`) : un titre daté passait **après** un titre sans date, quel que soit l'ordre d'entrée. L'ordre documenté (« date la plus récente d'abord, puis ordre d'ajout ») est maintenant respecté : un titre daté passe toujours avant un titre sans date.

## 2. Lancer les tests d'affichage mobile

Les tests utilisent une **copie** de la base locale (`prisma/mobile-test.db`). La base d'origine et la base en ligne ne sont jamais modifiées.

```bash
# 1. Copie de la base + deux invités de test (profils réels et profils démo)
bun run test:mobile:db

# 2. Mise à jour du schéma sur la copie, et client Prisma SQLite
DATABASE_URL="file:./mobile-test.db" bunx prisma db push --skip-generate
bunx prisma generate

# 3. Serveur local sur la copie
DATABASE_URL="file:./mobile-test.db" bun run dev

# 4. Dans un autre terminal : les cas d'affichage
bun run test:mobile
```

Le script lance Chrome installé sur la machine (via `playwright-core`). Il est en lecture seule : aucune note, aucun import, aucune exclusion n'est enregistré.

### Cas mobiles (390 × 844, 360 × 800, 320 × 568)

| N° | Cas | Attendu |
| --- | --- | --- |
| M01 | Accueil mobile | Titre visible, liens Films et Séries présents, aucun débordement horizontal. |
| M02 | Barre d'espace (Recommandations, Vus, Noter, Par genre, Exclus) | Les 5 liens tiennent sur une seule ligne, dans l'écran, aux 3 largeurs. |
| M03 | Page d'entrée films | Sections « genres sur 10 » et « importer un export » visibles, boutons + des genres présents. |
| M04 | Reco films | Barre d'espace sur une ligne, compteur de suggestions, cartes et explication des poids affichés, aucun débordement. |
| M05 | Tri | « Trier par : » visible au-dessus des 4 boutons ; les 4 boutons sur une ligne aux 3 largeurs. |
| M06 | Liens du bas | « Importer un export… » et « Titres exclus (0) » visibles une seule fois, côte à côte sur une ligne, en bas de page (sous le texte de calcul), aux 3 largeurs. |
| M07 | Bloc Vus / Moyenne / Coups de cœur + graphique | Libellés et graphique présents ; carte à 16 px de marge, chiffres à 20 px, libellés à 10 px, barres hautes de 56 px. |
| M08 | Tri par « Note TMDB » | Le clic change l'URL (`tri=note`), active le bouton et garde les suggestions. |
| M09 | Filtre Genre | Le bloc se déplie au toucher et affiche les genres. |
| M10 | Panneau Détail | 5 étoiles visibles ; bouton « Détail » visible une fois, **hors** du bloc des étoiles (pas dedans, au-dessus) ; « Fermer » referme. |
| M11 | Séries, Vus, Noter, Par genre, Exclus | Statut correct, barre d'espace sur une ligne, aucun débordement horizontal. |
| M12 | Profils démo films et séries | Profil Camille affiché, graphique présent, tri sur une ligne, aucun débordement. |
| M13 | Navigation mobile | Choix Films / Séries en haut de page, au-dessus du titre (liens `/films` et `/series`) ; barre d'onglets flottante en bas (verre dépoli, 4 px du bord, même modèle que plansommet.com, qui se replie en icônes seules au défilement vers le bas) avec Recos, Agenda, Noter, Mes films, À voir, icônes et curseur en dégradé sous l'onglet actif, sans le choix Films / Séries ; onglet de la page actif ; le curseur est sous l'onglet actif (y compris Agenda sur `/agenda`) et disparaît sur les pages sans onglet ; sur l'agenda, onglet Agenda actif et liens vers `/agenda` et `/agenda?type=tv` ; pied de page au-dessus de la barre ; flèche « Remonter en haut » au-dessus de la barre, sans chevauchement ; aux 3 largeurs. |
| M15 | Barre repliée et glissement entre onglets | Au défilement vers le bas, la barre se replie (280 px de large au plus, icônes seules, libellés masqués, curseur toujours sous l'onglet actif) ; au défilement vers le haut, elle se redéplie. Glisser le doigt vers la gauche sur le contenu passe à l'onglet suivant (Recos → Agenda) ; vers la droite, à l'onglet précédent. |
| M16 | Toutes les pages mobiles | Aux largeurs 390 et 320 px, sur toutes les pages (accueil, recos, vus, en cours, à l'arrêt, prochainement, agenda, noter, par genre, exclus, stats, profil, watchlist et fiches film et série) : la page ne dépasse pas la largeur de l'écran, le défilement gauche-droite est bloqué (`overflow-x`), le zoom est désactivé dans la balise viewport, aucun champ visible ne fait moins de 16 px (pas de zoom iOS au toucher) et aucun élément du contenu n'est hors écran. Le panneau Détail ouvert tient dans l'écran et ne défile pas de gauche à droite. |
| M14 | Agenda mobile | Filtres Note et Année repliés derrière le bouton « Filtres » (dépliés au toucher), compteur de films visible ; chaque ligne d'agenda tient en 150 px au plus, étoiles de 26 px et boutons (cinéma, coup de cœur) sur une ligne, sans champ date dans la ligne ; aucun débordement ; aux 3 largeurs. |

### Cas de non-régression ordinateur (1280 × 900)

| N° | Cas | Attendu |
| --- | --- | --- |
| D01 | En-tête des recommandations | « Trier par : » visible au-dessus des boutons de tri ; liens import et Titres exclus visibles en haut, l'un sous l'autre. |
| D02 | Bloc de statistiques | Taille d'origine : carte à 20 px, chiffres à 24 px, barres hautes de 80 px. |
| D03 | Panneau Détail | Le bouton « Détail » reste **dans** le bloc des étoiles. |
| D04 | Barre d'espace et pastille | Les 5 liens restent en haut ; la pastille Films / Séries reste seule en bas ; pas de barre d'onglets mobile ; pas de choix Films / Séries en haut. |
| D05 | Agenda ordinateur | Filtres Note et Année visibles sans clic, pas de bouton « Filtres », champ date visible dans chaque ligne, étoiles de 22 px. |

## 3. Résultat de la dernière exécution

- `bun test` : **181 réussis, 0 échec** (20 fichiers).
- `bun run test:mobile` : dernier passage complet **17 cas réussis, 0 échec** (M01–M13 et D01–D04).
- M14 et D05 (agenda mobile et ordinateur) : ajoutés et vérifiés par un contrôle Chrome ciblé sur le site local (390, 360, 320 et 1280 px), tous les contrôles passent ; le passage complet de `bun run test:mobile` reste à refaire quand le serveur local est libre.
