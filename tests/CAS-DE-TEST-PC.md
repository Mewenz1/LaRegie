# Cas de test — fonctionnalités, calculs et affichage navigateur PC

Deux niveaux de tests :

| Niveau | Commande | Ce qui est testé | Nombre |
| --- | --- | --- | --- |
| Calculs et fonctionnalités | `bun test tests/logic.test.ts` | analyse d'une fiche, score par genre, filtres et tri, pays et plateformes, compte et préférences, recommandations | 26 tests (141 vérifications) |
| Affichage navigateur PC | `bun tests/e2e/run-pc.ts` | parcours complet dans Chrome au format ordinateur (1440 × 900), avec une vraie base SQLite de test | 44 cas (PC-01 à PC-44) |

Résultat du dernier passage : **26/26** tests logiques et **43/43** cas navigateur réussis.

## 1. Tests de calculs (`tests/logic.test.ts`)

```bash
bun test tests/logic.test.ts
```

| Groupe | Points vérifiés |
| --- | --- |
| Analyse d'une fiche | note sur 10, durée en heures et minutes, saisons et épisodes, verdicts (coup de cœur, au-dessus, dans ou sous la moyenne), verdicts intermédiaires et titre non vu ou non noté, comparaison au public TMDB |
| Score par genre (sans compte) | `genrePart` : 60 % du genre le mieux noté + 40 % de la moyenne ; `genrePickScore` : nul sans genre aimé, entre 50 et 99 sinon ; un genre mieux noté passe devant ; note lissée par le nombre de votes |
| Filtres et tri des listes | filtre plateformes (`all`, `only`), tris score / note TMDB / année / popularité, lecture de l'URL (`tri`, genres exclus), compteurs de genres et de pays, sélection par genre, pays ou continent, texte des poids |
| Pays, plateformes et textes | slugs et noms de pays, plateformes françaises (noms, variantes, filtrage) |
| Compte, profil et préférences | validation e-mail et mot de passe, nettoyage des avertissements d'import, favoris (3 max) et liste (10 max) sans doublon, noms de profil affichés, préférences de genres (borne, arrondi, retrait des neutres) |
| Recommandations | raison et point commun d'un candidat, note affichée (films en demi-étoiles, séries sur 10), statistiques du profil (notes, coups de cœur, décennies) |

## 2. Tests navigateur PC (`tests/e2e/run-pc.ts`)

```bash
bun tests/e2e/run-pc.ts
```

Ce que fait le script :

1. Il sauvegarde `tsconfig.json`, puis crée une base SQLite de test `prisma/e2e-pc.db` (compte `e2e@example.fr`, 27 films vus dont un non noté, 16 séries vues, 32 suggestions films, suggestions séries, préférences, 4 suggestions exclues).
2. Il lance un build de production isolé (`REGIE_DIST_DIR=.next-e2e`) et un serveur `next start` sur le port 3010.
3. Il lance Chrome en mode sans interface (profil temporaire, mode PC 1440 × 900, `mobile: false`) et pilote la page par CDP.
4. Il joue les 43 cas, affiche `PASS/FAIL PC-xx — nom [durée]`, écrit `tests/e2e/resultats-pc.json`, puis supprime le serveur, la base de test, `.next-e2e` et le profil Chrome, et restaure `tsconfig.json`.
5. La base Neon de production n'est jamais utilisée.

Note sur PC-17 et PC-18 : sur le serveur local, la transition React (navigation de tri ou `router.refresh`) peut rester en attente (« Mise à jour… ») alors que la réponse serveur est complète. Le cas vérifie d'abord le lien ou l'enregistrement en base, puis recharge la page (`/films?tri=…`) pour contrôler le rendu serveur. Le résultat indique le nombre de rechargements de secours.

### Cas navigateur (Chrome PC 1440 × 900)

