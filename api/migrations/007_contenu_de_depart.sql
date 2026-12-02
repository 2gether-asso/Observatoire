-- Contenu de départ : sans lui, l'Apothicairerie et le Mur des Échos seraient vides le premier jour.
-- Il est rattaché à un compte « système » qui ne peut pas se connecter (rôle guest, identifiant non Discord),
-- n'est pas compté parmi les membres et n'est jamais purgé pour inactivité (last_seen_at reste NULL).
-- Pour modifier ce contenu plus tard : nouvelle migration, ou masquage depuis l'espace de modération.

INSERT INTO users (discord_id, discord_username, role_tier, charter_version)
VALUES ('system:equipe', 'L''équipe (contenu de départ)', 'guest', NULL);

-- ——— Apothicairerie : 6 remèdes par besoin ———
INSERT INTO apothecary_remedies (user_id, alias, need_tag, category, title, body, status)
SELECT u.id, 'L''équipe', r.need_tag, r.category, r.title, r.body, 'approved'
  FROM users u,
  (VALUES
    -- Besoin de calme
    ('calme', 'exercice', 'La respiration du carré',
     'Inspire en comptant jusqu''à 4, garde l''air 4 temps, expire sur 4 temps, reste vide 4 temps. Recommence quatre fois. Si compter t''agace, imagine que tu dessines les côtés d''un carré du bout du doigt.'),
    ('calme', 'musique', 'Gymnopédie n°1 — Erik Satie',
     'Trois minutes de piano qui ne demandent rien. À écouter allongé·e, la lumière un peu baissée, sans rien faire d''autre. Si une pensée arrive, laisse-la passer comme une note.'),
    ('calme', 'exercice', 'Cinq choses autour de toi',
     'Nomme dans ta tête 5 choses que tu vois, 4 que tu peux toucher, 3 que tu entends, 2 que tu sens, 1 que tu goûtes. Ça ramène doucement dans la pièce quand la tête s''emballe.'),
    ('calme', 'recette', 'Le lait chaud à la cannelle',
     'Fais chauffer une tasse de lait (ou de boisson végétale) avec une pincée de cannelle et une cuillère de miel. Tiens la tasse à deux mains et bois-la lentement, sans écran à côté.'),
    ('calme', 'pensee', 'Rien ne presse ce soir',
     'Ce qui n''est pas fait aujourd''hui pourra l''être demain. Pour ce soir, tu as le droit de poser les choses et de t''occuper seulement de toi.'),
    ('calme', 'film', 'Mon voisin Totoro',
     'Un film doux, sans méchant, où il pleut sur des arrêts de bus et où l''on attend ensemble. Idéal sous une couverture.'),

    -- Panne d'énergie
    ('energie', 'exercice', 'Deux minutes debout',
     'Lève-toi, étire les bras vers le plafond, puis laisse-les retomber. Fais rouler tes épaules dix fois, secoue les mains comme pour les sécher. Pas besoin de plus pour réveiller un peu le corps.'),
    ('energie', 'musique', 'Une chanson qui te fait bouger la tête',
     'Choisis le morceau qui, à coup sûr, te fait taper du pied. Mets-le fort (ou dans les écouteurs) et autorise-toi à ne rien faire d''autre pendant ces trois minutes.'),
    ('energie', 'recette', 'La tartine qui requinque',
     'Une tranche de pain, une banane écrasée, une cuillère de beurre de cacahuète ou de purée d''amande, une pincée de cannelle. Cinq minutes, et un vrai petit carburant.'),
    ('energie', 'exercice', 'Une seule petite chose',
     'Choisis une tâche minuscule : remplir un verre d''eau, ouvrir la fenêtre, ranger trois objets. Fais-la, puis félicite-toi vraiment. Le mouvement appelle souvent le mouvement.'),
    ('energie', 'pensee', 'Les jours sans',
     'Il y a des jours où l''on avance à petite vitesse, et c''est tout à fait normal. Faire moins aujourd''hui, ce n''est pas échouer : c''est recharger.'),
    ('energie', 'film', 'Paddington 2',
     'Un ours poli, des couleurs partout et une bonne humeur contagieuse. Le genre de film qui remet un peu de lumière dans une journée grise.'),

    -- Tête trop pleine
    ('tete', 'exercice', 'Vider la tête sur papier',
     'Prends une feuille et écris tout ce qui tourne, sans trier, sans faire de belles phrases, pendant cinq minutes. Ensuite, entoure seulement une chose à faire demain. Le reste peut attendre sur la feuille.'),
    ('tete', 'exercice', 'La marche sans but',
     'Sors dix minutes sans destination, téléphone dans la poche. Regarde les toits, les arbres, les fenêtres. Marcher aide souvent les pensées à se ranger toutes seules.'),
    ('tete', 'musique', 'Un album sans paroles',
     'Lance un album instrumental (piano, lo-fi, musique de film) et laisse-le tourner en entier pendant que tu fais une chose simple : ranger, dessiner, plier du linge.'),
    ('tete', 'pensee', 'Une chose à la fois',
     'Tu n''as pas à tout régler ce soir. Tu peux choisir une seule chose, et laisser les autres patienter un peu. Elles seront toujours là demain, et toi, tu seras un peu plus reposé·e.'),
    ('tete', 'recette', 'La tisane du soir',
     'Verveine, tilleul ou camomille : laisse infuser cinq minutes et respire la vapeur avant de boire. Profites-en pour ne penser qu''à la chaleur de la tasse.'),
    ('tete', 'exercice', 'Relâcher les épaules',
     'Monte les épaules vers les oreilles en inspirant, serre trois secondes, puis laisse-les tomber d''un coup en soufflant. Trois fois. On porte souvent nos pensées dans les épaules.'),

    -- Envie d'évasion
    ('evasion', 'film', 'Le Voyage de Chihiro',
     'Une porte vers un autre monde, des bains pour les esprits et un dragon blanc. Deux heures de voyage complet sans quitter ton canapé.'),
    ('evasion', 'exercice', 'Le lieu imaginaire',
     'Ferme les yeux et invente un endroit où tu te sens bien : une plage, une cabane, une bibliothèque dans les nuages. Ajoute les sons, les odeurs, la température. Reste-y quelques minutes.'),
    ('evasion', 'musique', 'Une radio d''ailleurs',
     'Il existe des sites qui permettent d''écouter des radios du monde entier en faisant tourner un globe. Laisse-toi porter par une station au hasard, dans une langue que tu ne connais pas.'),
    ('evasion', 'recette', 'Le thé à la menthe',
     'Thé vert, une grosse poignée de menthe fraîche, un peu de sucre. Verse de haut pour faire de la mousse. Ferme les yeux à la première gorgée : tu es ailleurs.'),
    ('evasion', 'pensee', 'Regarder le ciel',
     'Ce soir, prends une minute pour regarder par la fenêtre. Les étoiles que tu vois brillent pour des milliers d''autres personnes en même temps. Tu n''es pas seul·e à lever les yeux.'),
    ('evasion', 'film', 'La Tortue rouge',
     'Un film sans dialogue, sur une île, entre la mer et les bambous. Il se regarde comme on écoute une musique.')
  ) AS r(need_tag, category, title, body)
 WHERE u.discord_id = 'system:equipe';

-- ——— Mur des Échos : 10 questions de départ ———
INSERT INTO echo_questions (user_id, question, status, created_at)
SELECT u.id, q.question, 'approved', now() - (q.n || ' minutes')::interval
  FROM users u,
  (VALUES
    (1, 'Qu''est-ce qui t''a fait sourire cette semaine, même un tout petit peu ?'),
    (2, 'Quel endroit te donne l''impression d''être à l''abri ?'),
    (3, 'Quelle chanson te ramène instantanément à un bon souvenir ?'),
    (4, 'Qu''aimerais-tu dire à la personne que tu étais il y a un an ?'),
    (5, 'Quel petit rituel t''aide à finir une journée difficile ?'),
    (6, 'Quel livre, film ou jeu t''a aidé·e à traverser un moment compliqué ?'),
    (7, 'Qu''est-ce qui te rend fier·e de toi, même si personne ne le voit ?'),
    (8, 'Quelle odeur te fait du bien ?'),
    (9, 'Si tu pouvais offrir une journée parfaite à quelqu''un, à quoi ressemblerait-elle ?'),
    (10, 'Quelle petite chose aimerais-tu essayer cette année ?')
  ) AS q(n, question)
 WHERE u.discord_id = 'system:equipe';
