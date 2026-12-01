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
  const auth = { onRequest: [app.authenticate] };

  // GET /api/me — accessible avant l'acceptation de la charte (le front en a besoin pour l'afficher).
  app.get('/api/me', auth, async (req) => {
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
    ...auth,
    schema: { body: { type: 'object', required: ['version'], properties: { version: { type: 'string', maxLength: 20 } } } },
  }, async (req) => {
    if (req.body.version !== config.charterVersion) {
      throw new ApiError(409, 'charter_outdated', 'Une nouvelle version de la charte est disponible : recharge la page.', { charter_version: config.charterVersion });
    }
    await db.query('UPDATE users SET charter_version = $2, charter_accepted_at = now() WHERE id = $1', [req.user.id, config.charterVersion]);
    return { ok: true };
  });

  app.delete('/api/me/blocks/:id', { ...auth, schema: { params: { type: 'object', properties: { id: uuid } } } }, async (req) => {
    await db.query('DELETE FROM user_blocks WHERE id = $1 AND blocker_id = $2', [req.params.id, req.user.id]);
    return { ok: true };
  });

  app.delete('/api/me/hidden', auth, async (req) => {
    await db.query('DELETE FROM user_hidden_items WHERE user_id = $1', [req.user.id]);
    return { ok: true };
  });

  // Demande d'effacement (RGPD) : traitée par l'équipe sous 30 jours.
  app.post('/api/me/erasure', auth, async (req) => {
    await db.query('UPDATE users SET erasure_requested_at = COALESCE(erasure_requested_at, now()) WHERE id = $1', [req.user.id]);
    await webhook.notify('erasure');
    return { ok: true };
  });
}
