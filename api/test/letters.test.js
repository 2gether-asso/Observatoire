import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, login } from './helpers.js';
import { createJobs } from '../src/jobs.js';

const req = (app, cookie, method, url, payload) => app.inject({ method, url, headers: { cookie }, payload });
const get = async (app, cookie, url) => (await req(app, cookie, 'GET', url)).json();
const match = (app, cookie, theme = 'pluie') => req(app, cookie, 'POST', '/api/letters/match', { theme });
const send = (app, cookie, id, body) => req(app, cookie, 'POST', `/api/letters/threads/${id}/letters`, { body });
const arrive = (db) => db.query(`UPDATE letters SET deliver_at = now() - interval '1 minute'`);
const userId = async (db, name) => (await db.query('SELECT id FROM users WHERE discord_username = $1', [name])).rows[0].id;

async function pair(app, theme = 'pluie') {
  const alice = await login(app, 'alice');
  const bob = await login(app, 'bob');
  const a = (await match(app, alice, theme)).json();
  const b = (await match(app, bob, theme)).json();
  return { alice, bob, a, b, id: a.thread.id };
}

test('appariement : file d\'attente, puis correspondance ; un seul fil par thème', async () => {
  const { app, close } = await setup();
  try {
    const { alice, bob, a, b, id } = await pair(app);
    assert.equal(a.matched, false);
    assert.equal(b.matched, true);
    assert.equal(b.thread.id, id);
    assert.notEqual(a.thread.my_alias, b.thread.my_alias);

    const again = await match(app, alice);
    assert.equal(again.statusCode, 409);
    const themes = await get(app, bob, '/api/letters/themes');
    assert.equal(themes.find((t) => t.id === 'pluie').mine_active, true);
    assert.equal(themes.find((t) => t.id === 'rien').mine_active, false);

    const [t] = await get(app, alice, '/api/letters/threads');
    assert.equal(t.status, 'active');
    assert.equal(t.their_alias, b.thread.my_alias);
    assert.equal(t.theme, "Ce qui m'apaise quand il pleut");
    assert.doesNotMatch(JSON.stringify(t), /alice|bob|user_|other_id/);
  } finally { await close(); }
});

test('appariement : jamais entre deux personnes qui se sont bloquées', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const carol = await login(app, 'carol');
    await db.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)', [await userId(db, 'bob'), await userId(db, 'alice')]);
    await match(app, alice);
    assert.equal((await match(app, bob)).json().matched, false); // bob a bloqué alice : il entre dans la file
    assert.equal((await match(app, carol)).json().matched, true); // carol rejoint la plus ancienne attente compatible (alice)
    const [t] = await get(app, alice, '/api/letters/threads');
    assert.equal(t.status, 'active');
  } finally { await close(); }
});

test('quitter la file d\'attente', async () => {
  const { app, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const { thread } = (await match(app, alice)).json();
    assert.equal((await req(app, alice, 'POST', `/api/letters/threads/${thread.id}/leave`)).statusCode, 200);
    assert.equal((await get(app, alice, '/api/letters/threads')).length, 0);
  } finally { await close(); }
});

test('une lettre voyage : scellée pendant le transit, lisible seulement une fois arrivée et ouverte', async () => {
  const { app, db, close } = await setup();
  try {
    const { alice, bob, id } = await pair(app);
    const sent = await send(app, alice, id, '  Bonjour, il pleut ici aussi.  ');
    assert.equal(sent.statusCode, 200);
    assert.ok(sent.json().deliver_at > Date.now() + 60 * 60e3); // ≈ 2 h de transit par défaut

    let t = await get(app, bob, `/api/letters/threads/${id}`);
    assert.equal(t.letters[0].delivered, false);
    assert.equal(t.letters[0].body, null);
    assert.ok((await get(app, bob, '/api/letters/threads'))[0].incoming_eta);
    assert.ok((await get(app, alice, '/api/letters/threads'))[0].outgoing_eta);
    assert.equal((await req(app, bob, 'POST', `/api/letters/threads/${id}/letters/${t.letters[0].id}/open`)).statusCode, 404);

    await arrive(db);
    assert.equal((await get(app, bob, '/api/letters/unread')).awaiting, 1);
    t = await get(app, bob, `/api/letters/threads/${id}`);
    assert.equal(t.letters[0].delivered, true);
    assert.equal(t.letters[0].read, false);
    assert.equal(t.letters[0].body, null);
    assert.equal((await get(app, bob, '/api/letters/threads'))[0].awaiting, true);

    const opened = await req(app, bob, 'POST', `/api/letters/threads/${id}/letters/${t.letters[0].id}/open`);
    assert.equal(opened.json().body, 'Bonjour, il pleut ici aussi.');
    assert.equal((await get(app, bob, `/api/letters/threads/${id}`)).letters[0].body, 'Bonjour, il pleut ici aussi.');
    assert.equal((await get(app, bob, '/api/letters/unread')).awaiting, 0);

    // Un tiers ne voit rien de ce fil.
    const carol = await login(app, 'carol');
    assert.equal((await req(app, carol, 'GET', `/api/letters/threads/${id}`)).statusCode, 404);
    assert.equal((await send(app, carol, id, 'Intrusion')).statusCode, 404);
  } finally { await close(); }
});

