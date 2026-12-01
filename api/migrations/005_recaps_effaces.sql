-- Un récap effacé par la personne ne doit pas être recréé automatiquement (droit à l'effacement).
-- On garde seulement l'année concernée, sans aucun contenu, pour ne pas le régénérer.
-- La personne peut lever ce choix (« Recréer mes récaps effacés ») ; tout disparaît avec le compte.
CREATE TABLE journal_recap_skips (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  year        integer NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, year)
);
