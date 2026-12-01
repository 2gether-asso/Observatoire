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
| Charte et politique de données | ✅ rédigée (des passages restent à compléter, voir l'étape B) |
| Connexion Discord, contrôle et rafraîchissement des rôles | ✅ fait et testé |
| Base de données (schéma complet des six modules) | ✅ faite |
| Le Ciel, la météo et les signalements | ✅ branchés sur l'API |
| Carnet du ciel (année en couleurs, rappels souvenir / progression), qui remplace les Capsules | ✅ branché sur l'API et testé |
| Poste céleste, Échos, Apothicairerie, modération | ⏳ interface prête, API à écrire (page « bientôt » en attendant) |
| Serveur, nom de domaine, Discord, sauvegardes hors site | ⏳ à mettre en place |

**Le chemin le plus court vers l'ouverture** : les étapes A (développement) et B (juridique) peuvent avancer en parallèle. Viennent ensuite C (serveur), D (Discord) et E (équipe humaine), puis F (bêta fermée) et G (ouverture).

> On peut aussi ouvrir **en plusieurs fois** : le Ciel et le Carnet sont déjà prêts. Une première ouverture « Observatoire + Carnet » est possible dès que les étapes B à E sont faites. Les autres modules s'allument ensuite un par un, en passant leur valeur à `true` dans `Api.available` ([`frontend/assets/js/api.js`](../frontend/assets/js/api.js)).

---

## A. Finir le développement — *Dev*

### A1. Carnet du ciel — ✅ fait
Le module Capsules a été retiré et remplacé par le Carnet du ciel : l'historique privé des étoiles, l'année en couleurs, les rappels à un mois, six mois et un an (souvenir et progression), les notes « carnet seulement » et le récap de fin d'année en image. Il reste à :
- [ ] Inclure le carnet **et les récaps annuels** dans l'export des données d'une personne (outil RGPD, voir A5).
- [ ] Annoncer les récaps le 1er janvier 2027 sur Discord : c'est la première année archivée (2026). Le bouton « Exporter le récap » apparaît ce jour-là.
- [ ] Mentionner dans l'analyse d'impact (B) que les récaps annuels sont conservés sans limite de durée tant que le compte existe : la personne peut les effacer à tout moment, ils disparaissent avec le compte, et ils ne contiennent aucun mot.

### A2. Apothicairerie
- [ ] `POST /api/apothecary/remedies` (statut « à relire »), `GET /api/apothecary/draw?need=…` (tirage parmi les remèdes approuvés, hors les siens, les masqués et ceux des personnes bloquées).
- [ ] Tests de la relecture et du tirage.

### A3. Poste céleste (étape 4)
- [ ] Appariement dans une transaction (`SELECT … FOR UPDATE SKIP LOCKED`) qui exclut les blocages dans les deux sens.
- [ ] Envoi avec un délai de transit, lecture du texte seulement après l'arrivée, « Clore doucement », « Ne plus être mis·e en relation », quitter la file.
- [ ] Remplir `closed_at` à la clôture (la purge à 6 mois s'appuie dessus).
- [ ] Indiquer au front qu'une lettre attend (`Api.notifications`) pour allumer la lueur discrète dans la navigation.

### A4. Mur des Échos (étape 4)
- [ ] Questions (relues avant publication), réponses, « Ce mot m'a touché » (une fois par personne, compteur visible uniquement par l'autrice ou l'auteur).

### A5. Modération et administration (étape 4)
- [ ] File de relecture, décisions, traitement des signalements (rôle modération).
- [ ] Levée d'anonymat, suspension et journal (rôle admin). L'interface existe déjà dans [`moderation.js`](../frontend/assets/js/views/moderation.js) et le journal est déjà protégé en base.
- [ ] Envoyer chaque levée d'anonymat sur le webhook de l'équipe.
- [ ] **Outil RGPD** : lister les demandes d'effacement, exporter les données d'une personne en JSON (droit d'accès et de portabilité), supprimer un compte. Il faut 30 jours maximum pour répondre.

### A6. Finitions techniques
- [ ] Compléter `DISCORD_CLIENT_ID` dans [`frontend/assets/js/config.js`](../frontend/assets/js/config.js).
- [ ] Ajouter une politique de sécurité du contenu (CSP) en `<meta>` dans `index.html` : GitHub Pages ne permet pas de la mettre dans les en-têtes HTTP.
- [ ] Limiter la taille des journaux Docker (`logging: max-size`) dans `docker-compose.yml`.
- [ ] Activer Dependabot sur le dépôt et faire tourner `npm audit` dans le workflow de l'API.
- [ ] Faire une revue de sécurité complète du code avant l'ouverture.

### A7. Contenu de départ — *Dev + Bureau*
Sans contenu, l'Apothicairerie et le Mur des Échos sont vides le premier jour.
- [ ] Valider la liste des thèmes de la Poste ([`referentials.js`](../frontend/assets/js/referentials.js) et `api/src/lib/domain.js`).
- [ ] Écrire environ 10 questions de départ pour les Échos.
- [ ] Écrire 5 à 10 remèdes par besoin (calme, énergie, tête trop pleine, évasion), signés « l'équipe ».
- [ ] Les insérer avec une migration SQL dédiée.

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
- [ ] Lancer `docker compose --profile prod up -d --build` et vérifier `https://api.observatoire.2gether-asso.fr/api/health`.

### C2. Nom de domaine
- [ ] `observatoire.2gether-asso.fr` : enregistrement DNS `CNAME` vers le domaine GitHub Pages du dépôt.
- [ ] `api.observatoire.2gether-asso.fr` : enregistrement DNS `A` vers l'adresse IP du serveur. Caddy obtient ensuite le certificat HTTPS tout seul.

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
- [ ] Créer le bot et l'inviter sans aucune permission. Il sert seulement à revérifier les rôles.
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