test('filtre de détresse : la lettre n\'est pas livrée, ressources d\'aide proposées', async () => {
  const { app, db, close } = await setup();
  try {
    const { alice, bob, id } = await pair(app);
    const res = await send(app, alice, id, "Parfois j'ai envie de mourir.");
    assert.equal(res.json().flagged, true);
    await arrive(db);
    assert.equal((await get(app, bob, `/api/letters/threads/${id}`)).letters.length, 0);
    const mine = (await get(app, alice, `/api/letters/threads/${id}`)).letters[0];
    assert.equal(mine.flagged, true);
  } finally { await close(); }
});

test('clore doucement : dernier mot livré, fil refermé avec sa date, plus d\'écriture possible', async () => {
  const { app, db, close } = await setup();
  try {
    const { alice, bob, id } = await pair(app);
    const res = await req(app, alice, 'POST', `/api/letters/threads/${id}/close`, { body: 'Merci pour ces mots partagés.' });
    assert.equal(res.statusCode, 200);
    const { rows: [th] } = await db.query('SELECT status, closed_at, closed_by FROM letter_threads');
    assert.equal(th.status, 'closed');
    assert.ok(th.closed_at);
    assert.equal(th.closed_by, await userId(db, 'alice'));

    assert.equal((await send(app, bob, id, 'Encore un mot')).statusCode, 409);
    await arrive(db);
    const t = await get(app, bob, `/api/letters/threads/${id}`);
    assert.equal(t.status, 'closed');
    assert.equal(t.closed_by_me, false);
    assert.equal(t.letters[0].is_closing, true);
    assert.equal((await get(app, alice, `/api/letters/threads/${id}`)).closed_by_me, true);

    // Un nouveau fil sur le même thème est de nouveau possible.
    assert.equal((await match(app, alice)).statusCode, 200);
  } finally { await close(); }
});

test('« ne plus être mis·e en relation » : blocage visible dans le profil, fil refermé, plus d\'appariement', async () => {
  const { app, db, close } = await setup();
  try {
    const { alice, bob, id } = await pair(app);
    assert.equal((await req(app, bob, 'POST', `/api/letters/threads/${id}/block`)).statusCode, 200);
    const me = await get(app, bob, '/api/me');
    assert.equal(me.blocks.length, 1);
    assert.equal(me.blocks[0].context, "Ce qui m'apaise quand il pleut");
    assert.equal((await get(app, alice, `/api/letters/threads/${id}`)).status, 'closed');

    await match(app, alice, 'rien');
    assert.equal((await match(app, bob, 'rien')).json().matched, false);
  } finally { await close(); }
});

test('purge : les fils clos depuis plus de 6 mois disparaissent avec leurs lettres', async () => {
  const { app, db, close } = await setup();
  try {
    const { alice, id } = await pair(app);
    await send(app, alice, id, 'Un souvenir.');
    await req(app, alice, 'POST', `/api/letters/threads/${id}/close`, { body: 'Au revoir.' });
    await db.query(`UPDATE letter_threads SET closed_at = now() - interval '7 months'`);
    await createJobs({ db, log: {} }).purge();
    assert.equal((await db.query('SELECT count(*)::int AS n FROM letters')).rows[0].n, 0);
  } finally { await close(); }
});
