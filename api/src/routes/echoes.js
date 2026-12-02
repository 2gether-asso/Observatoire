// Module 4 — Le Mur des Échos : questions relues avant publication, réponses anonymes, « Ce mot m'a touché ».
// Pas de classement : le compteur de réconfort n'est visible que par la personne qui a écrit la réponse.
import { ApiError, HELP, astre, isSensitive } from '../lib/domain.js';

const uuid = { type: 'string', format: 'uuid' };
const params = { type: 'object', properties: { id: uuid } };

// Contenu visible pour $1 : approuvé, non masqué par $1, auteur·rice non bloqué·e dans un sens ou dans l'autre.
const visible = (alias, type) => `${alias}.status = 'approved'
  AND NOT EXISTS (SELECT 1 FROM user_hidden_items h WHERE h.user_id = $1 AND h.target_type = '${type}' AND h.target_id = ${alias}.id)
  AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = $1 AND b.blocked_id = ${alias}.user_id)
                                               OR (b.blocker_id = ${alias}.user_id AND b.blocked_id = $1))`;

export default async function echoRoutes(app, { db, webhook }) {
  // Une fonction, pas un objet partagé : @fastify/rate-limit ajoute son contrôle au tableau onRequest
  // de chaque route limitée, et un tableau partagé ferait hériter cette limite aux routes déclarées ensuite.
  const guard = () => ({ onRequest: [app.authenticate, app.requireCharter] });

  // GET /api/echoes/questions — le mur (questions approuvées) et mes propres questions encore en relecture.
  app.get('/api/echoes/questions', guard(), async (req) => {
    const { rows } = await db.query(
      `SELECT q.id, q.question, q.status, q.created_at,
              (SELECT count(*)::int FROM echo_answers a WHERE a.question_id = q.id AND ${visible('a', 'answer')}) AS answers_count
         FROM echo_questions q
        WHERE (${visible('q', 'question')}) OR (q.user_id = $1 AND q.status <> 'approved')
        ORDER BY (q.status <> 'approved') DESC, q.created_at DESC
        LIMIT 300`, [req.user.id]);
    return rows;
  });

  // GET /api/echoes/questions/:id — une question et ses échos (les miens, même mis de côté).
  app.get('/api/echoes/questions/:id', { ...guard(), schema: { params } }, async (req) => {
    const me = req.user.id;
    const { rows: [q] } = await db.query(
      `SELECT q.id, q.question, q.status, q.created_at FROM echo_questions q
        WHERE q.id = $2 AND ((${visible('q', 'question')}) OR q.user_id = $1)`, [me, req.params.id]);
    if (!q) throw new ApiError(404, 'not_found', 'Cette question n\'est plus sur le mur.');
    const { rows: answers } = await db.query(
      `SELECT a.id, a.alias, a.answer, a.status, a.created_at, (a.user_id = $1) AS is_mine,
              CASE WHEN a.user_id = $1 THEN a.comfort_count END AS comfort_count,
              EXISTS (SELECT 1 FROM echo_comforts c WHERE c.answer_id = a.id AND c.user_id = $1) AS comforted_by_me
         FROM echo_answers a
        WHERE a.question_id = $2 AND (a.user_id = $1 OR (${visible('a', 'answer')}))
        ORDER BY a.created_at`, [me, q.id]);
    return { ...q, answers };
  });

  // POST /api/echoes/questions — proposer une question (relue avant publication).
  app.post('/api/echoes/questions', {
    ...guard(),
    config: { rateLimit: { max: 5, timeWindow: '1 hour' } },
    schema: { body: { type: 'object', required: ['question'], properties: { question: { type: 'string', maxLength: 400 } } } },
  }, async (req) => {
    const question = req.body.question.trim();
    if (question.length < 8 || question.length > 200) throw new ApiError(400, 'invalid_question', 'La question doit faire entre 8 et 200 caractères.');
    const flagged = isSensitive(question);
    await db.query('INSERT INTO echo_questions (user_id, question, status) VALUES ($1, $2, $3)',
      [req.user.id, question, flagged ? 'flagged' : 'pending']);
    if (flagged) {
      await webhook.notify('flagged', { type: 'question', excerpt: question });
      return { flagged: true, help: HELP };
    }
    await webhook.notify('review', { type: 'question', excerpt: question });
    return { ok: true, status: 'pending' };
  });

  // POST /api/echoes/questions/:id/answers — déposer une carte. Même nom d'astre pour toutes mes cartes sous une question.
  app.post('/api/echoes/questions/:id/answers', {
    ...guard(),
    config: { rateLimit: { max: 10, timeWindow: '10 minutes' } },
    schema: { params, body: { type: 'object', required: ['answer'], properties: { answer: { type: 'string', maxLength: 800 } } } },
  }, async (req) => {
    const me = req.user.id;
    const answer = req.body.answer.trim();
    if (!answer || answer.length > 600) throw new ApiError(400, 'invalid_answer', 'Ta carte doit faire entre 1 et 600 caractères.');
    const flagged = isSensitive(answer);
    const row = await db.tx(async (t) => {
      const { rows: [q] } = await t.query(
        `SELECT q.id FROM echo_questions q WHERE q.id = $2 AND ${visible('q', 'question')}`, [me, req.params.id]);
      if (!q) throw new ApiError(404, 'not_found', 'Cette question n\'est plus sur le mur.');
      const { rows: [prev] } = await t.query(
        'SELECT alias FROM echo_answers WHERE question_id = $1 AND user_id = $2 LIMIT 1', [q.id, me]);
      const { rows: [a] } = await t.query(
        `INSERT INTO echo_answers (question_id, user_id, alias, answer, status) VALUES ($1, $2, $3, $4, $5)
         RETURNING id, alias, answer, status, created_at`, [q.id, me, prev?.alias || astre(), answer, flagged ? 'flagged' : 'approved']);
      return a;
    });
    if (flagged) {
      await webhook.notify('flagged', { type: 'écho', excerpt: answer });
      return { flagged: true, help: HELP };
    }
    return { answer: { ...row, is_mine: true, comfort_count: 0, comforted_by_me: false } };
  });

  // POST /api/echoes/answers/:id/comfort — « Ce mot m'a touché » : une fois par personne, jamais sur sa propre carte.
  app.post('/api/echoes/answers/:id/comfort', {
    ...guard(),
    config: { rateLimit: { max: 60, timeWindow: '10 minutes' } },
    schema: { params },
  }, async (req) => {
    const me = req.user.id;
    await db.tx(async (t) => {
      const { rows: [a] } = await t.query(
        `SELECT a.id, a.user_id FROM echo_answers a WHERE a.id = $2 AND ${visible('a', 'answer')}`, [me, req.params.id]);
      if (!a) throw new ApiError(404, 'not_found', 'Cette carte n\'est plus sur le mur.');
      if (a.user_id === me) throw new ApiError(400, 'own_answer', 'C\'est ta propre carte.');
      const ins = await t.query(
        'INSERT INTO echo_comforts (user_id, answer_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [me, a.id]);
      if (ins.affectedRows ?? ins.rowCount) {
        await t.query('UPDATE echo_answers SET comfort_count = comfort_count + 1 WHERE id = $1', [a.id]);
      }
    });
    return { ok: true };
  });
}
