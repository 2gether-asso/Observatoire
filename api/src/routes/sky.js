// Module 1 — L'Observatoire & la Météo intérieure.
import { ApiError, HELP, MOODS, astre, isSensitive, weatherOf } from '../lib/domain.js';

export default async function skyRoutes(app, { config, db, webhook }) {
  // Une fonction, pas un objet partagé : @fastify/rate-limit ajoute son contrôle au tableau onRequest
  // de chaque route limitée, et un tableau partagé ferait hériter cette limite aux routes déclarées ensuite.
  const guard = () => ({ onRequest: [app.authenticate, app.requireCharter] });

  // GET /api/sky — étoiles actives visibles pour moi (hors masquées et blocages dans les deux sens) + météo.
  app.get('/api/sky', guard(), async (req) => {
    const me = req.user.id;
    const [stars, moods, mine, members, journal] = await Promise.all([
      db.query(
        `SELECT s.id, s.alias, s.mood, s.thought, s.pos_x::float8 AS pos_x, s.pos_y::float8 AS pos_y, s.created_at,
                (s.user_id = $1) AS is_mine
           FROM sky_stars s
          WHERE s.status = 'approved' AND s.expires_at > now()
            AND (s.user_id = $1 OR (
                  NOT EXISTS (SELECT 1 FROM user_hidden_items h WHERE h.user_id = $1 AND h.target_type = 'star' AND h.target_id = s.id)
              AND NOT EXISTS (SELECT 1 FROM user_blocks b
                               WHERE (b.blocker_id = $1 AND b.blocked_id = s.user_id)
                                  OR (b.blocker_id = s.user_id AND b.blocked_id = $1))))
          ORDER BY s.created_at`, [me]),
      db.query(`SELECT mood, count(*)::int AS n FROM sky_stars WHERE status = 'approved' AND expires_at > now() GROUP BY mood`),
      db.query(`SELECT id, expires_at FROM sky_stars WHERE user_id = $1 AND status = 'approved' AND expires_at > now() LIMIT 1`, [me]),
      // Dénominateur du « taux de remplissage » qui fait évoluer l'ambiance du ciel.
      db.query(`SELECT count(*)::int AS n FROM users WHERE NOT is_banned AND role_tier <> 'guest'`),
      db.query('SELECT journal_enabled FROM users WHERE id = $1', [me]),
    ]);
    const counts = Object.fromEntries(moods.rows.map((r) => [r.mood, r.n]));
    return {
      stars: stars.rows,
      weather: weatherOf(counts),
      members_total: members.rows[0].n,
      my_star: mine.rows[0] || null,
      journal_enabled: journal.rows[0].journal_enabled, // case « garder dans mon carnet » pré-cochée ou non
    };
  });

  // POST /api/sky/star — une étoile active par personne, 24 h de vie, filtre de détresse avant insertion.
  app.post('/api/sky/star', {
    ...guard(),
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    schema: {
      body: {
        type: 'object', required: ['mood', 'pos_x', 'pos_y'], additionalProperties: false,
        properties: {
          mood: { type: 'string', enum: MOODS },
          thought: { type: 'string', maxLength: 140 },
          pos_x: { type: 'number', minimum: 0, maximum: 100 },
          pos_y: { type: 'number', minimum: 0, maximum: 100 },
          keep: { type: 'boolean' }, // garder une copie privée dans le Carnet du ciel
        },
      },
    },
  }, async (req) => {
    const me = req.user.id;
    const thought = (req.body.thought || '').trim();
    const clamp = (v, a, b) => Math.round(Math.min(b, Math.max(a, v)) * 100) / 100;
    const flagged = isSensitive(thought);

    const star = await db.tx(async (t) => {
      // Verrou sur la ligne du membre : empêche deux étoiles simultanées (double clic, deux onglets).
      await t.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [me]);
      const { rows: active } = await t.query(
        `SELECT 1 FROM sky_stars WHERE user_id = $1 AND status = 'approved' AND expires_at > now()`, [me]);
      if (active.length) throw new ApiError(409, 'already_lit', 'Ton étoile brille déjà dans le ciel.');
      const { rows: [row] } = await t.query(
        `INSERT INTO sky_stars (user_id, alias, mood, thought, pos_x, pos_y, status, expires_at)
              VALUES ($1, $2, $3, $4, $5, $6, $7, now() + interval '24 hours')
           RETURNING id, alias, mood, thought, pos_x::float8 AS pos_x, pos_y::float8 AS pos_y, created_at, expires_at`,
        [me, astre(), req.body.mood, thought, clamp(req.body.pos_x, 3, 97), clamp(req.body.pos_y, 4, 96), flagged ? 'flagged' : 'approved']);

      // Carnet du ciel : copie privée, même si l'étoile publique est mise de côté par le filtre.
      // Cocher la case vaut accord explicite (le carnet est désactivé par défaut).
      if (req.body.keep) {
        await t.query(
          `UPDATE users SET journal_enabled = true, journal_consent_at = COALESCE(journal_consent_at, now())
            WHERE id = $1 AND NOT journal_enabled`, [me]);
        await t.query(
          `INSERT INTO mood_entries (user_id, star_id, mood, thought, day)
                VALUES ($1, $2, $3, $4, (now() AT TIME ZONE $5)::date)`,
          [me, row.id, req.body.mood, thought, config.timezone]);
      }
      return row;
    });

    if (flagged) {
      await webhook.notify('flagged', { type: 'étoile', excerpt: thought });
      return { flagged: true, help: HELP, kept: !!req.body.keep };
    }
    return { star: { ...star, is_mine: true }, kept: !!req.body.keep };
  });
}
