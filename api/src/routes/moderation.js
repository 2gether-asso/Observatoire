// Modération : file de relecture, signalements (équipe de modération), levée d'anonymat et suspensions (admins).
// L'équipe ne voit jamais d'identité, seulement une référence opaque et stable par compte (`author_ref`),
// qui permet de repérer plusieurs contenus d'une même personne. Seule une levée d'anonymat, journalisée, révèle qui c'est.
import { createHmac } from 'node:crypto';
import { ApiError, TARGET_TABLES, TARGET_TYPES } from '../lib/domain.js';

const uuid = { type: 'string', format: 'uuid' };
const TYPES = Object.entries(TARGET_TABLES);
const WAITING = `status IN ('pending', 'flagged')`;

// Tous les contenus, d'un même format, pour les requêtes qui parcourent les cinq modules.
const allContents = (where, types = TYPES) => types.map(([type, t]) => `
  SELECT '${type}' AS type, id, status, ${t.text} AS text, ${t.created} AS created_at, ${t.author} AS author_id
    FROM ${t.table} WHERE ${where(t)}`).join(' UNION ALL ');

export default async function moderationRoutes(app, { config, db, webhook }) {
  // Une fonction, pas un objet partagé : @fastify/rate-limit ajoute son contrôle au tableau onRequest
  // de chaque route limitée, et un tableau partagé ferait hériter cette limite aux routes déclarées ensuite.
  const team = () => ({ onRequest: [app.authenticate, app.requireCharter, app.requireRole('moderator', 'admin')] });
  // Une fonction, pas un objet partagé : @fastify/rate-limit ajoute son contrôle au tableau onRequest
  // de chaque route limitée, et un tableau partagé ferait hériter cette limite aux routes déclarées ensuite.
  const admin = () => ({ onRequest: [app.authenticate, app.requireCharter, app.requireRole('admin')] });
  const ref = (userId) => (userId ? createHmac('sha256', config.jwtSecret).update(`author:${userId}`).digest('hex').slice(0, 8) : null);

  async function findTarget(q, type, id) {
    const t = TARGET_TABLES[type];
    const { rows: [row] } = await q.query(
      `SELECT c.${t.author} AS author_id, u.discord_username FROM ${t.table} c JOIN users u ON u.id = c.${t.author} WHERE c.id = $1`, [id]);
    return row || null;
  }
  const setStatus = (q, type, id, status) => q.query(`UPDATE ${TARGET_TABLES[type].table} SET status = $2 WHERE id = $1`, [id, status]);

  // GET /api/mod/queue — contenus à relire ou en quarantaine, et signalements ouverts.
  app.get('/api/mod/queue', team(), async () => {
    const [items, reports] = await Promise.all([
      db.query(`SELECT * FROM (${allContents(() => WAITING)}) c ORDER BY (status = 'flagged') DESC, created_at LIMIT 200`),
      db.query('SELECT id, target_type, target_id, reason, details, created_at FROM reports WHERE NOT resolved ORDER BY created_at LIMIT 200'),
    ]);
    const reportRows = await Promise.all(reports.rows.map(async (r) => {
      const t = TARGET_TABLES[r.target_type];
      const { rows: [c] } = await db.query(`SELECT ${t.text} AS text, ${t.author} AS author_id FROM ${t.table} WHERE id = $1`, [r.target_id]);
      return { ...r, excerpt: c ? c.text : '(contenu supprimé)', author_ref: ref(c?.author_id) };
    }));
    return {
      items: items.rows.map(({ author_id, ...i }) => ({ ...i, author_ref: ref(author_id) })),
      reports: reportRows,
    };
  });

  // POST /api/mod/items/:type/:id — approuver ou masquer un contenu.
  app.post('/api/mod/items/:type/:id', {
    ...team(),
    schema: {
      params: { type: 'object', properties: { type: { type: 'string', enum: TARGET_TYPES }, id: uuid } },
      body: { type: 'object', required: ['decision'], properties: { decision: { type: 'string', enum: ['approve', 'hide'] } } },
    },
  }, async (req) => {
    const { type, id } = req.params;
    const res = await setStatus(db, type, id, req.body.decision === 'approve' ? 'approved' : 'hidden');
    if (!(res.affectedRows ?? res.rowCount)) throw new ApiError(404, 'not_found', 'Ce contenu n\'existe plus.');
    return { ok: true };
  });

  // POST /api/mod/reports/:id — traiter un signalement. La décision vaut pour tous les signalements ouverts sur ce contenu.
  app.post('/api/mod/reports/:id', {
    ...team(),
    schema: {
      params: { type: 'object', properties: { id: uuid } },
      body: { type: 'object', properties: { hide: { type: 'boolean' } } },
    },
  }, async (req) => {
    await db.tx(async (t) => {
      const { rows: [r] } = await t.query('SELECT target_type, target_id FROM reports WHERE id = $1', [req.params.id]);
      if (!r) throw new ApiError(404, 'not_found', 'Ce signalement n\'existe plus.');
      if (req.body?.hide) await setStatus(t, r.target_type, r.target_id, 'hidden');
      await t.query(
        `UPDATE reports SET resolved = true, resolved_by = $3, resolved_at = now()
          WHERE target_type = $1 AND target_id = $2 AND NOT resolved`, [r.target_type, r.target_id, req.user.id]);
    });
    return { ok: true };
  });

  // GET /api/mod/audit — journal des levées d'anonymat et des suspensions, visible par toute l'équipe.
  app.get('/api/mod/audit', team(), async () => {
    const { rows } = await db.query(
      `SELECT id, action, actor_username AS actor, subject_username AS discord_username, target_type, reason, created_at
         FROM audit_log ORDER BY created_at DESC LIMIT 200`);
    return rows.map(({ target_type, ...a }) => ({ ...a, target_label: TARGET_TABLES[target_type]?.label || null }));
  });

  // POST /api/mod/reveal — levée d'anonymat (admins) : motif obligatoire, inscrite au journal, équipe prévenue.
  app.post('/api/mod/reveal', {
    ...admin(),
    config: { rateLimit: { max: 10, timeWindow: '1 hour' } },
    schema: {
      body: {
        type: 'object', required: ['target_type', 'target_id', 'reason'],
        properties: { target_type: { type: 'string', enum: TARGET_TYPES }, target_id: uuid, reason: { type: 'string', maxLength: 500 } },
      },
    },
  }, async (req) => {
    const { target_type, target_id } = req.body;
    const reason = req.body.reason.trim();
    if (reason.length < 10) throw new ApiError(400, 'reason_required', 'Explique en quelques mots pourquoi cette levée est nécessaire.');

    const { user, previous } = await db.tx(async (t) => {
      const target = await findTarget(t, target_type, target_id);
      if (!target) throw new ApiError(404, 'not_found', 'Ce contenu n\'existe plus.');
      const { rows: [prev] } = await t.query(
        `SELECT count(*)::int AS n FROM audit_log WHERE action = 'reveal' AND subject_user_id = $1`, [target.author_id]);
      await t.query(
        `INSERT INTO audit_log (actor_id, actor_username, action, subject_user_id, subject_username, target_type, target_id, reason)
              VALUES ($1, $2, 'reveal', $3, $4, $5, $6, $7)`,
        [req.user.id, req.user.discord_username, target.author_id, target.discord_username, target_type, target_id, reason]);
      const { rows: [u] } = await t.query(
        'SELECT id, discord_id, discord_username, is_banned, ban_reason, created_at, last_seen_at FROM users WHERE id = $1', [target.author_id]);
      return { user: u, previous: prev.n };
    });
    await webhook.notify('reveal', { type: TARGET_TABLES[target_type].label, reason });

    const mine = (t) => `${t.author} = $1`;
    const [stats, reportsAgainst, recent] = await Promise.all([
      db.query(`SELECT count(*)::int AS contents, count(*) FILTER (WHERE status = 'flagged')::int AS flagged,
                       count(*) FILTER (WHERE status = 'hidden')::int AS hidden
                  FROM (${allContents(mine)}) c`, [user.id]),
      db.query(`SELECT count(*)::int AS n FROM reports r WHERE ${TYPES.map(([type, t]) =>
        `(r.target_type = '${type}' AND r.target_id IN (SELECT id FROM ${t.table} WHERE ${t.author} = $1))`).join(' OR ')}`, [user.id]),
      // Les lettres sont une correspondance privée : on ne les compte que dans les totaux, jamais leur texte.
      db.query(`SELECT type, status, text, created_at FROM (${allContents(mine, TYPES.filter(([type]) => type !== 'letter'))}) c
                 ORDER BY created_at DESC LIMIT 10`, [user.id]),
    ]);
    return {
      user_ref: user.id,
      discord_id: user.discord_id,
      discord_username: user.discord_username,
      is_banned: user.is_banned,
      ban_reason: user.ban_reason,
      member_since: user.created_at,
      last_seen_at: user.last_seen_at || user.created_at,
      stats: { ...stats.rows[0], reports_against: reportsAgainst.rows[0].n, previous_reveals: previous },
      recent: recent.rows,
    };
  });

  // POST /api/mod/users/:id/ban — suspendre ou rétablir un accès (admins), inscrit au journal.
  // La suspension prend effet à la requête suivante : chaque requête relit l'état du compte.
  app.post('/api/mod/users/:id/ban', {
    ...admin(),
    schema: {
      params: { type: 'object', properties: { id: uuid } },
      body: { type: 'object', required: ['banned'], properties: { banned: { type: 'boolean' }, reason: { type: 'string', maxLength: 200 } } },
    },
  }, async (req) => {
    const { banned } = req.body;
    const reason = (req.body.reason || '').trim();
    if (banned && reason.length < 3) throw new ApiError(400, 'reason_required', 'Indique la raison de la suspension.');
    if (req.params.id === req.user.id) throw new ApiError(400, 'self', 'Tu ne peux pas suspendre ton propre accès.');

    await db.tx(async (t) => {
      const { rows: [u] } = await t.query('SELECT id, discord_username, is_banned FROM users WHERE id = $1 FOR UPDATE', [req.params.id]);
      if (!u) throw new ApiError(404, 'not_found', 'Ce compte n\'existe plus.');
      if (u.is_banned === banned) return;
      await t.query('UPDATE users SET is_banned = $2, ban_reason = $3 WHERE id = $1', [u.id, banned, banned ? reason : null]);
      await t.query(
        `INSERT INTO audit_log (actor_id, actor_username, action, subject_user_id, subject_username, reason)
              VALUES ($1, $2, $3, $4, $5, $6)`,
        [req.user.id, req.user.discord_username, banned ? 'ban' : 'unban', u.id, u.discord_username, banned ? reason : (reason || 'Accès rétabli')]);
    });
    await webhook.notify(banned ? 'ban' : 'unban', { reason: banned ? reason : undefined });
    return { ok: true };
  });

  // ——— Outil RGPD (admins) ———
  // L'export est en libre-service pour chaque membre (GET /api/me/export) : l'équipe n'a jamais à lire le carnet de quelqu'un.

  // GET /api/admin/erasures — demandes d'effacement en attente, avec la date limite de réponse (30 jours).
  app.get('/api/admin/erasures', admin(), async () => {
    const { rows } = await db.query(
      `SELECT id AS user_ref, discord_username, erasure_requested_at, erasure_requested_at + interval '30 days' AS deadline_at
         FROM users WHERE erasure_requested_at IS NOT NULL ORDER BY erasure_requested_at`);
    return rows;
  });

  // POST /api/admin/erasures/:id/cancel — la personne est revenue sur sa demande (en écrivant à l'équipe).
  app.post('/api/admin/erasures/:id/cancel', { ...admin(), schema: { params: { type: 'object', properties: { id: uuid } } } }, async (req) => {
    const res = await db.query('UPDATE users SET erasure_requested_at = NULL WHERE id = $1 AND erasure_requested_at IS NOT NULL', [req.params.id]);
    if (!(res.affectedRows ?? res.rowCount)) throw new ApiError(404, 'not_found', 'Aucune demande en cours pour ce compte.');
    return { ok: true };
  });

  // DELETE /api/admin/users/:id — effacer un compte qui l'a demandé : toutes ses données partent en cascade.
  // Le journal garde la trace de l'effacement (qui, quand), avec un instantané du pseudo, pendant 12 mois.
  app.delete('/api/admin/users/:id', { ...admin(), schema: { params: { type: 'object', properties: { id: uuid } } } }, async (req) => {
    if (req.params.id === req.user.id) throw new ApiError(400, 'self', 'Un·e autre admin doit traiter ta propre demande.');
    await db.tx(async (t) => {
      const { rows: [u] } = await t.query('SELECT id, discord_username, erasure_requested_at FROM users WHERE id = $1 FOR UPDATE', [req.params.id]);
      if (!u) throw new ApiError(404, 'not_found', "Ce compte n'existe plus.");
      if (!u.erasure_requested_at) throw new ApiError(409, 'no_request', "Ce compte n'a pas demandé l'effacement.");
      await t.query(
        `INSERT INTO audit_log (actor_id, actor_username, action, subject_user_id, subject_username, reason)
              VALUES ($1, $2, 'erase', $3, $4, 'Demande d''effacement RGPD')`,
        [req.user.id, req.user.discord_username, u.id, u.discord_username]);
      await t.query('DELETE FROM users WHERE id = $1', [u.id]);
    });
    await webhook.notify('erased');
    return { ok: true };
  });
}
