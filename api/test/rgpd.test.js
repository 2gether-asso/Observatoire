import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, login } from './helpers.js';

const req = (app, cookie, method, url, payload) => app.inject({ method, url, headers: { cookie }, payload });
const userId = async (db, name) => (await db.query('SELECT id FROM users WHERE discord_username = $1', [name])).rows[0].id;

test('export : toutes mes données en JSON, et seulement les miennes', async () => {
  const { app, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    await req(app, alice, 'POST', '/api/sky/star', { mood: 'nuit', thought: 'Ma pensée.', pos_x: 5, pos_y: 5, keep: true });
    await req(app, alice, 'POST', '/api/apothecary/remedies', { need_tag: 'calme', category: 'pensee', title: 'Respirer', body: 'Respirer lentement, dix fois.' });
    await req(app, bob, 'POST', '/api/sky/star', { mood: 'soleil', thought: 'Pensée de bob.', pos_x: 9, pos_y: 9 });

    const res = await req(app, alice, 'GET', '/api/me/export');
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['content-disposition'], /attachment/);
    const data = res.json();
    assert.equal(data.account.discord_username, 'alice');
    assert.equal(data.stars.length, 1);
    assert.equal(data.journal[0].thought, 'Ma pensée.');
    assert.equal(data.remedies[0].title, 'Respirer');
    assert.doesNotMatch(res.body, /Pensée de bob|"user_id"|"id"/);
  } finally { await close(); }
});

test('effacement : demande listée pour les admins, effacement en cascade, inscrit au journal', async () => {
  const { app, db, webhook, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const adm = await login(app, 'ada', 'admin');
    const mod = await login(app, 'mona', 'moderator');
    await req(app, alice, 'POST', '/api/sky/star', { mood: 'nuit', thought: 'Bientôt effacée.', pos_x: 5, pos_y: 5, keep: true });
    const aliceId = await userId(db, 'alice');

    assert.equal((await req(app, adm, 'DELETE', `/api/admin/users/${aliceId}`)).statusCode, 409); // pas de demande
    await req(app, alice, 'POST', '/api/me/erasure');
    assert.equal((await req(app, mod, 'GET', '/api/admin/erasures')).statusCode, 403);
    const list = (await req(app, adm, 'GET', '/api/admin/erasures')).json();
    assert.equal(list.length, 1);
    assert.equal(list[0].discord_username, 'alice');
    assert.equal(new Date(list[0].deadline_at) - new Date(list[0].erasure_requested_at), 30 * 86400e3);

    assert.equal((await req(app, adm, 'DELETE', `/api/admin/users/${aliceId}`)).statusCode, 200);
    for (const table of ['users WHERE discord_username = \'alice\'', 'sky_stars', 'mood_entries']) {
      assert.equal((await db.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n, 0, table);
    }
    const { rows: [log] } = await db.query('SELECT action, actor_username, subject_username, subject_user_id FROM audit_log');
    assert.deepEqual(log, { action: 'erase', actor_username: 'ada', subject_username: 'alice', subject_user_id: null });
    assert.equal(webhook.sent.at(-1).kind, 'erased');
    assert.equal((await req(app, alice, 'GET', '/api/me')).statusCode, 401);
    assert.equal((await req(app, adm, 'GET', '/api/admin/erasures')).json().length, 0);
  } finally { await close(); }
});

test('effacement : annulation à la demande de la personne ; impossible de s\'effacer soi-même', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const adm = await login(app, 'ada', 'admin');
    await req(app, alice, 'POST', '/api/me/erasure');
    await req(app, adm, 'POST', '/api/me/erasure');
    const aliceId = await userId(db, 'alice');
    assert.equal((await req(app, adm, 'POST', `/api/admin/erasures/${aliceId}/cancel`)).statusCode, 200);
    assert.equal((await req(app, alice, 'GET', '/api/me')).json().erasure_requested_at, null);
    assert.equal((await req(app, adm, 'DELETE', `/api/admin/users/${await userId(db, 'ada')}`)).statusCode, 400);
  } finally { await close(); }
});
