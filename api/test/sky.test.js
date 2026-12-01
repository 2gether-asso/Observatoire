import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, login } from './helpers.js';
import { weatherOf } from '../src/lib/domain.js';
import { createJobs } from '../src/jobs.js';

const post = (app, cookie, payload) => app.inject({ method: 'POST', url: '/api/sky/star', headers: { cookie }, payload });
const sky = async (app, cookie) => (await app.inject({ url: '/api/sky', headers: { cookie } })).json();

test('météo : pourcentages dont la somme fait 100, humeur dominante', () => {
  const w = weatherOf({ brume: 10, soleil: 7, nuit: 5, pluie: 3, vent: 1 });
  assert.equal(w.total, 26);
  assert.equal(w.parts.reduce((a, p) => a + p.pct, 0), 100);
  assert.equal(w.dominant, 'brume');
  assert.deepEqual(weatherOf({}), { total: 0, parts: [], dominant: null });
});

test('allumer une étoile : visible, une seule à la fois, position bornée', async () => {
  const { app, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const res = await post(app, alice, { mood: 'brume', thought: '  Un petit mot.  ', pos_x: 100, pos_y: 0 });
    assert.equal(res.statusCode, 200);
    const { star } = res.json();
    assert.equal(star.thought, 'Un petit mot.');
    assert.equal(star.pos_x, 97);
    assert.equal(star.pos_y, 4);
    assert.match(star.alias, /#\d+$/);

    const again = await post(app, alice, { mood: 'nuit', pos_x: 50, pos_y: 50 });
    assert.equal(again.statusCode, 409);
    assert.equal(again.json().error.code, 'already_lit');

    const data = await sky(app, alice);
    assert.equal(data.stars.length, 1);
    assert.equal(data.stars[0].is_mine, true);
    assert.ok(data.my_star);
    assert.equal(data.members_total, 1);
    assert.equal(data.weather.dominant, 'brume');
    assert.doesNotMatch(JSON.stringify(data), /user_id|discord/);
  } finally { await close(); }
});

test('validation : pensée > 140 caractères ou humeur inconnue → 400', async () => {
  const { app, close } = await setup();
  try {
    const c = await login(app);
    assert.equal((await post(app, c, { mood: 'nuit', thought: 'x'.repeat(141), pos_x: 1, pos_y: 1 })).statusCode, 400);
    assert.equal((await post(app, c, { mood: 'orage', pos_x: 1, pos_y: 1 })).statusCode, 400);
  } finally { await close(); }
});

test('filtre de détresse : quarantaine, ressources d\'aide, webhook sans identité', async () => {
  const { app, webhook, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const res = await post(app, alice, { mood: 'pluie', thought: "J'ai envie d'en finir.", pos_x: 30, pos_y: 30 });
    assert.equal(res.json().flagged, true);
    assert.ok(res.json().help.some((h) => h.tel === '3114'));
    assert.equal((await sky(app, bob)).stars.length, 0, 'invisible pour les autres');
    assert.equal((await sky(app, alice)).stars.length, 0, 'mise de côté, même pour l\'autrice');
    assert.equal(webhook.sent.at(-1).kind, 'flagged');
    assert.doesNotMatch(webhook.sent.at(-1).content, /alice/);
    // Une étoile mise en quarantaine n'empêche pas d'en rallumer une.
    assert.equal((await post(app, alice, { mood: 'nuit', pos_x: 30, pos_y: 30 })).statusCode, 200);
  } finally { await close(); }
});

test('signalement : l\'étoile est masquée pour la personne qui signale, pas pour les autres', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const carla = await login(app, 'carla');
    const { star } = (await post(app, alice, { mood: 'soleil', thought: 'Coucou', pos_x: 10, pos_y: 10 })).json();
    const rep = await app.inject({ method: 'POST', url: '/api/reports', headers: { cookie: bob }, payload: { target_type: 'star', target_id: star.id, reason: 'Spam ou hors-sujet' } });
    assert.equal(rep.statusCode, 200);
    assert.equal((await sky(app, bob)).stars.length, 0);
    assert.equal((await sky(app, carla)).stars.length, 1);
    const me = (await app.inject({ url: '/api/me', headers: { cookie: bob } })).json();
    assert.equal(me.hidden_count, 1);
    assert.equal(me.reports[0].excerpt, 'Coucou');
    const { rows } = await db.query('SELECT count(*)::int AS n FROM reports');
    assert.equal(rows[0].n, 1);
  } finally { await close(); }
});

test('blocage : les étoiles sont invisibles dans les deux sens', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    await post(app, alice, { mood: 'soleil', pos_x: 10, pos_y: 10 });
    await post(app, bob, { mood: 'nuit', pos_x: 20, pos_y: 20 });
    await db.query(`INSERT INTO user_blocks (blocker_id, blocked_id)
                    SELECT a.id, b.id FROM users a, users b WHERE a.discord_username = 'alice' AND b.discord_username = 'bob'`);
    assert.equal((await sky(app, alice)).stars.length, 1, 'alice ne voit que la sienne');
    assert.equal((await sky(app, bob)).stars.length, 1, 'bob ne voit plus celle d\'alice');
    assert.equal((await sky(app, alice)).weather.total, 2, 'la météo reste collective');
  } finally { await close(); }
});

test('purge : étoiles expirées supprimées ; journal de modération en ajout seul', async () => {
  const { app, db, config, discord, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    await post(app, alice, { mood: 'soleil', pos_x: 10, pos_y: 10 });
    await db.query(`UPDATE sky_stars SET expires_at = now() - interval '1 minute'`);
    await db.query(`INSERT INTO audit_log (actor_username, action, reason) VALUES ('admin', 'reveal', 'récent'),
                    ('admin', 'reveal', 'ancien')`);
    await assert.rejects(db.query(`UPDATE audit_log SET reason = 'falsifié'`), /modification interdite/);
    await assert.rejects(db.query(`DELETE FROM audit_log`), /suppression interdite/);

    await createJobs({ db, discord, config, log: {} }).purge();
    const { rows } = await db.query('SELECT count(*)::int AS n FROM sky_stars');
    assert.equal(rows[0].n, 0);
    const { rows: log } = await db.query('SELECT count(*)::int AS n FROM audit_log');
    assert.equal(log[0].n, 2, 'les entrées récentes du journal sont conservées');

    // L'effacement d'un compte ne casse pas le journal : la référence passe à NULL.
    await db.query(`INSERT INTO audit_log (actor_username, action, reason, subject_user_id, subject_username)
                    SELECT 'admin', 'ban', 'test', id, discord_username FROM users WHERE discord_username = 'alice'`);
    await db.query(`DELETE FROM users WHERE discord_username = 'alice'`);
    const { rows: [entry] } = await db.query(`SELECT subject_user_id, subject_username FROM audit_log WHERE action = 'ban'`);
    assert.deepEqual(entry, { subject_user_id: null, subject_username: 'alice' });
  } finally { await close(); }
});
