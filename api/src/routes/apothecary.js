// Module 5 — L'Apothicairerie poétique : des remèdes écrits par les membres, relus avant de rejoindre les flacons.
import { ApiError, CATEGORIES, HELP, NEEDS, herboriste, isSensitive } from '../lib/domain.js';

// Seuls les liens web sont acceptés (jamais javascript:, data:…), puisqu'ils finissent dans un href.
function cleanLink(raw) {
  const link = (raw || '').trim();
  if (!link) return null;
  let url;
  try { url = new URL(link); } catch { url = null; }
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new ApiError(400, 'invalid_link', 'Le lien doit être une adresse web commençant par https://.');
  }
  return url.href;
}

export default async function apothecaryRoutes(app, { db, webhook }) {
  // Une fonction, pas un objet partagé : @fastify/rate-limit ajoute son contrôle au tableau onRequest
  // de chaque route limitée, et un tableau partagé ferait hériter cette limite aux routes déclarées ensuite.
  const guard = () => ({ onRequest: [app.authenticate, app.requireCharter] });

  // GET /api/apothecary/draw?need=…&exclude=… — une carte au hasard parmi les remèdes approuvés,
  // hors les siens, les masqués et ceux des personnes bloquées (dans les deux sens).
  // `exclude` (la carte affichée) passe en dernier : on ne retombe dessus que si c'est la seule.
  app.get('/api/apothecary/draw', {
    ...guard(),
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
    schema: {
      querystring: {
        type: 'object', required: ['need'], additionalProperties: false,
        properties: {
          need: { type: 'string', enum: NEEDS },
          exclude: { type: 'string', format: 'uuid' },
        },
      },
    },
  }, async (req) => {
    const me = req.user.id;
    const { rows: [remedy] } = await db.query(
      `SELECT r.id, r.alias, r.need_tag, r.category, r.title, r.body, r.link, r.created_at
         FROM apothecary_remedies r
        WHERE r.status = 'approved' AND r.need_tag = $2 AND r.user_id <> $1
          AND NOT EXISTS (SELECT 1 FROM user_hidden_items h WHERE h.user_id = $1 AND h.target_type = 'remedy' AND h.target_id = r.id)
          AND NOT EXISTS (SELECT 1 FROM user_blocks b
                           WHERE (b.blocker_id = $1 AND b.blocked_id = r.user_id)
                              OR (b.blocker_id = r.user_id AND b.blocked_id = $1))
        ORDER BY (r.id = $3::uuid) IS TRUE, random()
        LIMIT 1`, [me, req.query.need, req.query.exclude ?? null]);
    if (!remedy) throw new ApiError(404, 'empty', 'Ce flacon est encore vide. Et si tu y déposais le premier remède ?');
    return remedy;
  });

  // POST /api/apothecary/remedies — dépôt d'un remède, « à relire » par l'équipe avant publication.
  app.post('/api/apothecary/remedies', {
    ...guard(),
    config: { rateLimit: { max: 5, timeWindow: '10 minutes' } },
    schema: {
      body: {
        type: 'object', required: ['need_tag', 'category', 'title', 'body'], additionalProperties: false,
        properties: {
          need_tag: { type: 'string', enum: NEEDS },
          category: { type: 'string', enum: CATEGORIES },
          title: { type: 'string', maxLength: 200 },
          body: { type: 'string', maxLength: 1000 },
          link: { type: 'string', maxLength: 500 },
        },
      },
    },
  }, async (req) => {
    const title = req.body.title.trim();
    const body = req.body.body.trim();
    if (title.length < 2 || title.length > 80) throw new ApiError(400, 'invalid_title', 'Le titre doit faire entre 2 et 80 caractères.');
    if (body.length < 10 || body.length > 600) throw new ApiError(400, 'invalid_body', 'L\'ordonnance doit faire entre 10 et 600 caractères.');
    const link = cleanLink(req.body.link);
    const flagged = isSensitive(title, body);

    await db.query(
      `INSERT INTO apothecary_remedies (user_id, alias, need_tag, category, title, body, link, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [req.user.id, herboriste(), req.body.need_tag, req.body.category, title, body, link, flagged ? 'flagged' : 'pending']);

    if (flagged) {
      await webhook.notify('flagged', { type: 'remède', excerpt: `${title} — ${body}` });
      return { flagged: true, help: HELP };
    }
    await webhook.notify('review', { type: 'remède', excerpt: title });
    return { ok: true, status: 'pending' };
  });
}
