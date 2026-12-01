// POST /api/reports — signale un contenu, le masque pour la personne et prévient l'équipe.
import { ApiError, TARGET_TABLES, TARGET_TYPES } from '../lib/domain.js';

export default async function reportRoutes(app, { db, webhook }) {
  app.post('/api/reports', {
    onRequest: [app.authenticate, app.requireCharter],
    config: { rateLimit: { max: 20, timeWindow: '10 minutes' } },
    schema: {
      body: {
        type: 'object', required: ['target_type', 'target_id', 'reason'], additionalProperties: false,
        properties: {
          target_type: { type: 'string', enum: TARGET_TYPES },
          target_id: { type: 'string', format: 'uuid' },
          reason: { type: 'string', minLength: 2, maxLength: 120 },
          details: { type: 'string', maxLength: 500 },
        },
      },
    },
  }, async (req) => {
    const { target_type, target_id, reason } = req.body;
    const details = (req.body.details || '').trim();
    const t = TARGET_TABLES[target_type];
    const { rows: [target] } = await db.query(`SELECT ${t.text} AS text FROM ${t.table} WHERE id = $1`, [target_id]);
    if (!target) throw new ApiError(404, 'not_found', 'Ce contenu n\'existe plus.');

    await db.tx(async (tx) => {
      await tx.query(
        'INSERT INTO reports (reporter_id, target_type, target_id, reason, details) VALUES ($1, $2, $3, $4, $5)',
        [req.user.id, target_type, target_id, reason, details]);
      await tx.query(
        `INSERT INTO user_hidden_items (user_id, target_type, target_id) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, target_type, target_id) DO NOTHING`, [req.user.id, target_type, target_id]);
    });
    await webhook.notify('report', { type: target_type, reason });
    return { ok: true };
  });
}
