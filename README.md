# Cinéliste

Site personnel de recommandations de films et de séries, en français, avec les disponibilités françaises.
Letterboxd pour les films, Serializd (ou import TV Time) pour les séries, TMDB pour les métadonnées.

## Installation

```bash
bun install          # ou npm install
cp .env.example .env
```

Remplis `.env` :

```env
TMDB_API_KEY=ta_cle
DATABASE_URL="file:./dev.db"
CONTACT_EMAIL=toi@exemple.fr
```

1. Clé TMDB : crée un compte sur https://www.themoviedb.org/settings/api, puis copie la clé « API Key (v3 auth) ».
   La clé reste côté serveur, uniquement dans `.env`.
2. Base locale SQLite :

```bash
bunx prisma generate
bunx prisma db push
bun run db:seed      # données de démo, facultatif
```

3. Lancement :

```bash
bun run dev          # http://127.0.0.1:3000
bun run build && bun run start
bun run lint
bun test
```

La démo (« Voir une démo ») fonctionne sans clé TMDB.
Une analyse réelle a besoin de la clé TMDB.

## Déploiement Vercel + Neon (gratuit)

Vercel héberge le site (plan Hobby, gratuit, usage personnel) et Neon la base Postgres (offre gratuite).

1. Crée un projet sur https://neon.tech, puis copie l'URL « Pooled connection »
   (le nom d'hôte contient `-pooler`, l'URL finit par `?sslmode=require`).
2. Crée les tables dans cette base depuis ta machine :

```bash
DATABASE_URL="postgresql://..." bun run db:pg:push
DATABASE_URL="postgresql://..." bun run db:seed   # facultatif
bunx prisma generate                            # rend le client SQLite au développement local
```

3. Pousse le dépôt sur GitHub, puis importe-le dans Vercel.
4. Dans Vercel, ajoute les variables d'environnement : `DATABASE_URL` (URL Neon),
   `TMDB_API_KEY`, `CONTACT_EMAIL`.
5. Déploie. Vercel lance `vercel-build`, qui génère `prisma/schema.postgres.prisma`
   depuis `prisma/schema.prisma`, génère le client Postgres, puis fait `next build`.

Le schéma `prisma/schema.postgres.prisma` est généré : ne le modifie pas, il est ignoré par git.
Une modification de `prisma/schema.prisma` se propage donc aux deux bases.

Points à connaître :

- plan Hobby réservé à un usage personnel et non commercial, 100 Go et 1 M requêtes par mois ;
- une fonction peut tourner jusqu'à 300 s : les routes utilisent `maxDuration = 300` ;
- depuis un hébergeur, Letterboxd et Serializd peuvent répondre 403 (voir « Limites connues ») :
  la démo et l'import CSV restent utilisables dans ce cas.

Après un `db:pg:push`, `DATABASE_URL` et le client Prisma sont ceux de Postgres :
`bun run dev` lit alors la base Neon. Pour revenir au SQLite local, remets
`DATABASE_URL="file:./dev.db"` dans `.env`, puis `bunx prisma generate`.

## Déploiement Cloudflare Workers + D1

Le site tourne sur un Worker, et la base est une base D1 (SQLite réseau).
En local, rien ne change : `bun run dev` utilise toujours `prisma/dev.db`.

1. Connexion et création de la base :

```bash
bunx wrangler login
bunx wrangler d1 create laregie-db
```

2. Copie le `database_id` affiché dans `wrangler.jsonc` (champ `d1_databases`).
3. Applique les migrations et ajoute les secrets :

```bash
bun run db:d1        # applique migrations/*.sql sur la base distante
bunx wrangler secret put TMDB_API_KEY
bunx wrangler secret put CONTACT_EMAIL
```

4. Déploie :

```bash
bun run cf:deploy    # build OpenNext + wrangler deploy
```

Le premier déploiement donne une adresse `https://laregie.<sous-domaine>.workers.dev`.
Un domaine personnel s'ajoute ensuite dans le tableau de bord Cloudflare.

Points à connaître :

- la limite de taille d'un Worker est 3 Mio compressé en gratuit ; le bundle fait ~1,9 Mio ;
- `bun run cf:preview` a besoin de Node.js 20+ : Wrangler ne sait pas proxifier les requêtes sous Bun ;
- le schéma Prisma ne change plus : `migrations/0001_init.sql` a été généré avec
  `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`.
  Après une modification de `schema.prisma`, régénère ce fichier et applique-le.

### Environnement de développement (`laregie-dev`)

