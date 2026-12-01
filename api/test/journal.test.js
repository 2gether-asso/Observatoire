import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, login } from './helpers.js';
import { createJobs } from '../src/jobs.js';

const star = (app, cookie, payload) => app.inject({ method: 'POST', url: '/api/sky/star', headers: { cookie }, payload: { pos_x: 50, pos_y: 50, ...payload } });
const get = async (app, cookie, url) => (await app.inject({ url, headers: { cookie } })).json();
const userId = async (db, name) => (await db.query('SELECT id FROM users WHERE discord_username = $1', [name])).rows[0].id;
const paris = async (db, expr = '0 days') =>
  (await db.query(`SELECT to_char(((now() AT TIME ZONE 'Europe/Paris')::date - $1::interval)::date, 'YYYY-MM-DD') AS d`, [expr])).rows[0].d;
const addEntry = (db, uid, day, mood, thought = '') =>
  db.query('INSERT INTO mood_entries (user_id, mood, thought, day) VALUES ($1, $2, $3, $4::date)', [uid, mood, thought, day]);

test('carnet désactivé par défaut : aucune copie sans accord explicite', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    assert.equal((await get(app, alice, '/api/sky')).journal_enabled, false);
    await star(app, alice, { mood: 'nuit', thought: 'Sans carnet.' });
    const j = await get(app, alice, '/api/journal');
    assert.equal(j.enabled, false);
    assert.equal(j.entries.length, 0);
    const { rows } = await db.query('SELECT journal_consent_at FROM users');
    assert.equal(rows[0].journal_consent_at, null);
  } finally { await close(); }
});

test('« garder dans mon carnet » : accord enregistré, entrée datée du jour (heure de Paris)', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const res = await star(app, alice, { mood: 'brume', thought: 'Un jour gris mais doux.', keep: true });
    assert.equal(res.json().kept, true);
    const j = await get(app, alice, '/api/journal');
    assert.equal(j.enabled, true);
    assert.equal(j.entries.length, 1);
    assert.equal(j.entries[0].day, await paris(db));
    assert.equal(j.entries[0].thought, 'Un jour gris mais doux.');
    assert.equal(j.today, await paris(db));
    assert.ok((await db.query('SELECT journal_consent_at FROM users')).rows[0].journal_consent_at);
    assert.equal((await get(app, alice, '/api/sky')).journal_enabled, true, 'la case sera pré-cochée la prochaine fois');
  } finally { await close(); }
});

test('carnet strictement privé : une autre personne ne voit ni ne supprime rien', async () => {
  const { app, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob', 'admin');
    await star(app, alice, { mood: 'soleil', thought: 'Secret.', keep: true });
    const entryId = (await get(app, alice, '/api/journal')).entries[0].id;
    assert.equal((await get(app, bob, '/api/journal')).entries.length, 0, 'même un·e admin ne voit pas le carnet des autres');
    const del = await app.inject({ method: 'DELETE', url: `/api/journal/entries/${entryId}`, headers: { cookie: bob } });
    assert.equal(del.statusCode, 404);
    assert.equal((await get(app, alice, '/api/journal')).entries.length, 1);
  } finally { await close(); }
});

test('une étoile mise de côté par le filtre reste dans le carnet privé', async () => {
  const { app, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const res = (await star(app, alice, { mood: 'pluie', thought: "J'ai envie d'en finir.", keep: true })).json();
    assert.equal(res.flagged, true);
    assert.equal(res.kept, true);
    assert.equal((await get(app, alice, '/api/journal')).entries.length, 1);
  } finally { await close(); }
});

test('années : filtre par année et liste des années disponibles', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const uid = await userId(db, 'alice');
    await addEntry(db, uid, '2025-06-01', 'vent');
    await addEntry(db, uid, '2025-12-31', 'nuit');
    const j = await get(app, alice, '/api/journal?year=2025');
    assert.deepEqual(j.entries.map((e) => e.day), ['2025-06-01', '2025-12-31']);
    assert.ok(j.years.includes(2025));
    assert.ok(j.years.includes(Number(j.today.slice(0, 4))), 'l\'année en cours est toujours proposée');
  } finally { await close(); }
});

