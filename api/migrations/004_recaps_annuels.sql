-- Récaps annuels du Carnet du ciel, archivés une fois l'année terminée.
-- Conservés sans limite de durée tant que le compte existe (suppression en cascade avec le compte),
-- effaçables à tout moment par la personne. Aucun mot : seulement des couleurs par jour et des totaux.
CREATE TABLE journal_recaps (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  year        integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  days        integer NOT NULL,
  entries     integer NOT NULL,
  counts      jsonb NOT NULL,            -- { humeur: nombre }
  months      jsonb NOT NULL,            -- 12 × { humeur: nombre }
  seasons     jsonb NOT NULL,            -- { hiver, printemps, ete, automne : humeur dominante }
  top_mood    text,
  best_month  integer,                   -- 0 à 11
  grid        text NOT NULL,             -- une lettre par jour de l'année (s, b, p, v, n) ou « . »
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, year)
);