`wrangler.jsonc` décrit deux environnements :

| Environnement | Worker | Base D1 | Déploiement |
| --- | --- | --- | --- |
| top-level | `laregie` | `laregie-db` | `bun run cf:deploy` |
| `env.dev` | `laregie-dev` | `laregie-db-dev` | `bun run cf:deploy:dev` |

Les bindings (D1, service de référence, images) ne sont pas hérités : les deux blocs
les déclarent séparément. Les secrets aussi se posent par environnement.

```bash
bunx wrangler d1 create laregie-db-dev   # copie le database_id dans env.dev
bun run db:d1:dev                        # migrations sur la base de dev
bunx wrangler secret put TMDB_API_KEY --env dev
bunx wrangler secret put CONTACT_EMAIL --env dev
bun run cf:deploy:dev                    # https://laregie-dev.<sous-domaine>.workers.dev
```

Pour un vrai domaine en production, ajoute dans le bloc top-level :

```jsonc
"routes": [{ "pattern": "tondomaine.fr", "custom_domain": true }]
```

## Relais local pour la collecte (facultatif)

Letterboxd limite la pagination depuis les hébergeurs : une analyse directe s'arrête souvent
après la première page. `SCRAPE_PROXY_URL` fait passer **uniquement** les appels Letterboxd et
Serializd par un relais lancé sur ta machine. Variable absente ou vide : accès direct, rien ne change.

1. Lance le relais :

```bash
bun run relay
```

Le premier lancement crée un jeton dans `.env.relay` (ignoré par git) et affiche l'URL à utiliser.

2. Expose-le avec un tunnel gratuit :

```bash
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://127.0.0.1:8787
```

Copie l'adresse `https://....trycloudflare.com` affichée.

3. Dans Vercel, ajoute la variable (jeton compris) :

```env
SCRAPE_PROXY_URL=https://....trycloudflare.com/<jeton>
```

4. Redéploie : Vercel applique les variables à un nouveau déploiement.

Le relais n'accepte que `letterboxd.com` et `serializd.onrender.com`, et seulement avec le jeton.
Un tunnel rapide change d'adresse à chaque lancement : mets la variable à jour, ou vide-la.
Si ton PC est éteint, la collecte échoue avec un message clair ; le reste du site fonctionne.

## Fonctionnement

- `lib/letterboxd.ts` : collecte des pages publiques. Sélecteurs centralisés dans `SELECTORS`,
  testés sur `fixtures/letterboxd-films.html` (`bun test`). Une requête à la fois (~1,1 s),
  pagination plafonnée à 50 pages, cache 24 h, bouton « Actualiser ».
- `lib/serializd.ts` : API JSON non officielle. Parsers tolérants, isolés.
- `lib/tvtime.ts` : import CSV/ZIP, détection des colonnes et agrégation par série.
- `lib/tmdb.ts` : recherche, fiches FR, pays, plateformes FR (JustWatch), cache en base.
- `lib/recommend.ts` : moteur pur (score 0–100, exclusions, raisons). Formule documentée en tête du fichier.
- `lib/analyze.ts` : orchestration, cache de profil, génération des 40 suggestions.
- `lib/demo.ts` : profil fictif complet, scores et raisons cohérents.

## Limites connues

- Letterboxd et Serializd sont des sources non officielles : leur HTML ou leur API peut changer.
  Dans ce cas, le site affiche un message clair. Pour Letterboxd, l'import CSV/ZIP reste disponible ;
  Serializd n'a pas d'export : les séries passent seulement par le nom d'utilisateur d'un profil public.
  Un profil privé ne peut pas être analysé.
- Les deux sites sont derrière Cloudflare. Depuis certaines machines (hébergement, IP datacenter),
  les requêtes reçoivent un 403 : le site répond alors « La source nous bloque momentanément ».
  L'analyse fonctionne depuis une connexion résidentielle. Aucun contournement de protection n'est fait.
- L'enrichissement TMDB couvre tout l'historique (la watchlist reste plafonnée à 40 titres).
  Une analyse très fournie peut prendre 60 à 180 s ; un import de 8 films prend déjà ~80 s.
- L'import TV Time dépend du format de l'export (les colonnes sont détectées par nom) ;
  un ZIP contenant plusieurs CSV est accepté.
- Les notes de séries viennent des reviews Serializd : une série sans note n'est pas une graine.
- Les disponibilités sont celles de la France, via TMDB / JustWatch. Elles changent souvent.
- Un seul profil actif par onglet (films, séries). Pas de comptes utilisateurs.
