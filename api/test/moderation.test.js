import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, login } from './helpers.js';

const req = (app, cookie, method, url, payload) => app.inject({ method, url, headers: { cookie }, payload });
const queue = async (app, cookie) => (await req(app, cookie, 'GET', '/api/mod/queue')).json();
const remedy = (title = 'Gymnopédie n°1') => ({ need_tag: 'calme', category: 'musique', title, body: 'À écouter les yeux fermés, en respirant lentement.' });
const userId = async (db, name) => (await db.query('SELECT id FROM users WHERE discord_username = $1', [name])).rows[0].id;
const REASON = 'Contenu en quarantaine : besoin de contacter la personne.';

test('accès : membres refusés, modération et admins acceptés ; levée et suspension réservées aux admins', async () => {
  const { app, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const mod = await login(app, 'mona', 'moderator');
    const adm = await login(app, 'ada', 'admin');
    for (const url of ['/api/mod/queue', '/api/mod/audit']) {
      assert.equal((await req(app, alice, 'GET', url)).statusCode, 403);
      assert.equal((await req(app, mod, 'GET', url)).statusCode, 200);
      assert.equal((await req(app, adm, 'GET', url)).statusCode, 200);
    }
    const id = '00000000-0000-4000-8000-000000000000';
    assert.equal((await req(app, mod, 'POST', '/api/mod/reveal', { target_type: 'remedy', target_id: id, reason: REASON })).statusCode, 403);
    assert.equal((await req(app, mod, 'POST', `/api/mod/users/${id}/ban`, { banned: true, reason: 'test' })).statusCode, 403);
  } finally { await close(); }
});

test('file de relecture : quarantaine en tête, sans identité, référence stable par compte', async () => {
  const { app, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const mod = await login(app, 'mona', 'moderator');
    await req(app, alice, 'POST', '/api/apothecary/remedies', remedy('Premier'));
    await req(app, alice, 'POST', '/api/apothecary/remedies', remedy('Second'));
    await req(app, bob, 'POST', '/api/sky/star', { mood: 'pluie', thought: "J'ai envie d'en finir.", pos_x: 10, pos_y: 10 });
    await req(app, bob, 'POST', '/api/apothecary/remedies', remedy('Troisième'));

    const { items } = await queue(app, mod);
    assert.equal(items.length, 4);
    assert.equal(items[0].type, 'star');
    assert.equal(items[0].status, 'flagged');
    const refs = Object.fromEntries(items.filter((i) => i.type === 'remedy').map((i) => [i.text.split(' — ')[0], i.author_ref]));
    assert.equal(refs.Premier, refs.Second);
    assert.notEqual(refs.Premier, refs['Troisième']);
    assert.equal(items[0].author_ref, refs['Troisième']);
    assert.doesNotMatch(JSON.stringify(items), /alice|bob|author_id|user_id|discord/);
  } finally { await close(); }
});

test('approuver un remède le met dans les flacons ; masquer le retire de la file', async () => {
  const { app, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const mod = await login(app, 'mona', 'moderator');
    await req(app, alice, 'POST', '/api/apothecary/remedies', remedy('Approuvé'));
    await req(app, alice, 'POST', '/api/apothecary/remedies', remedy('Masqué'));
    const { items } = await queue(app, mod);
    const byTitle = (t) => items.find((i) => i.text.startsWith(t));

    assert.equal((await req(app, mod, 'POST', `/api/mod/items/remedy/${byTitle('Approuvé').id}`, { decision: 'approve' })).statusCode, 200);
    assert.equal((await req(app, mod, 'POST', `/api/mod/items/remedy/${byTitle('Masqué').id}`, { decision: 'hide' })).statusCode, 200);
    assert.equal((await queue(app, mod)).items.length, 0);

    for (let i = 0; i < 5; i++) {
      assert.equal((await req(app, bob, 'GET', '/api/apothecary/draw?need=calme')).json().title, 'Approuvé');
    }
    assert.equal((await req(app, mod, 'POST', '/api/mod/items/remedy/00000000-0000-4000-8000-000000000000', { decision: 'approve' })).statusCode, 404);
    assert.equal((await req(app, mod, 'POST', `/api/mod/items/remedy/${byTitle('Masqué').id}`, { decision: 'delete' })).statusCode, 400);
  } finally { await close(); }
});

