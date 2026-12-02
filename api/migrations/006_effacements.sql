-- Outil RGPD : les effacements de compte réalisés par un·e admin sont inscrits au journal de modération.
-- Le journal garde un instantané du pseudo pendant sa durée de conservation (12 mois), comme pour les autres actions.
ALTER TABLE audit_log DROP CONSTRAINT audit_log_action_check;
ALTER TABLE audit_log ADD CONSTRAINT audit_log_action_check CHECK (action IN ('reveal', 'ban', 'unban', 'erase'));

CREATE INDEX users_erasure_idx ON users (erasure_requested_at) WHERE erasure_requested_at IS NOT NULL;
