# L'Observatoire — observatoire.2gether-asso.fr

Plateforme web asynchrone, poétique et anonyme réservée aux membres vérifiés de l'association 2gether.

| Dossier | Contenu |
|---|---|
| [`frontend/`](frontend/) | Site statique publié sur GitHub Pages, branché sur l'API |
| [`api/`](api/) | API Node.js / Fastify : authentification Discord, règles métier, modération |
| [`api/migrations/`](api/migrations/) | Schéma PostgreSQL |
| [`ops/`](ops/) | Sauvegardes chiffrées, reverse proxy HTTPS (Caddy) |
| [`docker-compose.yml`](docker-compose.yml) | API + PostgreSQL 16 + sauvegardes (+ Caddy en production) |

## Avancement (feuille de route du cahier des charges)

| Étape | État |
|---|---|
| 0. Maquette validée, charte, interface des six modules | ✅ |
| 1. Socle Docker + Auth Discord (OAuth2, contrôle des rôles à chaque connexion, schéma SQL complet) | ✅ |
| 2. Observatoire & Météo (endpoints du Ciel branchés sur le front) | ✅ |
| 3. Carnet du ciel (remplace les Capsules) : historique privé des étoiles, année en couleurs, rappels souvenir / progression | ✅ |
| 3 bis. Apothicairerie : dépôt « à relire », tirage au hasard hors ses remèdes, masqués et blocages | ✅ |
| 4. Poste céleste : appariement par thème, lettres en transit, clôture douce, blocage | ✅ |
| 4. Mur des Échos : questions relues, réponses anonymes, « Ce mot m'a touché » | ✅ |
| 4. Modération : file de relecture, signalements, levée d'anonymat et suspensions journalisées | ✅ |
| 4. Outil RGPD : export des données en libre-service, effacements traités par les admins | ✅ |
| Contenu de départ (24 remèdes, 10 questions), CSP, Dependabot, `npm audit` | ✅ (contenu à faire valider par le bureau) |

Le développement est terminé : la suite (serveur, Discord, équipe, bêta) est décrite dans [`docs/MISE-EN-LIGNE.md`](docs/MISE-EN-LIGNE.md).

## Lancer en local

**Prérequis** : Node.js 22+, et Docker pour la base (ou un PostgreSQL 16 local).

```bash
cp .env.example .env           # puis remplir : POSTGRES_PASSWORD, BACKUP_PASSPHRASE, JWT_SECRET
# Pour développer sans Discord, dans .env :
#   NODE_ENV=development  DEV_LOGIN=true  CORS_ORIGINS=http://localhost:8080
docker compose up -d --build   # API sur http://localhost:3000, base, sauvegardes

npx serve frontend -l 8080     # front sur http://localhost:8080
```

Ouvrir `http://localhost:8080` : avec `DEV_LOGIN=true`, le bouton de connexion crée une session de développement sans Discord (`?role=member|moderator|admin`).
Pour fermer temporairement un module, passer sa valeur à `false` dans `Api.available` ([`frontend/assets/js/api.js`](frontend/assets/js/api.js)) : il affiche alors une page « bientôt ».

**Tests de l'API** (PostgreSQL réel en mémoire via PGlite, rien à installer) :

```bash
cd api && npm install && npm test
```

## Configurer Discord

1. Sur <https://discord.com/developers/applications>, créer une application.
2. **OAuth2** : ajouter l'URL de redirection `https://observatoire.2gether-asso.fr/` (et `http://localhost:8080/` pour le développement). Reporter le *Client ID* dans `frontend/assets/js/config.js` (`DISCORD_CLIENT_ID`), et le *Client ID* + *Client Secret* dans `.env`.
3. **Pas de bot** : les rôles sont vérifiés à chaque connexion. Un rôle retiré sur Discord ferme l'accès au plus tard à la fin de la session (`SESSION_HOURS`, 12 h par défaut). Pour exclure quelqu'un immédiatement, il faut le suspendre depuis la plateforme.
4. Activer le mode développeur de Discord, puis copier l'identifiant du serveur (`DISCORD_GUILD_ID`) et ceux des rôles Membre vérifié, Modération et Administration (`DISCORD_ROLE_*`).
5. Créer un webhook dans un salon privé de l'équipe (`MODERATION_WEBHOOK_URL`). Il ne reçoit jamais d'identité, seulement le type d'événement et un court extrait.

## Environnements

La préproduction utilise un fichier `.env.preprod` séparé (base dédiée, serveur Discord ou rôles de test) et un projet Docker distinct :

```bash
docker compose -p observatoire-preprod --env-file .env.preprod up -d --build
```

## Production

```bash
docker compose --profile prod up -d --build   # ajoute Caddy : HTTPS automatique sur API_DOMAIN
```

- Seuls les ports 80 et 443 (Caddy) sont ouverts. L'API n'écoute que sur la machine, et la base n'est joignable que depuis le réseau Docker interne.
- Les sauvegardes sont faites chaque jour dans `backups/`, chiffrées en AES-256 avec `BACKUP_PASSPHRASE` (à conserver **hors** du serveur) et gardées 30 jours. La procédure de restauration est en tête de [`ops/backup/backup.sh`](ops/backup/backup.sh).
- Les purges automatiques appliquent les durées de conservation annoncées dans la charte ([`api/src/jobs.js`](api/src/jobs.js)).
- Le front est publié par le workflow [`pages.yml`](.github/workflows/pages.yml). Le domaine personnalisé se déclare dans *Settings → Pages*.

## Avant la mise en production

- Compléter les passages surlignés `[à compléter]` de la charte ([`frontend/assets/js/views/charter.js`](frontend/assets/js/views/charter.js)) : adresse, contact RGPD, hébergeur, âge minimum, durées.
- Suivre le guide complet : [`docs/MISE-EN-LIGNE.md`](docs/MISE-EN-LIGNE.md).

## Images Docker

Publiées sur GitHub Container Registry par les workflow `docker.yml` (tags `latest`, `sha-<commit>`, `x.y.z`) :

- `ghcr.io/2gether-asso/observatoire-api` (port 3000)
- `ghcr.io/2gether-asso/observatoire-backup`
- `ghcr.io/2gether-asso/observatoire-frontend` (nginx, port 8080)
