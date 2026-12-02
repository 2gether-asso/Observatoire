// Carnet du ciel : historique PRIVÉ des étoiles (humeur + pensée), visible uniquement par son autrice ou auteur.
// Aucune route de modération n'y donne accès.
import { ApiError, HELP, MOODS, isSensitive, weatherOf } from '../lib/domain.js';
import { computeRecap, publicRecap } from '../lib/recap.js';

// Rappels « souvenir » et « progression ».
export const OFFSETS = [
  { key: '1m', interval: '1 month', label: 'Il y a un mois' },
  { key: '6m', interval: '6 months', label: 'Il y a six mois' },
  { key: '1y', interval: '1 year', label: 'Il y a un an' },
];
const WINDOW_DAYS = 30;   // fenêtre comparée en mode progression
const SOUVENIR_SLACK = 3; // si aucune étoile le jour exact, on cherche à ± 3 jours

export default async function journalRoutes(app, { config, db }) {
  // Une fonction, pas un objet partagé : @fastify/rate-limit ajoute son contrôle au tableau onRequest
  // de chaque route limitée, et un tableau partagé ferait hériter cette limite aux routes déclarées ensuite.
  const guard = () => ({ onRequest: [app.authenticate, app.requireCharter] });
  const tz = config.timezone;

  const today = async () => (await db.query(`SELECT to_char((now() AT TIME ZONE $1)::date, 'YYYY-MM-DD') AS d`, [tz])).rows[0].d;

  async function windowOf(userId, endDay) {
    const { rows } = await db.query(
      `SELECT mood, count(*)::int AS n FROM mood_entries
        WHERE user_id = $1 AND day > $2::date - $3::int AND day <= $2::date GROUP BY mood`,
      [userId, endDay, WINDOW_DAYS]);
    const { rows: [d] } = await db.query(
      `SELECT count(DISTINCT day)::int AS days FROM mood_entries
        WHERE user_id = $1 AND day > $2::date - $3::int AND day <= $2::date`, [userId, endDay, WINDOW_DAYS]);
    const w = weatherOf(Object.fromEntries(rows.map((r) => [r.mood, r.n])));
    return { ...w, days: d.days, to: endDay };
  }

  // GET /api/journal?year=2026 — toutes les entrées de l'année, pour le tableau de couleurs.
  app.get('/api/journal', {
    ...guard(),
    schema: { querystring: { type: 'object', properties: { year: { type: 'integer', minimum: 2000, maximum: 2100 } } } },
  }, async (req) => {
    const me = req.user.id;
    const todayStr = await today();
    const year = req.query.year || Number(todayStr.slice(0, 4));
    const [settings, entries, years] = await Promise.all([
      db.query('SELECT journal_enabled, journal_reminders FROM users WHERE id = $1', [me]),
      db.query(
        `SELECT id, to_char(day, 'YYYY-MM-DD') AS day, mood, thought, source, created_at FROM mood_entries
          WHERE user_id = $1 AND day >= make_date($2::int, 1, 1) AND day < make_date($2::int + 1, 1, 1)
          ORDER BY day, created_at`, [me, year]),
      db.query(`SELECT DISTINCT extract(year FROM day)::int AS y FROM mood_entries WHERE user_id = $1 ORDER BY y`, [me]),
    ]);
    const yearSet = new Set(years.rows.map((r) => r.y));
    yearSet.add(Number(todayStr.slice(0, 4)));
    return {
      enabled: settings.rows[0].journal_enabled,
      reminders_enabled: settings.rows[0].journal_reminders,
      today: todayStr,
      year,
      years: [...yearSet].sort(),
      entries: entries.rows,
    };
  });

  // GET /api/journal/reminders — il y a 1 mois, 6 mois, 1 an : souvenir (l'étoile de ce jour-là)
  // et progression (le ciel des 30 jours d'alors comparé aux 30 derniers jours).
  app.get('/api/journal/reminders', guard(), async (req) => {
    const me = req.user.id;
    const { rows: [u] } = await db.query('SELECT journal_reminders FROM users WHERE id = $1', [me]);
    const todayStr = await today();
    if (!u.journal_reminders) return { enabled: false, today: todayStr, reminders: [] };

    const now = await windowOf(me, todayStr);
    const reminders = [];
    for (const o of OFFSETS) {
      const { rows: [t] } = await db.query(
        `SELECT to_char(($1::date - $2::interval)::date, 'YYYY-MM-DD') AS d`, [todayStr, o.interval]);
      const target = t.d;
      const { rows: [s] } = await db.query(
        `SELECT id, to_char(day, 'YYYY-MM-DD') AS day, mood, thought, abs(day - $2::date)::int AS dist
           FROM mood_entries
          WHERE user_id = $1 AND day BETWEEN $2::date - $3::int AND $2::date + $3::int
          ORDER BY abs(day - $2::date), created_at DESC LIMIT 1`, [me, target, SOUVENIR_SLACK]);
      const then = await windowOf(me, target);
      if (!s && !then.total) continue;
      reminders.push({
        key: o.key, label: o.label, target_day: target,
        souvenir: s ? { id: s.id, day: s.day, mood: s.mood, thought: s.thought, exact: s.dist === 0 } : null,
        then, now,
      });
    }
    return { enabled: true, today: todayStr, reminders };
  });

  // POST /api/journal/entries — noter son humeur du jour SEULEMENT dans son carnet (aucune étoile publique).
  // Une note par jour, que l'on peut modifier le jour même. Écrire une note vaut accord pour tenir le carnet.
  // Contenu privé : jamais transmis à l'équipe ; si des mots inquiètent, on propose seulement les ressources d'aide.
  app.post('/api/journal/entries', {
    ...guard(),
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    schema: { body: { type: 'object', required: ['mood'], additionalProperties: false, properties: {
      mood: { type: 'string', enum: MOODS },
      thought: { type: 'string', maxLength: 140 },
    } } },
  }, async (req) => {
    const me = req.user.id;
    const thought = (req.body.thought || '').trim();
    const result = await db.tx(async (t) => {
      await t.query(
        `UPDATE users SET journal_enabled = true, journal_consent_at = COALESCE(journal_consent_at, now())
          WHERE id = $1 AND NOT journal_enabled`, [me]);
      const { rows: [existing] } = await t.query(
        `SELECT id FROM mood_entries
          WHERE user_id = $1 AND source = 'carnet' AND day = (now() AT TIME ZONE $2)::date FOR UPDATE`, [me, tz]);
      const { rows: [entry] } = existing
        ? await t.query(
          `UPDATE mood_entries SET mood = $2, thought = $3, created_at = now() WHERE id = $1
           RETURNING id, to_char(day, 'YYYY-MM-DD') AS day, mood, thought, source, created_at`,
          [existing.id, req.body.mood, thought])
        : await t.query(
          `INSERT INTO mood_entries (user_id, mood, thought, day, source)
                VALUES ($1, $2, $3, (now() AT TIME ZONE $4)::date, 'carnet')
           RETURNING id, to_char(day, 'YYYY-MM-DD') AS day, mood, thought, source, created_at`,
          [me, req.body.mood, thought, tz]);
      return { entry, replaced: !!existing };
    });
    return { ...result, help: isSensitive(thought) ? HELP : null };
  });

  // POST /api/journal/settings — activer / désactiver le carnet et les rappels.
  app.post('/api/journal/settings', {
    ...guard(),
    schema: { body: { type: 'object', additionalProperties: false, properties: {
      enabled: { type: 'boolean' }, reminders: { type: 'boolean' },
    } } },
  }, async (req) => {
    const { enabled, reminders } = req.body;
    if (enabled !== undefined) {
      await db.query(
        `UPDATE users SET journal_enabled = $2,
                journal_consent_at = CASE WHEN $2 THEN now() ELSE journal_consent_at END
          WHERE id = $1`, [req.user.id, enabled]);
    }
    if (reminders !== undefined) await db.query('UPDATE users SET journal_reminders = $2 WHERE id = $1', [req.user.id, reminders]);
    return { ok: true };
  });

  app.delete('/api/journal/entries/:id', {
    ...guard(),
    schema: { params: { type: 'object', properties: { id: { type: 'string', format: 'uuid' } } } },
  }, async (req) => {
    const res = await db.query('DELETE FROM mood_entries WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (!(res.rowCount ?? res.affectedRows)) throw new ApiError(404, 'not_found', 'Cette entrée n\'existe plus.');
    return { ok: true };
  });

  // DELETE /api/journal — effacer tout son carnet (?recaps=true : aussi les récaps annuels archivés).
  app.delete('/api/journal', {
    ...guard(),
    schema: { querystring: { type: 'object', properties: { recaps: { type: 'boolean' } } } },
  }, async (req) => {
    await db.query('DELETE FROM mood_entries WHERE user_id = $1', [req.user.id]);
    if (req.query.recaps) await db.query('DELETE FROM journal_recaps WHERE user_id = $1', [req.user.id]);
    return { ok: true };
  });

  // GET /api/journal/recaps — récaps annuels archivés. Une année n'est archivée qu'une fois terminée
  // (à partir du 1er janvier suivant), et seulement à partir de RECAP_FIRST_YEAR.
  // L'archive est créée à la première consultation, puis conservée telle quelle, sans limite de durée,
  // tant que le compte existe ou jusqu'à ce que la personne l'efface.
  app.get('/api/journal/recaps', guard(), async (req) => {
    const me = req.user.id;
    const currentYear = Number((await today()).slice(0, 4));
    const first = config.recapFirstYear;
    if (currentYear > first) {
      const { rows: pending } = await db.query(
        `SELECT DISTINCT extract(year FROM e.day)::int AS y FROM mood_entries e
          WHERE e.user_id = $1 AND e.day >= make_date($2::int, 1, 1) AND e.day < make_date($3::int, 1, 1)
            AND NOT EXISTS (SELECT 1 FROM journal_recaps r WHERE r.user_id = $1 AND r.year = extract(year FROM e.day)::int)
            AND NOT EXISTS (SELECT 1 FROM journal_recap_skips s WHERE s.user_id = $1 AND s.year = extract(year FROM e.day)::int)`,
        [me, first, currentYear]);
      for (const { y } of pending) {
        const { rows } = await db.query(
          `SELECT to_char(day, 'YYYY-MM-DD') AS day, mood FROM mood_entries
            WHERE user_id = $1 AND day >= make_date($2::int, 1, 1) AND day < make_date($2::int + 1, 1, 1)
            ORDER BY day, created_at`, [me, y]);
        const r = computeRecap(y, rows);
        await db.query(
          `INSERT INTO journal_recaps (user_id, year, days, entries, counts, months, seasons, top_mood, best_month, grid)
                VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8, $9, $10)
           ON CONFLICT (user_id, year) DO NOTHING`,
          [me, y, r.days, r.entries, JSON.stringify(r.counts), JSON.stringify(r.months), JSON.stringify(r.seasons), r.top_mood, r.best_month, r.grid]);
      }
    }
    const [{ rows }, { rows: skips }] = await Promise.all([
      db.query('SELECT * FROM journal_recaps WHERE user_id = $1 ORDER BY year', [me]),
      db.query('SELECT year FROM journal_recap_skips WHERE user_id = $1 ORDER BY year', [me]),
    ]);
    return {
      first_year: first,
      current_year: currentYear,
      recaps: rows.map(publicRecap),
      erased_years: skips.map((s) => s.year), // récaps effacés, non recréés automatiquement
    };
  });

  // Effacer un récap, ou tous (DELETE /api/journal/recaps) : il ne sera PAS recréé automatiquement.
  const eraseRecaps = (userId, year = null) => db.tx(async (t) => {
    const { rows } = await t.query(
      `DELETE FROM journal_recaps WHERE user_id = $1 AND ($2::int IS NULL OR year = $2::int) RETURNING year`, [userId, year]);
    const years = new Set(rows.map((r) => r.year));
    if (year !== null) years.add(year);
    for (const y of years) {
      await t.query('INSERT INTO journal_recap_skips (user_id, year) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, y]);
    }
    return [...years].sort();
  });

  app.delete('/api/journal/recaps/:year', {
    ...guard(),
    schema: { params: { type: 'object', properties: { year: { type: 'integer', minimum: 2000, maximum: 2100 } } } },
  }, async (req) => ({ ok: true, erased: await eraseRecaps(req.user.id, req.params.year) }));

  app.delete('/api/journal/recaps', guard(), async (req) => ({ ok: true, erased: await eraseRecaps(req.user.id) }));

  // POST /api/journal/recaps/restore — la personne change d'avis : les récaps effacés pourront être recréés
  // à partir des entrées qui restent dans son carnet (à la prochaine consultation).
  app.post('/api/journal/recaps/restore', guard(), async (req) => {
    await db.query('DELETE FROM journal_recap_skips WHERE user_id = $1', [req.user.id]);
    return { ok: true };
  });
}