test('rappels : souvenir exact, souvenir proche, progression sur 30 jours', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const uid = await userId(db, 'alice');
    const m1 = await paris(db, '1 month');
    const m6 = await paris(db, '6 months');
    await addEntry(db, uid, m1, 'pluie', 'Il pleuvait fort.');
    // il y a 6 mois : rien le jour exact, mais une étoile 2 jours avant
    await db.query(`INSERT INTO mood_entries (user_id, mood, thought, day) VALUES ($1, 'brume', 'Brouillard.', $2::date - 2)`, [uid, m6]);
    await db.query(`INSERT INTO mood_entries (user_id, mood, day) VALUES ($1, 'brume', $2::date - 10)`, [uid, m6]);
    // ces 30 derniers jours
    await addEntry(db, uid, await paris(db), 'soleil');
    await addEntry(db, uid, await paris(db, '3 days'), 'soleil');
    await addEntry(db, uid, await paris(db, '5 days'), 'nuit');

    const r = await get(app, alice, '/api/journal/reminders');
    assert.equal(r.enabled, true);
    const byKey = Object.fromEntries(r.reminders.map((x) => [x.key, x]));
    assert.ok(!byKey['1y'], 'pas de rappel à un an sans aucune étoile à cette période');

    assert.equal(byKey['1m'].souvenir.exact, true);
    assert.equal(byKey['1m'].souvenir.thought, 'Il pleuvait fort.');
    assert.equal(byKey['6m'].souvenir.exact, false);
    assert.equal(byKey['6m'].souvenir.mood, 'brume');
    assert.equal(byKey['6m'].then.days, 2);
    assert.deepEqual(byKey['6m'].then.parts, [{ mood: 'brume', pct: 100 }]);

    const now = byKey['1m'].now;
    assert.equal(now.days, 3);
    assert.equal(now.parts.reduce((a, p) => a + p.pct, 0), 100);
    assert.equal(now.dominant, 'soleil');
  } finally { await close(); }
});

test('réglages : rappels coupables, carnet désactivable, effacement complet', async () => {
  const { app, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    await star(app, alice, { mood: 'vent', keep: true });
    const post = (payload) => app.inject({ method: 'POST', url: '/api/journal/settings', headers: { cookie: alice }, payload });
    await post({ reminders: false });
    assert.deepEqual((await get(app, alice, '/api/journal/reminders')).reminders, []);
    await post({ enabled: false });
    assert.equal((await get(app, alice, '/api/journal')).enabled, false);
    assert.equal((await get(app, alice, '/api/journal')).entries.length, 1, 'désactiver ne supprime pas');
    await app.inject({ method: 'DELETE', url: '/api/journal', headers: { cookie: alice } });
    assert.equal((await get(app, alice, '/api/journal')).entries.length, 0);
  } finally { await close(); }
});

test('carnet seulement : aucune étoile publique, une note par jour modifiable, accord enregistré', async () => {
  const { app, db, webhook, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const note = (payload) => app.inject({ method: 'POST', url: '/api/journal/entries', headers: { cookie: alice }, payload });
    let res = (await note({ mood: 'brume', thought: 'Juste pour moi.' })).json();
    assert.equal(res.replaced, false);
    assert.equal(res.entry.source, 'carnet');
    assert.equal(res.entry.day, await paris(db));
    assert.equal((await get(app, alice, '/api/journal')).enabled, true, 'écrire une note vaut accord');
    assert.equal((await get(app, bob, '/api/sky')).stars.length, 0, 'rien dans le ciel public');

    res = (await note({ mood: 'soleil', thought: 'Finalement ça va mieux.' })).json();
    assert.equal(res.replaced, true);
    // Une étoile gardée le même jour reste une entrée distincte.
    await star(app, alice, { mood: 'nuit', keep: true });
    const j = await get(app, alice, '/api/journal');
    assert.deepEqual(j.entries.map((e) => [e.source, e.mood]).sort(), [['carnet', 'soleil'], ['star', 'nuit']]);
  } finally { await close(); }
});

test('carnet seulement : des mots inquiétants → ressources d\'aide, mais rien n\'est transmis à l\'équipe', async () => {
  const { app, webhook, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const res = (await app.inject({ method: 'POST', url: '/api/journal/entries', headers: { cookie: alice }, payload: { mood: 'pluie', thought: "J'ai envie d'en finir." } })).json();
    assert.ok(res.help.some((h) => h.tel === '3114'));
    assert.equal(webhook.sent.length, 0, 'contenu privé : aucune alerte envoyée');
  } finally { await close(); }
});

test('récaps : rien pour l\'année en cours, archive des années terminées, sans les mots', async () => {
  // Première année des récaps avancée à 2024 pour pouvoir tester des années terminées.
  const { app, db, close } = await setup({ config: { RECAP_FIRST_YEAR: '2024' } });
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const uid = await userId(db, 'alice');
    const currentYear = Number((await paris(db)).slice(0, 4));
    await addEntry(db, uid, '2023-05-01', 'vent');          // avant la première année : ignorée
    await addEntry(db, uid, '2024-01-01', 'brume', 'Secret');
    await addEntry(db, uid, '2024-01-01', 'soleil');       // même jour : la dernière colore la case
    await addEntry(db, uid, '2024-07-14', 'soleil');
    await addEntry(db, uid, '2024-12-31', 'nuit');
    await addEntry(db, uid, `${currentYear}-01-02`, 'pluie'); // année en cours : pas de récap

    const res = await get(app, alice, '/api/journal/recaps');
    assert.deepEqual(res.recaps.map((r) => r.year), [2024]);
    const r = res.recaps[0];
    assert.equal(r.days, 3);
    assert.equal(r.entries, 4);
    assert.deepEqual(r.counts, { brume: 1, soleil: 2, nuit: 1 });
    assert.equal(r.parts.reduce((a, p) => a + p.pct, 0), 100);
    assert.equal(r.top_mood, 'soleil');
    assert.equal(r.grid.length, 366, '2024 est bissextile');
    assert.equal(r.grid[0], 's');
    assert.equal(r.grid[195], 's', '14 juillet');
    assert.equal(r.grid[365], 'n');
    assert.deepEqual(r.seasons, { hiver: 'soleil', printemps: null, ete: 'soleil', automne: null });
    assert.doesNotMatch(JSON.stringify(res), /Secret/, 'aucun mot dans le récap');
    assert.deepEqual((await get(app, bob, '/api/journal/recaps')).recaps, [], 'récaps strictement privés');
  } finally { await close(); }
});