test('signalements : masquer traite tous les signalements du contenu ; classer sans suite le laisse visible', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const carol = await login(app, 'carol');
    const dan = await login(app, 'dan');
    const mod = await login(app, 'mona', 'moderator');
    await req(app, alice, 'POST', '/api/sky/star', { mood: 'vent', thought: 'Une pensée.', pos_x: 20, pos_y: 20 });
    const starId = (await db.query('SELECT id FROM sky_stars')).rows[0].id;
    for (const c of [bob, carol]) await req(app, c, 'POST', '/api/reports', { target_type: 'star', target_id: starId, reason: 'Propos blessants' });

    let { reports } = await queue(app, mod);
    assert.equal(reports.length, 2);
    assert.equal(reports[0].excerpt, 'Une pensée.');
    assert.match(reports[0].author_ref, /^[0-9a-f]{8}$/);

    // Classer sans suite : l'étoile reste visible pour les autres.
    assert.equal((await req(app, mod, 'POST', `/api/mod/reports/${reports[0].id}`, { hide: false })).statusCode, 200);
    assert.equal((await queue(app, mod)).reports.length, 0);
    assert.equal((await req(app, dan, 'GET', '/api/sky')).json().stars.length, 1);

    // Nouveau signalement, cette fois masqué : l'étoile disparaît pour tout le monde.
    await req(app, dan, 'POST', '/api/reports', { target_type: 'star', target_id: starId, reason: 'Propos blessants' });
    ({ reports } = await queue(app, mod));
    assert.equal((await req(app, mod, 'POST', `/api/mod/reports/${reports[0].id}`, { hide: true })).statusCode, 200);
    const { rows: [r] } = await db.query('SELECT resolved_by, resolved_at FROM reports WHERE id = $1', [reports[0].id]);
    assert.equal(r.resolved_by, await userId(db, 'mona'));
    assert.ok(r.resolved_at);
    assert.equal((await req(app, alice, 'GET', '/api/sky')).json().stars.length, 0);
  } finally { await close(); }
});

