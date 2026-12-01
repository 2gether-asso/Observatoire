import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, member, cookieOf, login, ROLES, testConfig } from './helpers.js';

const MEMBERS = {
  'code-alice': member('111', 'alice', [ROLES.member]),
  'code-admin': member('222', 'chef', [ROLES.member, ROLES.admin]),
  'code-norole': member('333', 'visiteur', ['autre-role']),
  'code-stranger': null,
};

test('connexion Discord : membre vérifié → session HttpOnly, aucune identité Discord renvoyée', async () => {
  const { app, db, close } = await setup({ members: MEMBERS });
  try {
    const res = await app.inject({ method: 'POST', url: '/api/auth/discord', payload: { code: 'code-alice' } });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().user.role_tier, 'member');
    assert.doesNotMatch(res.body, /discord|111|alice/i, 'la réponse ne doit contenir ni pseudo ni identifiant Discord');
    const c = res.cookies.find((x) => x.name === 'obs_session');
    assert.ok(c.httpOnly);
    assert.equal(c.sameSite, 'Lax');
    const { rows } = await db.query('SELECT discord_id, discord_username FROM users');
    assert.deepEqual(rows, [{ discord_id: '111', discord_username: 'alice' }]);
  } finally { await close(); }
});

test('connexion Discord : rôle admin reconnu', async () => {
  const { app, close } = await setup({ members: MEMBERS });
  try {
    const res = await app.inject({ method: 'POST', url: '/api/auth/discord', payload: { code: 'code-admin' } });
    assert.equal(res.json().user.role_tier, 'admin');
  } finally { await close(); }
});

test('connexion Discord : refus sans rôle (aucun compte créé) et hors serveur', async () => {
  const { app, db, close } = await setup({ members: MEMBERS });
  try {
    let res = await app.inject({ method: 'POST', url: '/api/auth/discord', payload: { code: 'code-norole' } });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().error.code, 'missing_role');
    res = await app.inject({ method: 'POST', url: '/api/auth/discord', payload: { code: 'code-stranger' } });
    assert.equal(res.json().error.code, 'not_member');
    res = await app.inject({ method: 'POST', url: '/api/auth/discord', payload: { code: 'inconnu' } });
    assert.equal(res.json().error.code, 'invalid_code');
    const { rows } = await db.query('SELECT count(*)::int AS n FROM users');
    assert.equal(rows[0].n, 0);
  } finally { await close(); }
});

test('session : sans cookie → 401 ; rôle retiré ou bannissement → effet immédiat', async () => {
  const { app, db, close } = await setup();
  try {
    assert.equal((await app.inject({ url: '/api/me' })).statusCode, 401);
    const cookie = await login(app, 'bob');
    assert.equal((await app.inject({ url: '/api/me', headers: { cookie } })).statusCode, 200);
    await db.query(`UPDATE users SET role_tier = 'guest' WHERE discord_username = 'bob'`);
    let res = await app.inject({ url: '/api/me', headers: { cookie } });
    assert.equal(res.json().error.code, 'missing_role');
    await db.query(`UPDATE users SET role_tier = 'member', is_banned = true WHERE discord_username = 'bob'`);
    res = await app.inject({ url: '/api/me', headers: { cookie } });
    assert.equal(res.json().error.code, 'banned');
  } finally { await close(); }
});

test('rafraîchissement périodique des rôles via le bot', async () => {
  const members = { 'code-alice': member('111', 'alice', [ROLES.member]) };
  const { app, db, config, discord, close } = await setup({ members });
  try {
    await app.inject({ method: 'POST', url: '/api/auth/discord', payload: { code: 'code-alice' } });
    members['code-alice'].roles = []; // rôle retiré sur Discord
    await db.query(`UPDATE users SET roles_checked_at = now() - interval '1 day'`);
    const { createJobs } = await import('../src/jobs.js');
    const n = await createJobs({ db, discord, config, log: {} }).refreshRoles();
    assert.equal(n, 1);
    const { rows } = await db.query('SELECT role_tier FROM users');
    assert.equal(rows[0].role_tier, 'guest');
  } finally { await close(); }
});

test('charte : contenus bloqués (428) tant que la version courante n\'est pas acceptée', async () => {
  const { app, close } = await setup();
  try {
    const cookie = await login(app, 'carla', 'member', { charter: false });
    let res = await app.inject({ url: '/api/sky', headers: { cookie } });
    assert.equal(res.statusCode, 428);
    assert.equal(res.json().error.charter_version, '1.0');
    res = await app.inject({ method: 'POST', url: '/api/me/charter', headers: { cookie }, payload: { version: '0.9' } });
    assert.equal(res.statusCode, 409);
    await app.inject({ method: 'POST', url: '/api/me/charter', headers: { cookie }, payload: { version: '1.0' } });
    assert.equal((await app.inject({ url: '/api/sky', headers: { cookie } })).statusCode, 200);
  } finally { await close(); }
});

test('CSRF : une écriture depuis une origine inconnue est refusée', async () => {
  const { app, close } = await setup();
  try {
    const cookie = await login(app);
    const res = await app.inject({ method: 'POST', url: '/api/sky/star', headers: { cookie, origin: 'https://evil.example' }, payload: { mood: 'nuit', pos_x: 10, pos_y: 10 } });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().error.code, 'bad_origin');
  } finally { await close(); }
});

test('configuration : DEV_LOGIN interdit en production, secret trop court refusé', () => {
  assert.throws(() => testConfig({ NODE_ENV: 'production' }), /DEV_LOGIN/);
  assert.throws(() => testConfig({ JWT_SECRET: 'court' }), /JWT_SECRET/);
  assert.throws(() => testConfig({ DEV_LOGIN: 'false', DISCORD_CLIENT_SECRET: '' }), /DISCORD_CLIENT_SECRET/);
});

test('route de connexion de développement absente quand DEV_LOGIN est désactivé', async () => {
  const { app, close } = await setup({ config: { DEV_LOGIN: 'false' } });
  try {
    const res = await app.inject({ method: 'POST', url: '/api/auth/dev', payload: {} });
    assert.equal(res.statusCode, 404);
    assert.equal(cookieOf(res), null);
  } finally { await close(); }
});
