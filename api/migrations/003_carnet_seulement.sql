-- Noter son humeur seulement dans son carnet, sans allumer d'étoile publique.
-- source = 'star'   : copie privée d'une étoile du ciel (non modifiable, une par étoile)
-- source = 'carnet' : note privée du jour (une par jour, modifiable le jour même)
ALTER TABLE mood_entries
  ADD COLUMN source text NOT NULL DEFAULT 'star' CHECK (source IN ('star', 'carnet'));

CREATE UNIQUE INDEX mood_entries_one_note_per_day ON mood_entries (user_id, day) WHERE source = 'carnet';
