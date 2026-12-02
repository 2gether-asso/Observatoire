# Guide de mise en ligne de L'Observatoire

Ce guide liste tout ce qu'il reste à faire pour ouvrir la plateforme à tous les membres de l'association, dans l'ordre conseillé. Chaque tâche indique **qui** s'en charge :

- **Dev** : développement ;
- **Bureau** : bureau de l'association, décisions et textes ;
- **Admin** : personne qui gère le serveur et les comptes techniques ;
- **Modé** : équipe de modération.

Les cases se cochent directement sur GitHub.

---

## Où on en est

| Partie | État |
|---|---|
| Interface des six modules, ambiance, accessibilité | ✅ terminée et validée |
| Charte et politique de données | ✅ rédigée et complétée ; à faire valider par le bureau (étape B) |
| Connexion Discord, contrôle des rôles à chaque connexion | ✅ fait et testé |
| Le Ciel, la météo, le Carnet du ciel | ✅ branchés sur l'API et testés |
| Poste céleste, Mur des Échos, Apothicairerie | ✅ branchés sur l'API et testés |
| Modération, levée d'anonymat, suspensions, outil RGPD | ✅ branchés sur l'API et testés |
| Contenu de départ (24 remèdes, 10 questions) | ✅ écrit ; à faire relire par le bureau (A7) |
| Serveur, nom de domaine, Discord, sauvegardes hors site | ⏳ à mettre en place (étapes C et D) |

Tous les modules ont été testés : 60 tests d'API (sur un vrai PostgreSQL), et un parcours complet dans un navigateur (trois personnes, tous les modules, sans erreur ni violation de la politique de sécurité du contenu).

**Le chemin le plus court vers l'ouverture** : les étapes A (développement) et B (juridique) peuvent avancer en parallèle. Viennent ensuite C (serveur), D (Discord) et E (équipe humaine), puis F (bêta fermée) et G (ouverture).

> On peut aussi ouvrir **en plusieurs fois** : tous les modules sont prêts, mais on peut en fermer temporairement un (page « bientôt ») en passant sa valeur à `false` dans `Api.available` ([`frontend/assets/js/api.js`](../frontend/assets/js/api.js)).

---

## A. Finir le développement — *Dev*

### A1. Carnet du ciel — ✅ fait
- [x] Carnet et récaps annuels inclus dans l'export des données (« Télécharger mes données » dans le profil).
- [ ] Annoncer les récaps le 1er janvier 2027 sur Discord : c'est la première année archivée (2026). Le bouton « Exporter le récap » apparaît ce jour-là.
- [ ] Mentionner dans l'analyse d'impact (B) que les récaps annuels sont conservés sans limite de durée tant que le compte existe : la personne peut les effacer à tout moment, ils disparaissent avec le compte, et ils ne contiennent aucun mot.

### A2. Apothicairerie — ✅ fait
- [x] Dépôt « à relire », tirage au hasard parmi les remèdes approuvés, hors les siens, les masqués et ceux des personnes bloquées. Liens limités aux adresses web.
- [x] Tests : [`api/test/apothecary.test.js`](../api/test/apothecary.test.js).

### A3. Poste céleste — ✅ fait
- [x] Appariement par thème dans une transaction (verrou par thème + `FOR UPDATE SKIP LOCKED`), qui exclut les blocages dans les deux sens et les comptes suspendus.
- [x] Envoi avec un délai de transit (`LETTER_TRANSIT_MINUTES`), texte envoyé au navigateur seulement une fois la lettre arrivée et ouverte, « Clore doucement », « Ne plus être mis·e en relation », quitter la file.
- [x] `closed_at` rempli à la clôture (purge à 6 mois).
- [x] Lueur discrète dans la navigation quand une lettre attend (vérifiée toutes les 2 minutes).
- [x] Tests : [`api/test/letters.test.js`](../api/test/letters.test.js).