test('récaps : conservés quand on efface les entrées, effacés sur demande ou avec le compte', async () => {
  const { app, db, close } = await setup({ config: { RECAP_FIRST_YEAR: '2024' } });
  try {
    const alice = await login(app, 'alice');
    const uid = await userId(db, 'alice');
    await addEntry(db, uid, '2024-03-03', 'pluie');
    await addEntry(db, uid, '2025-03-03', 'vent');
    assert.equal((await get(app, alice, '/api/journal/recaps')).recaps.length, 2);

    // Effacer le carnet sans les récaps : l'archive reste, figée.
    await app.inject({ method: 'DELETE', url: '/api/journal', headers: { cookie: alice } });
    assert.equal((await get(app, alice, '/api/journal/recaps')).recaps.length, 2);

    await app.inject({ method: 'DELETE', url: '/api/journal/recaps/2024', headers: { cookie: alice } });
    assert.deepEqual((await get(app, alice, '/api/journal/recaps')).recaps.map((r) => r.year), [2025]);

    await app.inject({ method: 'DELETE', url: '/api/journal?recaps=true', headers: { cookie: alice } });
    assert.equal((await get(app, alice, '/api/journal/recaps')).recaps.length, 0);

    await addEntry(db, uid, '2024-03-03', 'pluie');
    await get(app, alice, '/api/journal/recaps');
    await db.query(`DELETE FROM users WHERE discord_username = 'alice'`);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM journal_recaps')).rows[0].n, 0);
  } finally { await close(); }
});

test('récaps : un récap effacé n\'est jamais recréé sans l\'accord de la personne', async () => {
  const { app, db, close } = await setup({ config: { RECAP_FIRST_YEAR: '2024' } });
  try {
    const alice = await login(app, 'alice');
    const uid = await userId(db, 'alice');
    await addEntry(db, uid, '2024-03-03', 'pluie');
    await addEntry(db, uid, '2025-03-03', 'vent');
    const recaps = async () => (await get(app, alice, '/api/journal/recaps'));
    assert.equal((await recaps()).recaps.length, 2);

    // Effacer un récap alors que les entrées de l'année existent encore : il ne revient pas.
    await app.inject({ method: 'DELETE', url: '/api/journal/recaps/2024', headers: { cookie: alice } });
    let r = await recaps();
    assert.deepEqual(r.recaps.map((x) => x.year), [2025]);
    assert.deepEqual(r.erased_years, [2024]);
    r = await recaps();
    assert.deepEqual(r.recaps.map((x) => x.year), [2025], 'toujours absent à la visite suivante');

    // Tout effacer d'un coup.
    const all = (await app.inject({ method: 'DELETE', url: '/api/journal/recaps', headers: { cookie: alice } })).json();
    assert.deepEqual(all.erased, [2025]);
    r = await recaps();
    assert.equal(r.recaps.length, 0);
    assert.deepEqual(r.erased_years, [2024, 2025]);
    const { rows } = await db.query('SELECT count(*)::int AS n FROM journal_recaps');
    assert.equal(rows[0].n, 0, 'aucun contenu conservé, seulement l\'année à ne pas recréer');

    // La personne change d'avis : les récaps sont recréés depuis les entrées restantes.
    await app.inject({ method: 'POST', url: '/api/journal/recaps/restore', headers: { cookie: alice } });
    r = await recaps();
    assert.deepEqual(r.recaps.map((x) => x.year), [2024, 2025]);
    assert.deepEqual(r.erased_years, []);

    await db.query(`DELETE FROM users WHERE discord_username = 'alice'`);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM journal_recap_skips')).rows[0].n, 0);
  } finally { await close(); }
});

test('l\'entrée du carnet survit à la purge de l\'étoile, et disparaît avec le compte', async () => {
  const { app, db, config, discord, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    await star(app, alice, { mood: 'soleil', keep: true });
    await db.query(`UPDATE sky_stars SET expires_at = now() - interval '1 minute'`);
    await createJobs({ db, discord, config, log: {} }).purge();
    const { rows } = await db.query('SELECT star_id FROM mood_entries');
    assert.deepEqual(rows, [{ star_id: null }]);
    await db.query(`DELETE FROM users WHERE discord_username = 'alice'`);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM mood_entries')).rows[0].n, 0);
  } finally { await close(); }
});
