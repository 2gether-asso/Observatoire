import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, login } from './helpers.js';

const remedy = (over = {}) => ({
  need_tag: 'calme', category: 'musique', title: 'Gymnopédie n°1 — Erik Satie',
  body: 'À écouter allongé·e, les yeux fermés, en respirant lentement.', link: '', ...over,
});
const postRemedy = (app, cookie, payload) => app.inject({ method: 'POST', url: '/api/apothecary/remedies', headers: { cookie }, payload });
const draw = (app, cookie, need = 'calme', exclude) =>
  app.inject({ url: `/api/apothecary/draw?need=${need}${exclude ? `&exclude=${exclude}` : ''}`, headers: { cookie } });
// La relecture (module de modération) n'est pas encore écrite : on approuve directement en base.
const approveAll = (db) => db.query(`UPDATE apothecary_remedies SET status = 'approved' WHERE status = 'pending'`);
const userId = async (db, name) => (await db.query('SELECT id FROM users WHERE discord_username = $1', [name])).rows[0].id;

test('déposer un remède : « à relire », nom d\'herboriste, équipe prévenue sans identité', async () => {
  const { app, db, webhook, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const res = await postRemedy(app, alice, remedy({ title: '  Gymnopédie  ', link: ' https://example.org/satie ' }));
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.json(), { ok: true, status: 'pending' });

    const { rows: [r] } = await db.query('SELECT * FROM apothecary_remedies');
    assert.equal(r.status, 'pending');
    assert.equal(r.title, 'Gymnopédie');
    assert.equal(r.link, 'https://example.org/satie');
    assert.match(r.alias, /^Herboriste #\d+$/);

    const sent = webhook.sent.at(-1);
    assert.equal(sent.kind, 'review');
    assert.doesNotMatch(sent.content, /alice/);
  } finally { await close(); }
});

test('un remède à relire n\'est jamais tiré', async () => {
  const { app, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    await postRemedy(app, alice, remedy());
    const res = await draw(app, bob);
    assert.equal(res.statusCode, 404);
    assert.equal(res.json().error.code, 'empty');
  } finally { await close(); }
});

test('validation : longueurs, besoin, catégorie, lien non web → 400', async () => {
  const { app, db, close } = await setup();
  try {
    // Un compte par essai : le dépôt est limité à 5 requêtes par 10 minutes, même invalides.
    const bad = [
      remedy({ title: ' a ' }),
      remedy({ title: 'x'.repeat(81) }),
      remedy({ body: 'trop peu' }),
      remedy({ body: 'x'.repeat(601) }),
      remedy({ need_tag: 'colere' }),
      remedy({ category: 'livre' }),
      remedy({ link: 'javascript:alert(1)' }),
      remedy({ link: 'data:text/html,<b>x</b>' }),
      remedy({ link: 'pas un lien' }),
    ];
    for (const [i, p] of bad.entries()) assert.equal((await postRemedy(app, await login(app, `v${i}`), p)).statusCode, 400, JSON.stringify(p));
    assert.equal((await db.query('SELECT count(*)::int AS n FROM apothecary_remedies')).rows[0].n, 0);
  } finally { await close(); }
});

test('filtre de détresse : remède mis de côté, ressources d\'aide', async () => {
  const { app, db, webhook, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const res = await postRemedy(app, alice, remedy({ body: "Rien ne m'aide, j'ai envie de mourir." }));
    assert.equal(res.json().flagged, true);
    assert.ok(res.json().help.some((h) => h.tel === '3114'));
    assert.equal((await db.query('SELECT status FROM apothecary_remedies')).rows[0].status, 'flagged');
    assert.equal(webhook.sent.at(-1).kind, 'flagged');
  } finally { await close(); }
});

test('tirage : remède approuvé du bon flacon, jamais le sien, sans identité', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    await postRemedy(app, alice, remedy());
    await postRemedy(app, alice, remedy({ need_tag: 'evasion', title: 'Le Voyage de Chihiro' }));
    await approveAll(db);

    const res = await draw(app, bob);
    assert.equal(res.statusCode, 200);
    const r = res.json();
    assert.equal(r.need_tag, 'calme');
    assert.equal(r.title, 'Gymnopédie n°1 — Erik Satie');
    assert.equal(r.link, null);
    assert.doesNotMatch(JSON.stringify(r), /user_id|alice|discord/);

    assert.equal((await draw(app, alice)).statusCode, 404); // son propre remède
    assert.equal((await draw(app, bob, 'energie')).statusCode, 404);
    assert.equal((await draw(app, bob, 'orage')).statusCode, 400);
  } finally { await close(); }
});

test('« tirer une autre carte » : évite la carte affichée, sauf si c\'est la seule', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    await postRemedy(app, alice, remedy({ title: 'Premier remède' }));
    await approveAll(db);
    const only = (await draw(app, bob)).json();
    assert.equal((await draw(app, bob, 'calme', only.id)).json().id, only.id);

    await postRemedy(app, alice, remedy({ title: 'Second remède' }));
    await approveAll(db);
    for (let i = 0; i < 8; i++) {
      const next = (await draw(app, bob, 'calme', only.id)).json();
      assert.notEqual(next.id, only.id);
    }
  } finally { await close(); }
});

test('tirage : exclut les remèdes signalés et les personnes bloquées, dans les deux sens', async () => {
  const { app, db, close } = await setup();
  try {
    const alice = await login(app, 'alice');
    const bob = await login(app, 'bob');
    const carol = await login(app, 'carol');
    await postRemedy(app, alice, remedy());
    await approveAll(db);

    // Signalement : masqué pour bob seulement.
    const r = (await draw(app, bob)).json();
    const rep = await app.inject({ method: 'POST', url: '/api/reports', headers: { cookie: bob }, payload: { target_type: 'remedy', target_id: r.id, reason: 'Hors sujet' } });
    assert.equal(rep.statusCode, 200);
    assert.equal((await draw(app, bob)).statusCode, 404);
    assert.equal((await draw(app, carol)).statusCode, 200);

    // Blocage : alice a bloqué carol → carol ne tire plus les remèdes d'alice.
    await db.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)', [await userId(db, 'alice'), await userId(db, 'carol')]);
    assert.equal((await draw(app, carol)).statusCode, 404);
  } finally { await close(); }
});

test('authentification et charte exigées', async () => {
  const { app, close } = await setup();
  try {
    assert.equal((await app.inject({ url: '/api/apothecary/draw?need=calme' })).statusCode, 401);
    const c = await login(app, 'dora', 'member', { charter: false });
    assert.equal((await postRemedy(app, c, remedy())).statusCode, 428);
  } finally { await close(); }
});
