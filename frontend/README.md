# L'Observatoire — front-end

Site statique (HTML/CSS/JS, sans étape de build), publié sur GitHub Pages (`observatoire.2gether-asso.fr`) par le workflow [`pages.yml`](../.github/workflows/pages.yml). Toutes les données viennent de l'API (voir le [README principal](../README.md)).

## Lancer en local

```bash
docker compose up -d --build   # à la racine du dépôt : API sur http://localhost:3000
npx serve frontend -l 8080     # front sur http://localhost:8080
```

En local, si l'API a `DEV_LOGIN=true`, le bouton de connexion crée une session de développement sans passer par Discord (`?role=member|moderator|admin` pour choisir le rôle, `?dev=0` pour tester le vrai parcours Discord).

## Organisation

| Fichier | Rôle |
|---|---|
| `assets/js/config.js` | URL de l'API, identifiant public de l'application Discord |
| `assets/js/referentials.js` | Humeurs, thèmes, besoins, catégories, lignes d'aide (alignés avec l'API) |
| `assets/js/api.js` | Client de l'API ; `Api.available` permet de fermer temporairement un module |
| `assets/js/ui.js` | Modales, toasts, comptes à rebours, signalement, ressources d'aide, micro-animations |
| `assets/js/ambient.js` | Ciel de fond : 4 paliers selon le taux d'étoiles allumées par rapport au nombre de membres |
| `assets/js/views/*.js` | Une vue par écran ; `soon.js` s'affiche pour un module fermé |
| `assets/js/app.js` | Routeur (`#/ciel`, `#/carnet`, `#/poste`, `#/echos`, `#/apothicaire`, `#/profil`, `#/moderation`, `#/charte`) |

## Fermer temporairement un module

Tous les modules sont branchés sur l'API. Pour en fermer un (incident, maintenance), passer sa valeur à `false` dans `Api.available` ([`assets/js/api.js`](assets/js/api.js)) : la page « bientôt » s'affiche à la place.

## Sécurité

`index.html` déclare une politique de sécurité du contenu (CSP) : scripts, polices et images uniquement depuis le site, appels réseau uniquement vers l'API. Si l'adresse de l'API change, il faut la mettre à jour à trois endroits : `config.js`, la balise `<meta>` d'`index.html` et `nginx.conf`.

## Un ciel qui s'anime avec sa fréquentation

`ambient.js` calcule `taux = étoiles allumées sur 24 h / nombre total de membres` (`members_total`, renvoyé par `GET /api/sky`) :

| Palier | Taux | Effets |
|---|---|---|
| 1 · Calme | moins de 10 % | scintillement seul |
| 2 · Éveil | 10 à 25 % | constellations discrètes, étoiles filantes rares |
| 3 · Vivant | 25 à 45 % | plus de constellations, étoiles filantes régulières, poussière d'étoiles dorée |
| 4 · Aurore | 45 % et plus | aurores boréales vertes et violettes, pluies d'étoiles filantes |

Hors de l'Observatoire, l'ambiance est réduite de moitié. Tout est coupé ou figé avec `prefers-reduced-motion`.

## Carnet du ciel

[`assets/js/views/journal.js`](assets/js/views/journal.js) (`#/carnet`) : l'historique **privé** des étoiles que la personne choisit de garder.

- **Consentement** : désactivé par défaut. Cocher « Garder cette étoile dans mon carnet » la première fois (ou « Activer mon carnet ») vaut accord explicite, enregistré côté API.
- **Année en couleurs** : 12 mini-calendriers (une case par jour), une barre de l'année, un ruban mois par mois, et une vue en liste accessible.
- **Rappels** « il y a un mois, six mois, un an » :
  - mode *Souvenir* : l'étoile du jour exact, ou la plus proche à ± 3 jours ;
  - mode *Progression* : les 30 jours d'alors comparés aux 30 derniers jours, décrits sans jamais juger (« plus de Soleil doux, moins de Brume »).
- **Lueur dans la navigation** : elle s'allume les jours d'anniversaire exact, jusqu'à ce que le carnet soit ouvert.
- **Carnet seulement** : on peut noter son humeur du jour sans étoile publique, depuis « Allumer mon étoile » (« Seulement dans mon carnet ») ou depuis le carnet. Une note par jour, modifiable le jour même. Les mots inquiétants déclenchent les ressources d'aide, mais rien n'est transmis à l'équipe.
- **Récaps annuels** : le 1er janvier qui suit une année (à partir de 2026), l'API archive un récap de cette année (`journal_recaps`), qui contient les couleurs jour par jour et des totaux, jamais les mots.
  - **Conservation** : sans limite de durée tant que le compte existe, et effaçable à tout moment. Effacer le carnet peut garder ou effacer les récaps, au choix.
  - **« Mes années »** : la section liste les récaps et décrit ce qui a changé d'une année à l'autre.
  - **« Exporter le récap »** ([`recap.js`](assets/js/views/recap.js)) dessine une image de 1080 × 1350 dans le navigateur (canvas), à partir de l'archive. Elle reste donc identique d'une fois sur l'autre. Rien n'est envoyé pour la créer.
  - **Bandeau** : en janvier, il annonce le récap de l'année écoulée.

Les couleurs d'humeur ([`referentials.js`](assets/js/referentials.js)) sont validées pour le fond sombre : vision normale et daltonismes, contraste au moins 3:1. Chaque humeur porte aussi un symbole (●, =, /, ~, croissant), pour ne jamais reposer sur la couleur seule.

## Charte

[`assets/js/views/charter.js`](assets/js/views/charter.js) contient la charte (règles de vie + informations RGPD), visible sans connexion sur `#/charte` et à accepter à la première connexion. Changer `CHARTER.version` (et `CHARTER_VERSION` côté API) oblige chaque membre à accepter la nouvelle version.

Les polices sont hébergées sur le site ([`assets/fonts/`](assets/fonts/), licence OFL) : aucune requête vers un service tiers.