test('levée d\'anonymat : motif obligatoire, journalisée, fiche sans le texte des lettres, équipe prévenue', async () => {
  const { app, db, webhook, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const adm = await login(app, 'ada', 'admin');
    const mod = await login(app, 'mona', 'moderator');
    await req(app, alice, 'POST', '/api/sky/star', { mood: 'pluie', thought: "J'ai envie d'en finir.", pos_x: 10, pos_y: 10 });
    await req(app, alice, 'POST', '/api/apothecary/remedies', remedy());
    // Une lettre d'alice (le module de la Poste n'est pas encore écrit : insertion directe).
    const aliceId = await userId(db, 'alice');
    const { rows: [th] } = await db.query(
      `INSERT INTO letter_threads (theme, user_a_id, alias_a) VALUES ('nuit', $1, 'Plume de Lyra') RETURNING id`, [aliceId]);
    await db.query(`INSERT INTO letters (thread_id, sender_id, body, deliver_at) VALUES ($1, $2, 'Lettre très privée', now())`, [th.id, aliceId]);
    const remedyId = (await db.query('SELECT id FROM apothecary_remedies')).rows[0].id;
    await req(app, bob, 'POST', '/api/reports', { target_type: 'remedy', target_id: remedyId, reason: 'Hors sujet' });
    const starId = (await db.query('SELECT id FROM sky_stars')).rows[0].id;

    const short = await req(app, adm, 'POST', '/api/mod/reveal', { target_type: 'star', target_id: starId, reason: 'parce que' });
    assert.equal(short.statusCode, 400);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM audit_log')).rows[0].n, 0);

    const res = await req(app, adm, 'POST', '/api/mod/reveal', { target_type: 'star', target_id: starId, reason: REASON });
    assert.equal(res.statusCode, 200);
    const who = res.json();
    assert.equal(who.discord_username, 'alice');
    assert.equal(who.user_ref, aliceId);
    assert.deepEqual(who.stats, { contents: 3, flagged: 1, hidden: 0, reports_against: 1, previous_reveals: 0 });
    assert.equal(who.recent.length, 2);
    assert.doesNotMatch(JSON.stringify(who.recent), /Lettre très privée/);
    assert.equal(webhook.sent.at(-1).kind, 'reveal');
    assert.doesNotMatch(webhook.sent.at(-1).content, /alice/);

    const again = (await req(app, adm, 'POST', '/api/mod/reveal', { target_type: 'remedy', target_id: remedyId, reason: REASON })).json();
    assert.equal(again.stats.previous_reveals, 1);

    // Journal visible par la modération, du plus récent au plus ancien.
    const log = (await req(app, mod, 'GET', '/api/mod/audit')).json();
    assert.equal(log.length, 2);
    assert.deepEqual([log[0].action, log[0].actor, log[0].discord_username, log[0].target_label], ['reveal', 'ada', 'alice', 'un remède']);
    assert.equal(log[1].target_label, 'une étoile');
    assert.equal(log[1].reason, REASON);
  } finally { await close(); }
});

test('suspension : effet immédiat, journalisée, réversible ; impossible sur soi-même', async () => {
  const { app, db, webhook, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const adm = await login(app, 'ada', 'admin');
    const aliceId = await userId(db, 'alice');
    const ban = (payload, id = aliceId) => req(app, adm, 'POST', `/api/mod/users/${id}/ban`, payload);

    assert.equal((await ban({ banned: true })).statusCode, 400); // raison obligatoire
    assert.equal((await ban({ banned: true, reason: 'x' }, await userId(db, 'ada'))).statusCode, 400);
    assert.equal((await ban({ banned: true, reason: 'Propos haineux répétés' })).statusCode, 200);
    const blocked = await req(app, alice, 'GET', '/api/sky');
    assert.equal(blocked.statusCode, 403);
    assert.equal(blocked.json().error.code, 'banned');
    assert.equal(webhook.sent.at(-1).kind, 'ban');

    assert.equal((await ban({ banned: true, reason: 'Encore' })).statusCode, 200); // déjà suspendu : rien de plus au journal
    assert.equal((await ban({ banned: false })).statusCode, 200);
    assert.equal((await req(app, alice, 'GET', '/api/sky')).statusCode, 200);
    const { rows } = await db.query('SELECT action, reason FROM audit_log ORDER BY created_at');
    assert.deepEqual(rows.map((r) => r.action), ['ban', 'unban']);
    assert.equal((await db.query('SELECT ban_reason FROM users WHERE id = $1', [aliceId])).rows[0].ban_reason, null);
  } finally { await close(); }
});

test('limites par route : la limite d\'une route ne déborde pas sur les routes déclarées après elle', async () => {
  const { app, close } = await setup();
  try {
    const adm = await login(app, 'ada', 'admin');
    const alice = await login(app, 'alice');
    // La levée d'anonymat est limitée à 10 par heure ; la liste des effacements, déclarée après, ne doit pas l'être.
    for (let i = 0; i < 15; i++) assert.equal((await req(app, adm, 'GET', '/api/admin/erasures')).statusCode, 200);
    // Idem pour le Carnet : les récaps sont déclarés après une route limitée à 20 par minute.
    for (let i = 0; i < 25; i++) assert.equal((await req(app, alice, 'GET', '/api/journal/recaps')).statusCode, 200);
  } finally { await close(); }
});
