// Module 2 — La Poste céleste : correspondances anonymes au rythme lent du courrier.
// - appariement par thème, jamais entre deux personnes qui se sont bloquées (dans un sens ou dans l'autre) ;
// - chaque lettre voyage LETTER_TRANSIT_MINUTES avant d'arriver, et son texte n'est lisible qu'à l'arrivée ;
// - les lettres mises de côté par le filtre ne sont livrées qu'après relecture par l'équipe.
import { ApiError, HELP, THEMES, isSensitive, plume, themeLabel } from '../lib/domain.js';

const uuid = { type: 'string', format: 'uuid' };
const ms = (v) => (v ? new Date(v).getTime() : null);

// Lettres que la personne $1 voit dans un fil : les siennes, et celles de l'autre approuvées et non masquées.
const VISIBLE = `(l.sender_id = $1 OR (l.status = 'approved'
  AND NOT EXISTS (SELECT 1 FROM user_hidden_items h WHERE h.user_id = $1 AND h.target_type = 'letter' AND h.target_id = l.id)))`;

const THREAD_SELECT = `
  SELECT t.id, t.theme, t.status, t.created_at, t.closed_at, (t.closed_by = $1) AS closed_by_me,
         CASE WHEN t.user_a_id = $1 THEN t.alias_a ELSE t.alias_b END AS my_alias,
         CASE WHEN t.user_a_id = $1 THEN t.alias_b ELSE t.alias_a END AS their_alias,
         CASE WHEN t.user_a_id = $1 THEN t.user_b_id ELSE t.user_a_id END AS other_id,
         EXISTS (SELECT 1 FROM letters l WHERE l.thread_id = t.id AND l.sender_id <> $1 AND ${VISIBLE}
                    AND l.deliver_at <= now() AND l.read_at IS NULL) AS awaiting,
         (SELECT min(l.deliver_at) FROM letters l WHERE l.thread_id = t.id AND l.sender_id <> $1 AND ${VISIBLE} AND l.deliver_at > now()) AS incoming,
         (SELECT min(l.deliver_at) FROM letters l WHERE l.thread_id = t.id AND l.sender_id = $1 AND l.status = 'approved' AND l.deliver_at > now()) AS outgoing,
         (SELECT l.sender_id = $1 FROM letters l WHERE l.thread_id = t.id AND ${VISIBLE} ORDER BY l.sent_at DESC LIMIT 1) AS last_from_me,
         GREATEST(t.created_at, (SELECT max(l.sent_at) FROM letters l WHERE l.thread_id = t.id AND ${VISIBLE})) AS activity
    FROM letter_threads t
   WHERE $1 IN (t.user_a_id, t.user_b_id)`;

const threadOut = (t) => ({
  id: t.id,
  theme: themeLabel(t.theme),
  theme_id: t.theme,
  status: t.status,
  my_alias: t.my_alias,
  their_alias: t.status === 'waiting' ? null : t.their_alias,
  awaiting: t.awaiting,
  incoming_eta: ms(t.incoming),
  outgoing_eta: ms(t.outgoing),
  last_from_me: !!t.last_from_me,
  closed_by_me: !!t.closed_by_me,
  created_at: t.created_at,
});