### A4. Mur des Échos — ✅ fait
- [x] Questions relues avant publication, réponses anonymes (même nom d'astre pour toutes ses cartes sous une question), « Ce mot m'a touché » une fois par personne, compteur visible uniquement par l'autrice ou l'auteur.
- [x] Tests : [`api/test/echoes.test.js`](../api/test/echoes.test.js).

### A5. Modération et administration — ✅ fait
- [x] File de relecture, décisions, traitement des signalements (rôle modération). L'équipe ne voit qu'une référence opaque par compte.
- [x] Levée d'anonymat (motif obligatoire), suspension et journal (rôle admin), chaque levée envoyée sur le webhook de l'équipe. La fiche révélée ne montre jamais le texte des lettres.
- [x] **Outil RGPD** : export JSON en libre-service pour chaque membre (droit d'accès et de portabilité) ; onglet « Effacements RGPD » pour les admins, avec le délai de 30 jours restant ; effacement inscrit au journal.
- [x] Tests : [`api/test/moderation.test.js`](../api/test/moderation.test.js), [`api/test/rgpd.test.js`](../api/test/rgpd.test.js).

### A6. Finitions techniques — ✅ fait
- [x] `DISCORD_CLIENT_ID` renseigné dans [`frontend/assets/js/config.js`](../frontend/assets/js/config.js).
- [x] Politique de sécurité du contenu (CSP) en `<meta>` dans `index.html`, et en en-tête HTTP dans l'image nginx du front.
- [x] Journaux Docker limités à 3 × 10 Mo par service.
- [x] Dependabot ([`.github/dependabot.yml`](../.github/dependabot.yml)) et `npm audit` dans le workflow de vérification. **À faire sur GitHub** : *Settings → Code security* → activer les alertes Dependabot.
- [x] Limites de requêtes comptées par compte connecté (et non par adresse IP, partagée par exemple sur le wifi d'un local), et propres à chaque route.
- [ ] Faire une revue de sécurité indépendante du code avant l'ouverture (par une autre personne que celle qui l'a écrit).

### A7. Contenu de départ — ✅ écrit, *à valider par le Bureau*
Le contenu est dans [`api/migrations/007_contenu_de_depart.sql`](../api/migrations/007_contenu_de_depart.sql), signé « L'équipe » : 6 remèdes par besoin et 10 questions pour les Échos.
- [ ] **Relire ce contenu** : le ton, les suggestions (films, musiques), l'adéquation au public. Pour le modifier avant la mise en production, éditer directement ce fichier ; après, passer par une nouvelle migration ou masquer depuis l'espace de modération.
- [ ] Valider la liste des thèmes de la Poste ([`referentials.js`](../frontend/assets/js/referentials.js) et `api/src/lib/domain.js`).

---

## B. Juridique et charte — *Bureau*

La charte est dans [`frontend/assets/js/views/charter.js`](../frontend/assets/js/views/charter.js). Les passages à compléter y sont surlignés en jaune.

- [ ] **Âge minimum.** Discord impose 13 ans. En France, en dessous de 15 ans, certains traitements nécessitent l'accord des parents. Décider de l'âge et de la façon de le vérifier (au moins une déclaration à l'inscription).
- [ ] **Coordonnées** : adresse du siège, adresse e-mail dédiée aux données personnelles (à créer et à faire suivre par au moins deux personnes).
- [ ] **Hébergeur** : nom et pays, de préférence dans l'Union européenne (voir l'étape C).
- [ ] **Durées de conservation** proposées : lettres 6 mois après clôture, signalements et journal 12 mois, comptes inactifs 24 mois, sauvegardes 30 jours. Les valider ou les changer. Si vous les changez, il faut aussi modifier [`api/src/jobs.js`](../api/src/jobs.js).
- [ ] **Levée d'anonymat** : confirmer (ou retirer) l'engagement d'informer la personne concernée.
- [ ] **Mentions légales** : page obligatoire pour tout site (nom de l'association, siège, responsable de la publication, coordonnées de l'hébergeur). À ajouter au site, avec un lien en bas de la charte.
- [ ] **Registre des traitements** : document interne obligatoire qui décrit ce traitement de données. Le modèle de la CNIL suffit, la charte en contient déjà l'essentiel.
- [ ] **Analyse d'impact (AIPD)** : la plateforme accueille un public jeune et peut faire apparaître des signes de détresse, c'est-à-dire des informations liées à la santé. Le **Carnet du ciel** renforce ce point : c'est un historique d'humeurs dans la durée. Il n'est tenu qu'avec un accord explicite (enregistré avec sa date), mais une analyse d'impact sera très probablement exigée. **À faire vérifier** par une personne compétente en RGPD, ou avec l'outil PIA de la CNIL.
- [ ] Faire valider la charte par le bureau (ou en assemblée, selon les statuts), puis passer à la version 1.0 définitive.

---

## C. Serveur et nom de domaine — *Admin*

### C1. Serveur
- [ ] Louer un petit serveur virtuel dans l'Union européenne (1 à 2 processeurs, 2 Go de mémoire suffisent largement au départ).
- [ ] Sécuriser l'accès :
  - connexion SSH par clé uniquement (mot de passe désactivé) ;
  - pare-feu n'ouvrant que les ports 22, 80 et 443 ;
  - mises à jour de sécurité automatiques ;
  - un utilisateur dédié, pas `root`.
- [ ] Installer Docker, cloner le dépôt, créer le fichier `.env` à partir de [`.env.example`](../.env.example), puis remplir les secrets :
  - `JWT_SECRET` (générer avec la commande indiquée dans le fichier) ;
  - `POSTGRES_PASSWORD` ;
  - `BACKUP_PASSPHRASE`.
- [ ] Ranger ces secrets dans un gestionnaire de mots de passe de l'association, accessible à **deux personnes au moins**.
- [ ] Lancer `docker compose --profile prod up -d --build` et vérifier `https://observatoire-api.2gether-asso.fr/api/health`.

### C2. Nom de domaine
- [ ] `observatoire.2gether-asso.fr` : enregistrement DNS `CNAME` vers le domaine GitHub Pages du dépôt.
- [ ] `observatoire-api.2gether-asso.fr` : enregistrement DNS `A` vers l'adresse IP du serveur. Caddy obtient ensuite le certificat HTTPS tout seul.

### C3. GitHub Pages
- [ ] *Settings → Pages* : source « GitHub Actions », domaine personnalisé, cocher « Enforce HTTPS ».
- [ ] ⚠️ **GitHub Pages n'est gratuit que pour un dépôt public.** Avec un dépôt privé, il faut une offre payante (ou une organisation GitHub for Nonprofits). Le code ne contient aucun secret, il peut donc être public.

### C4. Sauvegardes et surveillance
- [ ] Copier chaque jour les sauvegardes chiffrées **hors du serveur** (autre hébergeur ou stockage objet).
- [ ] **Tester une restauration** avant l'ouverture, puis tous les trois mois. La procédure est en tête de [`ops/backup/backup.sh`](../ops/backup/backup.sh).
- [ ] Surveiller la disponibilité avec Uptime Kuma, UptimeRobot ou un équivalent, sur `/api/health`, avec une alerte dans un salon Discord de l'équipe.

### C5. Préproduction
- [ ] Monter un second environnement avec `.env.preprod`, une base séparée et un serveur Discord de test. Il sert à la bêta et à tester chaque mise à jour avant la production.

---

## D. Discord — *Admin*

Le détail pas à pas est dans le [README](../README.md#configurer-discord).

- [ ] Créer l'application Discord. Déclarer les URL de redirection (production, préproduction, `http://localhost:8080/`).
- [ ] Pas de bot à créer : seuls l'application OAuth2 et le webhook sont nécessaires.
- [ ] Créer ou identifier les rôles **Membre vérifié**, **Modération** et **Administration**, et définir qui les attribue et selon quels critères.
- [ ] Créer un salon privé de l'équipe et son webhook.
- [ ] Reporter tous les identifiants dans `.env` et le *Client ID* dans `config.js`.

---

## E. Équipe et procédures — *Bureau + Modé*

La technique ne suffit pas : ce sont des personnes qui rendront le lieu sûr.

- [ ] **Constituer l'équipe** : au moins 3 personnes en modération et 2 en administration (pour que personne ne lève l'anonymat seul).
- [ ] **Procédure détresse**, à écrire et à tester avant l'ouverture :
  - qui regarde les alertes, et dans quel délai ;
  - comment contacter la personne (message privé sur Discord ? avec quels mots ?) ;
  - quand appeler le 15 ou le 112 (danger immédiat) ;
  - comment l'équipe se protège elle-même, et à qui elle peut en parler après.
- [ ] **Procédure de levée d'anonymat** : dans quels cas, qui décide, qui la fait, comment on en garde la trace (le journal le fait déjà côté outil).
- [ ] **Sanctions graduées** : masquage, avertissement, suspension, exclusion. Qui décide de chacune, et comment contester.
- [ ] **Demandes RGPD** : qui reçoit les demandes, qui les traite, sous 30 jours.
- [ ] **Former l'équipe** sur la préproduction : relire, masquer, traiter un signalement, simuler une alerte détresse.
- [ ] **Préciser les horaires** : la plateforme n'est pas surveillée 24 h/24 (la charte le dit déjà). Décider des plages de veille réalistes.

---

## F. Bêta fermée — *Tout le monde*

- [ ] Ouvrir la préproduction à **10 à 20 membres volontaires** pendant 2 à 3 semaines (par exemple avec un rôle Discord dédié).
- [ ] Recueillir les retours (formulaire ou salon dédié) : clarté, ambiance, bugs, sentiment de sécurité.
- [ ] Vérifier l'accessibilité :
  - navigation complète au clavier ;
  - lecteur d'écran (VoiceOver, NVDA) ;
  - réglage « réduire les animations » ;
  - petits téléphones et téléphones anciens (le flou des cartes peut ralentir certains appareils).
- [ ] Simuler les cas difficiles :
  - un message inquiétant ;
  - un signalement ;
  - une levée d'anonymat ;
  - une demande d'effacement ;
  - une restauration de sauvegarde.
- [ ] Corriger, puis relancer la préproduction avant la production.

---

## G. Ouverture — *Bureau + Admin*

- [ ] Mettre la production à jour à partir de la version validée en bêta.
- [ ] Annoncer l'ouverture sur Discord : ce qu'est l'Observatoire, le lien, la charte, une courte FAQ (« Pourquoi mes lettres mettent-elles 2 heures à arriver ? », « Est-ce vraiment anonyme ? »).
- [ ] Ouvrir **progressivement** si besoin : un premier groupe, puis tout le monde.
- [ ] Suivre de près les deux premières semaines : alertes, signalements, performances, retours.

---

## H. Après l'ouverture — *Admin + Dev*

- [ ] Chaque mois : mises à jour (dépendances, images Docker, système).
- [ ] Tous les trois mois : test de restauration des sauvegardes, relecture du journal de modération par le bureau.
- [ ] Chaque année : relecture de la charte, du registre des traitements et de la liste des personnes ayant un accès administrateur.
- [ ] À chaque changement de la charte : changer sa version (front et `CHARTER_VERSION`) pour que tout le monde la réaccepte.
