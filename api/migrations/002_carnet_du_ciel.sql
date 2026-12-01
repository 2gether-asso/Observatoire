-- Le module « Capsules temporelles » est retiré au profit du « Carnet du ciel » :
-- un historique PRIVÉ des étoiles (humeur + pensée), pour faire le point sur ce qu'on ressent et comment on évolue.

DROP TABLE IF EXISTS time_capsules;

-- Le carnet est désactivé par défaut : un historique d'humeurs peut toucher à la santé,
-- il n'est tenu qu'avec l'accord explicite de la personne (case cochée en allumant une étoile, ou activation dans le carnet).
ALTER TABLE users
  ADD COLUMN journal_enabled     boolean NOT NULL DEFAULT false,
  ADD COLUMN journal_consent_at  timestamptz,
  ADD COLUMN journal_reminders   boolean NOT NULL DEFAULT true;

CREATE TABLE mood_entries (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  star_id     uuid REFERENCES sky_stars(id) ON DELETE SET NULL, -- l'étoile publique disparaît après 24 h, l'entrée reste
  mood        text NOT NULL CHECK (mood IN ('soleil', 'brume', 'pluie', 'vent', 'nuit')),
  thought     text NOT NULL DEFAULT '' CHECK (char_length(thought) <= 140),
  day         date NOT NULL,          -- jour calendaire à l'heure de Paris
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mood_entries_user_day_idx ON mood_entries (user_id, day);