| N° | Cas | Étapes et vérifications | Attendu | Statut |
| --- | --- | --- | --- | --- |
| PC-01 | Accueil | Ouvrir `/` : titre, deux espaces (Films, Séries) et blocs de fonctionnalités | Titre et 10 blocs présents | Réussi |
| PC-02 | En-tête invité | Vérifier logo, boutons Connexion et Création de compte, loupe | Tous présents | Réussi |
| PC-03 | Recherche en-tête (ouverture) | Ouvrir la recherche, vérifier le focus, l'aide, fermer par Échap | Focus, aide et fermeture OK | Réussi |
| PC-04 | Recherche en-tête (résultats) | Chercher « Parasite » | Films listés, lien vers `/films/496243` | Réussi |
| PC-05 | Page introuvable | Ouvrir une URL inconnue | Page 404 et retour possible | Réussi |
| PC-06 | Vidéo de fond | Arrêter puis relancer la vidéo de l'accueil | État arrêté puis lecture | Réussi |
| PC-07 | Espace films invité | `/films` sans compte : sections genres, import vide | Sections et boutons présents | Réussi |
| PC-08 | Création de compte | E-mail déjà pris, puis mauvais mot de passe | Messages d'erreur attendus | Réussi |
| PC-09 | Connexion | Se connecter avec le compte de test | Redirection vers `/profil`, en-tête « Mon profil » | Réussi |
| PC-10 | Page `/compte` connecté | Ouvrir `/compte` connecté | Redirection serveur vers `/profil` | Réussi |
| PC-11 | Menu du profil | Ouvrir le menu, lire les 5 actions, fermer par Échap | Mon profil, Watchlist (/watchlist), Recommandations, Modifier mon profil, Se déconnecter ; fermeture OK | Réussi |
| PC-12 | Mon profil | Pseudo, liste de recommandations vide | 10 emplacements vides | Réussi |
| PC-13 | Modifier le pseudo | Changer le pseudo, enregistrer, recharger, remettre | Message « Profil mis à jour », valeur conservée puis restaurée | Réussi |
| PC-14 | Favori du profil | Ajouter un favori, recharger, retirer | Favori conservé puis retiré (base vérifiée) | Réussi |
| PC-15 | Profil espace séries | `/profil/modifier?type=tv` | Sections séries, favoris et fond présents, onglet actif | Réussi |
| PC-16 | Recommandations films | `/films` : profil, compteur, filtres, cartes, bouton « Watchlist incluse » dans Trier par | 32 suggestions, 4 filtres repliés, bouton présent dans Trier par (absent de Plateformes), bascule enregistrée, pas de débordement | Réussi |
| PC-17 | Tris des recommandations | Cliquer Note TMDB, Année, Popularité, Recommandation | URL `?tri=…`, 1er titre et onglet actif conformes | Réussi |
| PC-18 | Plateformes | Bloc Plateformes (Afficher tous les films / Afficher toutes les séries, Mes plateformes, lien « Modifier mes plateformes » toujours affiché, pas de bouton Toutes), choix de Netflix et Canal+ dans Modifier mon profil, clic sur Mes plateformes côté films puis côté séries, retour à la liste complète avec chargement | Page conservée avec indicateur « Chargement des films… » puis « Chargement des séries… » aussi pour « Afficher tous les films » et « Afficher toutes les séries », demande de recherche sur les plateformes (`scope: platforms`), liste actualisée et limitée aux plateformes choisies, mode enregistré, retour à tous les films et toutes les séries | Réussi |
| PC-19 | Panneau détail | Ouvrir le panneau d'une suggestion, lire le contenu, ajouter puis retirer de la watchlist, fermer par Échap | Fiche complète, 5 étoiles XL, bouton watchlist fonctionnel, défilement bloqué, Échap ferme | Réussi |
| PC-20 | Exclure un titre | Exclure, annuler, confirmer, retrouver dans Exclus, enlever | Confirmation, titre dans Exclus, puis retiré | Réussi |
| PC-21 | Filtre genre | Déplier Genre, cliquer Drame | Page `/films/genre/drame`, 30 titres | Réussi |
| PC-22 | Filtres pays et continent | Vérifier le menu Pays (sans continent), ouvrir `/films/continent/asie` | Menu Pays sans lien continent, bloc Continent présent, titre ASIE | Réussi |
| PC-23 | Vus films | `/vus?type=film` : titre, compteur, filtres, cartes | 27 cartes, « Non noté (1) » présent | Réussi |
| PC-24 | Tris des vus | Trier par Année, Titre, ordre inverse | URL et ordre des cartes conformes | Réussi |
| PC-25 | Filtre « Non notés » | Cliquer « Non noté (1) » puis Tous | 1 carte puis 27 cartes | Réussi |
| PC-26 | Noter à la souris | Noter un film 4 étoiles puis 2,5 étoiles | Note enregistrée et affichée (4★ → 8/10, 2,5★ → 5/10) | Réussi |
| PC-27 | Retirer un film vu | Confirmer la suppression | Film retiré, compteur 26 | Réussi |
| PC-28 | Noter films | Recherche trop courte, derniers films vus, état des propositions | Aide, titres récents et état affichés | Réussi |
| PC-29 | Écran de chargement | Réseau ralenti, changer d'onglet vers Vus, puis ouvrir Watchlist dans le menu du profil | « Chargement des films vus… » et squelette visibles, puis « Chargement des films de ta watchlist… » | Réussi |
| PC-30 | Par genre films | Choisir deux genres, tous, enregistrer un genre évité, réduire/modifier | 19 genres, message de confirmation, base `drame = 2` | Réussi |
| PC-31 | Exclus films | `/exclues?type=film` sans exclusion | État vide affiché | Réussi |
| PC-32 | Fiche film | `/films/900001` : en-tête, note, analyse, repères, liens ; ajout à la watchlist puis page `/watchlist` (Films et Séries séparés, choix Films/Séries en bas, couleurs de l'espace films puis de l'espace séries, clic sur Séries vers `/watchlist/series` avec chargement « Chargement des séries de ta watchlist… ») et retraits | Verdict, 7 repères, liens TMDB et Letterboxd ; film seul dans l'onglet Films, série seule dans l'onglet Séries, pastille en bas, thème films puis thème séries, lien Watchlist du menu vers `/watchlist/series` en espace séries, ancien lien `?type=tv` redirigé, puis retirés | Réussi |
| PC-33 | Noter une fiche | 4★ → 3,5★ → 5★ puis retirer des vus | 8/10 → 7/10 → 10/10 puis non vu | Réussi |
| PC-44 | Jour de visionnage dans le panneau détail | Ouvrir la fiche d'une suggestion, mettre des étoiles puis choisir une date | Champ de date absent avant la note, date du jour après la note, date choisie enregistrée en base | Réussi |
| PC-34 | Espace séries | `/series` : suggestions, thème rose, sélecteur d'espace | 22 suggestions, thème rose, retour vers Films | Réussi |
| PC-35 | Vus séries | `/vus?type=tv` | Compteur et 16 cartes | Réussi |
| PC-36 | Noter séries | `/notes?type=tv` : recherche, derniers titres, actualisation | Page et bouton conformes | Réussi |
| PC-37 | Exclus séries | `/exclues?type=tv` | État vide affiché | Réussi |
| PC-38 | Par genre séries | `/sans-compte?type=tv` | Formulaire et espace séries présents | Réussi |
| PC-39 | Remonter en haut | Défiler la page, cliquer le bouton | Bouton visible puis masqué après retour en haut | Réussi |
| PC-40 | Pied de page | Lire les mentions | Mentions JustWatch et TMDB présentes | Réussi |
| PC-41 | Déconnexion | Se déconnecter, ouvrir `/profil` | Retour accueil, en-tête invité, `/profil` redirigé vers `/compte` | Réussi |
| PC-42 | Démo films invité | Ouvrir la démo Camille, fermer le rappel « Sans compte » | Profil démo affiché et rappel fermé | Réussi |
| PC-43 | Démo séries invité | Ouvrir la démo séries | Profil « Camille », thème rose | Réussi |