export default async function letterRoutes(app, { config, db, webhook }) {
  // Une fonction, pas un objet partagé : @fastify/rate-limit ajoute son contrôle au tableau onRequest
  // de chaque route limitée, et un tableau partagé ferait hériter cette limite aux routes déclarées ensuite.
  const guard = () => ({ onRequest: [app.authenticate, app.requireCharter] });
  const transit = `${Math.max(0, config.letterTransitMinutes)} minutes`;
  const params = { type: 'object', properties: { id: uuid } };

  async function myThread(q, me, id, { lock = false } = {}) {
    const { rows: [t] } = await q.query(`${THREAD_SELECT} AND t.id = $2`, [me, id]);
    if (!t) throw new ApiError(404, 'not_found', 'Cette correspondance n\'existe pas ou plus.');
    if (lock) await q.query('SELECT id FROM letter_threads WHERE id = $1 FOR UPDATE', [id]);
    return t;
  }

  async function insertLetter(q, threadId, me, body, isClosing) {
    const flagged = isSensitive(body);
    const { rows: [l] } = await q.query(
      `INSERT INTO letters (thread_id, sender_id, body, is_closing, status, deliver_at)
            VALUES ($1, $2, $3, $4, $5, now() + $6::interval)
         RETURNING id, deliver_at`, [threadId, me, body, isClosing, flagged ? 'flagged' : 'approved', transit]);
    return { ...l, flagged };
  }

  const flaggedNotice = async (body) => {
    await webhook.notify('flagged', { type: 'lettre', excerpt: body });
    return { flagged: true, help: HELP };
  };

  // GET /api/letters/themes — thèmes, avec mon état sur chacun (dans la file, ou correspondance en cours).
  app.get('/api/letters/themes', guard(), async (req) => {
    const { rows } = await db.query(
      `SELECT theme, bool_or(status = 'waiting') AS waiting, bool_or(status = 'active') AS active
         FROM letter_threads WHERE $1 IN (user_a_id, user_b_id) AND status <> 'closed' GROUP BY theme`, [req.user.id]);
    const mine = Object.fromEntries(rows.map((r) => [r.theme, r]));
    return THEMES.map((t) => ({ ...t, mine_waiting: !!mine[t.id]?.waiting, mine_active: !!mine[t.id]?.active }));
  });

  // GET /api/letters/threads — mes correspondances, de la plus récemment active à la plus ancienne.
  app.get('/api/letters/threads', guard(), async (req) => {
    const { rows } = await db.query(`${THREAD_SELECT} ORDER BY activity DESC`, [req.user.id]);
    return rows.map(threadOut);
  });

  // GET /api/letters/unread — pour la lueur discrète de la navigation.
  app.get('/api/letters/unread', guard(), async (req) => {
    const { rows: [r] } = await db.query(
      `SELECT count(*)::int AS n FROM letters l JOIN letter_threads t ON t.id = l.thread_id
        WHERE $1 IN (t.user_a_id, t.user_b_id) AND l.sender_id <> $1 AND ${VISIBLE}
          AND l.deliver_at <= now() AND l.read_at IS NULL`, [req.user.id]);
    return { awaiting: r.n };
  });

  // GET /api/letters/threads/:id — un fil et ses lettres. Le texte d'une lettre reçue n'est envoyé qu'une fois ouverte.
  app.get('/api/letters/threads/:id', { ...guard(), schema: { params } }, async (req) => {
    const me = req.user.id;
    const t = await myThread(db, me, req.params.id);
    const { rows } = await db.query(
      `SELECT l.id, l.sender_id = $1 AS from_me, l.body, l.is_closing, l.sent_at, l.deliver_at, l.read_at, l.status
         FROM letters l WHERE l.thread_id = $2 AND ${VISIBLE} ORDER BY l.sent_at`, [me, t.id]);
    const now = Date.now();
    return {
      ...threadOut(t),
      letters: rows.map((l) => {
        const delivered = l.status === 'approved' && ms(l.deliver_at) <= now;
        const read = !!l.read_at;
        return {
          id: l.id,
          from_me: l.from_me,
          alias: l.from_me ? t.my_alias : t.their_alias,
          body: l.from_me || (delivered && read) ? l.body : null,
          is_closing: l.is_closing,
          sent_at: l.sent_at,
          deliver_at: l.deliver_at,
          delivered,
          read,
          flagged: l.from_me && l.status !== 'approved',
        };
      }),
    };
  });

  // POST /api/letters/threads/:id/letters/:letterId/open — ouvrir une lettre arrivée.
  app.post('/api/letters/threads/:id/letters/:letterId/open', {
    ...guard(), schema: { params: { type: 'object', properties: { id: uuid, letterId: uuid } } },
  }, async (req) => {
    const me = req.user.id;
    await myThread(db, me, req.params.id);
    const { rows: [l] } = await db.query(
      `UPDATE letters l SET read_at = COALESCE(l.read_at, now())
        WHERE l.id = $2 AND l.thread_id = $3 AND l.sender_id <> $1 AND ${VISIBLE} AND l.deliver_at <= now()
        RETURNING l.id, l.body`, [me, req.params.letterId, req.params.id]);
    if (!l) throw new ApiError(404, 'not_found', 'Cette lettre n\'est pas encore arrivée.');
    return { id: l.id, body: l.body };
  });

  // POST /api/letters/match — choisir un thème : rejoindre la personne qui attend depuis le plus longtemps,
  // ou entrer dans la file. Le verrou par thème évite que deux personnes entrent chacune dans la file en même temps.
  app.post('/api/letters/match', {
    ...guard(),
    config: { rateLimit: { max: 10, timeWindow: '10 minutes' } },
    schema: { body: { type: 'object', required: ['theme'], properties: { theme: { type: 'string', enum: THEMES.map((t) => t.id) } } } },
  }, async (req) => {
    const me = req.user.id;
    const { theme } = req.body;
    const result = await db.tx(async (t) => {
      await t.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`letters:${theme}`]);
      const { rows: mine } = await t.query(
        `SELECT 1 FROM letter_threads WHERE theme = $2 AND status <> 'closed' AND $1 IN (user_a_id, user_b_id)`, [me, theme]);
      if (mine.length) throw new ApiError(409, 'already_on_theme', 'Tu as déjà une correspondance ou une attente sur ce thème.');

      const { rows: [waiting] } = await t.query(
        `SELECT w.id, w.alias_a FROM letter_threads w
          WHERE w.theme = $2 AND w.status = 'waiting' AND w.user_a_id <> $1
            AND NOT EXISTS (SELECT 1 FROM user_blocks b
                             WHERE (b.blocker_id = $1 AND b.blocked_id = w.user_a_id)
                                OR (b.blocker_id = w.user_a_id AND b.blocked_id = $1))
            AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = w.user_a_id AND u.is_banned)
          ORDER BY w.created_at
          LIMIT 1
          FOR UPDATE SKIP LOCKED`, [me, theme]);
      if (waiting) {
        let alias = plume();
        while (alias === waiting.alias_a) alias = plume();
        await t.query(`UPDATE letter_threads SET user_b_id = $2, alias_b = $3, status = 'active' WHERE id = $1`, [waiting.id, me, alias]);
        return { matched: true, thread: { id: waiting.id, my_alias: alias } };
      }
      const { rows: [created] } = await t.query(
        `INSERT INTO letter_threads (theme, user_a_id, alias_a) VALUES ($1, $2, $3) RETURNING id, alias_a`, [theme, me, plume()]);
      return { matched: false, thread: { id: created.id, my_alias: created.alias_a } };
    });
    return result;
  });

  // POST /api/letters/threads/:id/leave — quitter la file d'attente.
  app.post('/api/letters/threads/:id/leave', { ...guard(), schema: { params } }, async (req) => {
    const res = await db.query(
      `DELETE FROM letter_threads WHERE id = $1 AND user_a_id = $2 AND status = 'waiting'`, [req.params.id, req.user.id]);
    if (!(res.affectedRows ?? res.rowCount)) throw new ApiError(409, 'not_waiting', 'Cette correspondance a déjà commencé.');
    return { ok: true };
  });

  const bodySchema = (max) => ({ type: 'object', required: ['body'], properties: { body: { type: 'string', maxLength: max + 200 } } });
  const cleanBody = (raw, max, empty) => {
    const body = (raw || '').trim();
    if (!body) throw new ApiError(400, 'empty', empty);
    if (body.length > max) throw new ApiError(400, 'too_long', `Ta lettre dépasse ${max} caractères.`);
    return body;
  };

  // POST /api/letters/threads/:id/letters — envoyer une lettre (elle voyage avant d'arriver).
  app.post('/api/letters/threads/:id/letters', {
    ...guard(),
    config: { rateLimit: { max: 10, timeWindow: '1 hour' } },
    schema: { params, body: bodySchema(4000) },
  }, async (req) => {
    const me = req.user.id;
    const body = cleanBody(req.body.body, 4000, 'Ta lettre est vide.');
    const l = await db.tx(async (t) => {
      const th = await myThread(t, me, req.params.id, { lock: true });
      const { rows: [s] } = await t.query('SELECT status FROM letter_threads WHERE id = $1', [th.id]);
      if (s.status !== 'active') throw new ApiError(409, 'not_active', 'Ce fil n\'est pas ouvert à l\'écriture.');
      return insertLetter(t, th.id, me, body, false);
    });
    if (l.flagged) return flaggedNotice(body);
    return { id: l.id, deliver_at: ms(l.deliver_at) };
  });

  // POST /api/letters/threads/:id/close — « Clore doucement » : un dernier mot, puis le fil est refermé.
  app.post('/api/letters/threads/:id/close', {
    ...guard(), schema: { params, body: bodySchema(600) },
  }, async (req) => {
    const me = req.user.id;
    const body = cleanBody(req.body.body, 600, 'Écris un dernier mot, même très court.');
    const l = await db.tx(async (t) => {
      const th = await myThread(t, me, req.params.id, { lock: true });
      const { rows: [s] } = await t.query('SELECT status FROM letter_threads WHERE id = $1', [th.id]);
      if (s.status !== 'active') throw new ApiError(409, 'not_active', 'Ce fil est déjà refermé.');
      const letter = await insertLetter(t, th.id, me, body, true);
      await t.query(`UPDATE letter_threads SET status = 'closed', closed_by = $2, closed_at = now() WHERE id = $1`, [th.id, me]);
      return letter;
    });
    if (l.flagged) return flaggedNotice(body);
    return { ok: true, deliver_at: ms(l.deliver_at) };
  });

  // POST /api/letters/threads/:id/block — « Ne plus être mis·e en relation » : blocage et fil refermé, sans dernier mot.
  app.post('/api/letters/threads/:id/block', { ...guard(), schema: { params } }, async (req) => {
    const me = req.user.id;
    await db.tx(async (t) => {
      const th = await myThread(t, me, req.params.id, { lock: true });
      if (!th.other_id || th.status === 'waiting') throw new ApiError(409, 'not_active', 'Personne n\'est encore dans ce fil.');
      await t.query(
        `INSERT INTO user_blocks (blocker_id, blocked_id, alias, context) VALUES ($1, $2, $3, $4)
         ON CONFLICT (blocker_id, blocked_id) DO NOTHING`, [me, th.other_id, th.their_alias, themeLabel(th.theme)]);
      await t.query(
        `UPDATE letter_threads SET status = 'closed', closed_by = $2, closed_at = now() WHERE id = $1 AND status <> 'closed'`, [th.id, me]);
    });
    return { ok: true };
  });
}
