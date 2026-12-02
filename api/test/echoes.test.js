import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, login } from './helpers.js';

const req = (app, cookie, method, url, payload) => app.inject({ method, url, headers: { cookie }, payload });
const get = async (app, cookie, url) => (await req(app, cookie, 'GET', url)).json();
const ask = (app, cookie, question) => req(app, cookie, 'POST', '/api/echoes/questions', { question });
const answer = (app, cookie, id, text) => req(app, cookie, 'POST', `/api/echoes/questions/${id}/answers`, { answer: text });
const approveQuestions = (db) => db.query(`UPDATE echo_questions SET status = 'approved' WHERE status = 'pending'`);
const userId = async (db, name) => (await db.query('SELECT id FROM users WHERE discord_username = $1', [name])).rows[0].id;

test('question : relue avant publication, visible en attente seulement par son autrice', async () => {
  const { app, db, webhook, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    assert.equal((await ask(app, alice, 'Court')).statusCode, 400);
    assert.deepEqual((await ask(app, alice, 'Qu\'est-ce qui t\'apaise ?')).json(), { ok: true, status: 'pending' });
    assert.equal(webhook.sent.at(-1).kind, 'review');

    assert.equal((await get(app, alice, '/api/echoes/questions'))[0].status, 'pending');
    assert.equal((await get(app, bob, '/api/echoes/questions')).length, 0);
    const qid = (await db.query('SELECT id FROM echo_questions')).rows[0].id;
    assert.equal((await answer(app, bob, qid, 'Trop tôt')).statusCode, 404);

    await approveQuestions(db);
    const [q] = await get(app, bob, '/api/echoes/questions');
    assert.equal(q.status, 'approved');
    assert.equal(q.answers_count, 0);
    assert.doesNotMatch(JSON.stringify(q), /alice|user_id/);
  } finally { await close(); }
});

test('réponses : même nom d\'astre sous une question, compteur de réconfort visible seulement par l\'auteur·rice', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const carol = await login(app, 'carol');
    await ask(app, alice, 'Quelle odeur te fait du bien ?');
    await approveQuestions(db);
    const qid = (await db.query('SELECT id FROM echo_questions')).rows[0].id;

    const first = (await answer(app, bob, qid, 'Le pain chaud.')).json().answer;
    const second = (await answer(app, bob, qid, 'Et la pluie sur le bitume.')).json().answer;
    assert.equal(first.alias, second.alias);
    assert.equal((await answer(app, bob, qid, '   ')).statusCode, 400);

    // Réconfort : une fois par personne, jamais sur sa propre carte.
    assert.equal((await req(app, carol, 'POST', `/api/echoes/answers/${first.id}/comfort`)).statusCode, 200);
    assert.equal((await req(app, carol, 'POST', `/api/echoes/answers/${first.id}/comfort`)).statusCode, 200);
    assert.equal((await req(app, alice, 'POST', `/api/echoes/answers/${first.id}/comfort`)).statusCode, 200);
    assert.equal((await req(app, bob, 'POST', `/api/echoes/answers/${first.id}/comfort`)).statusCode, 400);

    const forBob = (await get(app, bob, `/api/echoes/questions/${qid}`)).answers.find((a) => a.id === first.id);
    assert.equal(forBob.is_mine, true);
    assert.equal(forBob.comfort_count, 2);
    const forCarol = (await get(app, carol, `/api/echoes/questions/${qid}`)).answers.find((a) => a.id === first.id);
    assert.equal(forCarol.comfort_count, null);
    assert.equal(forCarol.comforted_by_me, true);
    assert.equal((await get(app, carol, '/api/echoes/questions'))[0].answers_count, 2);
  } finally { await close(); }
});

test('réponse sensible : mise de côté, visible seulement par son auteur·rice', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    await ask(app, alice, 'Comment vas-tu vraiment ?');
    await approveQuestions(db);
    const qid = (await db.query('SELECT id FROM echo_questions')).rows[0].id;
    const res = await answer(app, bob, qid, 'Je pense à me faire du mal.');
    assert.equal(res.json().flagged, true);
    assert.equal((await get(app, bob, `/api/echoes/questions/${qid}`)).answers[0].status, 'flagged');
    assert.equal((await get(app, alice, `/api/echoes/questions/${qid}`)).answers.length, 0);
  } finally { await close(); }
});

test('masquages et blocages : réponses signalées ou de personnes bloquées invisibles', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const carol = await login(app, 'carol');
    await ask(app, alice, 'Quel endroit te met à l\'abri ?');
    await approveQuestions(db);
    const qid = (await db.query('SELECT id FROM echo_questions')).rows[0].id;
    const a = (await answer(app, bob, qid, 'Ma chambre, la nuit.')).json().answer;

    await req(app, carol, 'POST', '/api/reports', { target_type: 'answer', target_id: a.id, reason: 'Hors sujet' });
    assert.equal((await get(app, carol, `/api/echoes/questions/${qid}`)).answers.length, 0);
    assert.equal((await get(app, alice, `/api/echoes/questions/${qid}`)).answers.length, 1);

    await db.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)', [await userId(db, 'bob'), await userId(db, 'alice')]);
    assert.equal((await get(app, alice, `/api/echoes/questions/${qid}`)).answers.length, 0);
    assert.equal((await get(app, bob, '/api/echoes/questions')).length, 0); // la question d'alice disparaît pour bob
  } finally { await close(); }
});

test('contenu de départ : remèdes et questions signés de l\'équipe, compte système sans accès', async () => {
  const { app, db, close } = await setup({ seed: true });
  try {
    const alice = await login(app, 'alice');
    assert.equal((await get(app, alice, '/api/echoes/questions')).length, 10);
    for (const need of ['calme', 'energie', 'tete', 'evasion']) {
      const r = await get(app, alice, `/api/apothecary/draw?need=${need}`);
      assert.equal(r.alias, 'L\'équipe');
      assert.equal(r.need_tag, need);
    }
    assert.equal((await get(app, alice, '/api/sky')).members_total, 1); // le compte système n'est pas un membre
    const { rows: [n] } = await db.query(`SELECT count(*)::int AS n FROM apothecary_remedies WHERE status = 'approved'`);
    assert.equal(n.n, 24);
  } finally { await close(); }
});
