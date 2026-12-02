// Profil anonyme : session, charte, blocages, masquages, signalements, RGPD.
import { ApiError, TARGET_TABLES } from '../lib/domain.js';
import { publicUser } from './auth.js';

const uuid = { type: 'string', format: 'uuid' };

export async function excerptOf(db, type, id) {
  const t = TARGET_TABLES[type];
  if (!t) return null;
  const { rows: [row] } = await db.query(`SELECT ${t.text} AS text FROM ${t.table} WHERE id = $1`, [id]);
  return row ? row.text : null;
}

export default async function meRoutes(app, { config, db, webhook }) {
  // Une fonction, pas un objet partagé : @fastify/rate-limit ajoute son contrôle au tableau onRequest
  // de chaque route limitée, et un tableau partagé ferait hériter cette limite aux routes déclarées ensuite.
  const auth = () => ({ onRequest: [app.authenticate] });

  // GET /api/me — accessible avant l'acceptation de la charte (le front en a besoin pour l'afficher).
  app.get('/api/me', auth(), async (req) => {
    const id = req.user.id;
    const [blocks, hidden, reports] = await Promise.all([
      db.query('SELECT id, alias, context, created_at FROM user_blocks WHERE blocker_id = $1 ORDER BY created_at DESC', [id]),
      db.query('SELECT count(*)::int AS n FROM user_hidden_items WHERE user_id = $1', [id]),
      db.query('SELECT id, target_type, target_id, reason, resolved, created_at FROM reports WHERE reporter_id = $1 ORDER BY created_at DESC LIMIT 50', [id]),
    ]);
    const myReports = await Promise.all(reports.rows.map(async (r) => ({
      id: r.id, target_type: r.target_type, reason: r.reason, resolved: r.resolved, created_at: r.created_at,
      excerpt: (await excerptOf(db, r.target_type, r.target_id)) ?? '(contenu supprimé)',
    })));
    return {
      ...publicUser(req.user, config),
      blocks: blocks.rows,
      hidden_count: hidden.rows[0].n,
      reports: myReports,
      settings: { transitMs: config.letterTransitMinutes * 60e3 },
    };
  });

  app.post('/api/me/charter', {
    ...auth(),
    schema: { body: { type: 'object', required: ['version'], properties: { version: { type: 'string', maxLength: 20 } } } },
  }, async (req) => {
    if (req.body.version !== config.charterVersion) {
      throw new ApiError(409, 'charter_outdated', 'Une nouvelle version de la charte est disponible : recharge la page.', { charter_version: config.charterVersion });
    }
    await db.query('UPDATE users SET charter_version = $2, charter_accepted_at = now() WHERE id = $1', [req.user.id, config.charterVersion]);
    return { ok: true };
  });

  app.delete('/api/me/blocks/:id', { ...auth(), schema: { params: { type: 'object', properties: { id: uuid } } } }, async (req) => {
    await db.query('DELETE FROM user_blocks WHERE id = $1 AND blocker_id = $2', [req.params.id, req.user.id]);
    return { ok: true };
  });

  app.delete('/api/me/hidden', auth(), async (req) => {
    await db.query('DELETE FROM user_hidden_items WHERE user_id = $1', [req.user.id]);
    return { ok: true };
  });

  // GET /api/me/export — droit d'accès et de portabilité : toutes mes données, en JSON, en libre-service.
  // Seulement ce que j'ai écrit ou choisi (pas les lettres reçues, qui appartiennent à l'autre personne).
  app.get('/api/me/export', { ...auth(), config: { rateLimit: { max: 5, timeWindow: '10 minutes' } } }, async (req, reply) => {
    const id = req.user.id;
    const q = async (sql) => (await db.query(sql, [id])).rows;
    const [account] = await q(`SELECT discord_id, discord_username, role_tier, charter_version, charter_accepted_at,
                                      journal_enabled, journal_consent_at, journal_reminders, erasure_requested_at, created_at, last_seen_at
                                 FROM users WHERE id = $1`);
    const data = {
      exported_at: new Date().toISOString(),
      account,
      stars: await q('SELECT alias, mood, thought, status, created_at, expires_at FROM sky_stars WHERE user_id = $1 ORDER BY created_at'),
      journal: await q(`SELECT to_char(day, 'YYYY-MM-DD') AS day, mood, thought, created_at FROM mood_entries WHERE user_id = $1 ORDER BY day`),
      journal_recaps: await q('SELECT year, days, entries, counts, months, seasons, top_mood, best_month, grid FROM journal_recaps WHERE user_id = $1 ORDER BY year'),
      letter_threads: await q(`SELECT theme, status, CASE WHEN user_a_id = $1 THEN alias_a ELSE alias_b END AS my_alias, created_at, closed_at
                                 FROM letter_threads WHERE $1 IN (user_a_id, user_b_id) ORDER BY created_at`),
      letters_sent: await q('SELECT body, is_closing, status, sent_at, deliver_at FROM letters WHERE sender_id = $1 ORDER BY sent_at'),
      echo_questions: await q('SELECT question, status, created_at FROM echo_questions WHERE user_id = $1 ORDER BY created_at'),
      echo_answers: await q('SELECT alias, answer, status, comfort_count, created_at FROM echo_answers WHERE user_id = $1 ORDER BY created_at'),
      remedies: await q('SELECT alias, need_tag, category, title, body, link, status, created_at FROM apothecary_remedies WHERE user_id = $1 ORDER BY created_at'),
      reports_made: await q('SELECT target_type, reason, details, resolved, created_at FROM reports WHERE reporter_id = $1 ORDER BY created_at'),
      blocks: await q('SELECT alias, context, created_at FROM user_blocks WHERE blocker_id = $1 ORDER BY created_at'),
    };
    reply.header('Content-Disposition', 'attachment; filename="observatoire-mes-donnees.json"');
    return data;
  });

  // Demande d'effacement (RGPD) : traitée par l'équipe sous 30 jours.
  app.post('/api/me/erasure', auth(), async (req) => {
    await db.query('UPDATE users SET erasure_requested_at = COALESCE(erasure_requested_at, now()) WHERE id = $1', [req.user.id]);
    await webhook.notify('erasure');
    return { ok: true };
  });
}
