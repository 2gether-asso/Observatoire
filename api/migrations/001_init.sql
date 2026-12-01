-- Schéma initial de L'Observatoire (PostgreSQL 16+).
-- Toutes les données d'un membre sont supprimées en cascade avec son compte (droit à l'effacement),
-- sauf le journal de modération, qui conserve un instantané du pseudo pendant sa durée de rétention.

-- ——— Membres ———
CREATE TABLE users (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  discord_id            text NOT NULL UNIQUE,
  discord_username      text NOT NULL,
  role_tier             text NOT NULL DEFAULT 'guest' CHECK (role_tier IN ('guest', 'member', 'moderator', 'admin')),
  is_banned             boolean NOT NULL DEFAULT false,
  ban_reason            text,
  requires_approval     boolean NOT NULL DEFAULT false,
  charter_version       text,
  charter_accepted_at   timestamptz,
  erasure_requested_at  timestamptz,
  roles_checked_at      timestamptz,
  last_seen_at          timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_blocks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alias       text,      -- nom de plume de la personne bloquée au moment du blocage (affiché dans le profil)
  context     text,      -- thème de la correspondance
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX user_blocks_blocked_idx ON user_blocks (blocked_id);

CREATE TABLE user_hidden_items (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type  text NOT NULL CHECK (target_type IN ('star', 'letter', 'question', 'answer', 'remedy')),
  target_id    uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, target_type, target_id)
);

-- ——— Module 1 : le Ciel ———
CREATE TABLE sky_stars (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alias       text NOT NULL,
  mood        text NOT NULL CHECK (mood IN ('soleil', 'brume', 'pluie', 'vent', 'nuit')),
  thought     text NOT NULL DEFAULT '' CHECK (char_length(thought) <= 140),
  pos_x       numeric(5, 2) NOT NULL CHECK (pos_x BETWEEN 0 AND 100),
  pos_y       numeric(5, 2) NOT NULL CHECK (pos_y BETWEEN 0 AND 100),
  status      text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'flagged', 'hidden')),
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sky_stars_active_idx ON sky_stars (expires_at) WHERE status = 'approved';
CREATE INDEX sky_stars_user_idx ON sky_stars (user_id, expires_at);

-- ——— Module 2 : la Poste céleste ———
CREATE TABLE letter_threads (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  theme       text NOT NULL,
  user_a_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alias_a     text NOT NULL,
  user_b_id   uuid REFERENCES users(id) ON DELETE CASCADE,
  alias_b     text,
  status      text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'active', 'closed')),
  closed_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  closed_at   timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX letter_threads_waiting_idx ON letter_threads (theme, created_at) WHERE status = 'waiting';
CREATE INDEX letter_threads_a_idx ON letter_threads (user_a_id);
CREATE INDEX letter_threads_b_idx ON letter_threads (user_b_id);

CREATE TABLE letters (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id   uuid NOT NULL REFERENCES letter_threads(id) ON DELETE CASCADE,
  sender_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body        text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  is_closing  boolean NOT NULL DEFAULT false,
  sent_at     timestamptz NOT NULL DEFAULT now(),
  deliver_at  timestamptz NOT NULL,
  read_at     timestamptz,
  status      text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'flagged', 'hidden'))
);
CREATE INDEX letters_thread_idx ON letters (thread_id, sent_at);

-- ——— Module 3 : les Capsules temporelles ———
CREATE TABLE time_capsules (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       text NOT NULL CHECK (char_length(title) <= 80),
  body        text NOT NULL DEFAULT '' CHECK (char_length(body) <= 5000),
  link        text,
  media_path  text,   -- fichier dans le volume média, servi uniquement après déverrouillage
  media_mime  text CHECK (media_mime IS NULL OR media_mime IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  unlock_at   timestamptz NOT NULL,
  opened_at   timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX time_capsules_user_idx ON time_capsules (user_id, unlock_at);

-- ——— Module 4 : le Mur des Échos ———
CREATE TABLE echo_questions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question    text NOT NULL CHECK (char_length(question) BETWEEN 8 AND 200),
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'flagged', 'hidden')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE echo_answers (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id    uuid NOT NULL REFERENCES echo_questions(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alias          text NOT NULL,
  answer         text NOT NULL CHECK (char_length(answer) BETWEEN 1 AND 600),
  comfort_count  integer NOT NULL DEFAULT 0,
  status         text NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'flagged', 'hidden')),
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX echo_answers_question_idx ON echo_answers (question_id, created_at);

-- Un seul « Ce mot m'a touché » par personne et par réponse.
CREATE TABLE echo_comforts (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answer_id   uuid NOT NULL REFERENCES echo_answers(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, answer_id)
);

-- ——— Module 5 : l'Apothicairerie ———
CREATE TABLE apothecary_remedies (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alias       text NOT NULL,
  need_tag    text NOT NULL CHECK (need_tag IN ('calme', 'energie', 'tete', 'evasion')),
  category    text NOT NULL CHECK (category IN ('musique', 'film', 'recette', 'exercice', 'pensee')),
  title       text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 80),
  body        text NOT NULL CHECK (char_length(body) BETWEEN 10 AND 600),
  link        text,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'flagged', 'hidden')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX apothecary_draw_idx ON apothecary_remedies (need_tag) WHERE status = 'approved';

-- ——— Modération ———
CREATE TABLE reports (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type  text NOT NULL CHECK (target_type IN ('star', 'letter', 'question', 'answer', 'remedy')),
  target_id    uuid NOT NULL,
  reason       text NOT NULL CHECK (char_length(reason) <= 120),
  details      text NOT NULL DEFAULT '' CHECK (char_length(details) <= 500),
  resolved     boolean NOT NULL DEFAULT false,
  resolved_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  resolved_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reports_open_idx ON reports (created_at) WHERE NOT resolved;

-- Journal des levées d'anonymat et des suspensions : en ajout seul.
CREATE TABLE audit_log (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id          uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_username    text NOT NULL,
  action            text NOT NULL CHECK (action IN ('reveal', 'ban', 'unban')),
  subject_user_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  subject_username  text,
  target_type       text,
  target_id         uuid,
  reason            text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);

-- Empêche toute modification ou suppression du journal, sauf :
--   - la purge des entrées de plus de 12 mois (durée de conservation annoncée dans la charte) ;
--   - la mise à NULL automatique des clés étrangères quand un compte est effacé.
CREATE FUNCTION audit_log_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.created_at < now() - interval '12 months' THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'audit_log : suppression interdite avant 12 mois';
  END IF;
  IF NEW.id = OLD.id
     AND NEW.actor_username = OLD.actor_username
     AND NEW.action = OLD.action
     AND NEW.subject_username IS NOT DISTINCT FROM OLD.subject_username
     AND NEW.target_type IS NOT DISTINCT FROM OLD.target_type
     AND NEW.target_id IS NOT DISTINCT FROM OLD.target_id
     AND NEW.reason = OLD.reason
     AND NEW.created_at = OLD.created_at
     AND (NEW.actor_id IS NULL OR NEW.actor_id = OLD.actor_id)
     AND (NEW.subject_user_id IS NULL OR NEW.subject_user_id = OLD.subject_user_id) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_log : modification interdite';
END;
$$;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_guard();
