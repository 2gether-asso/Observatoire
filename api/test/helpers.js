// Outils de test : un vrai PostgreSQL en mémoire (PGlite), un faux Discord, une app prête à l'emploi.
import { PGlite } from '@electric-sql/pglite';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { migrate } from '../src/migrate.js';
import { createDiscord } from '../src/lib/discord.js';
import { createWebhook } from '../src/lib/webhook.js';

export async function createTestDb({ seed = false } = {}) {
  const pg = new PGlite();
  const wrap = (c) => ({ query: (t, p) => c.query(t, p), exec: (t) => c.exec(t) });
  const db = { ...wrap(pg), tx: (fn) => pg.transaction((t) => fn(wrap(t))), close: () => pg.close() };
  await migrate(db, { info() {} });
  // Le contenu de départ (migration 007) est retiré pour que chaque test parte d'une base vide ;
  // seed: true le garde (test du contenu de départ).
  if (!seed) await db.query(`DELETE FROM users WHERE discord_id = 'system:equipe'`);
  return db;
}

export const ROLES = { member: 'role-member', moderator: 'role-mod', admin: 'role-admin' };

export function testConfig(overrides = {}) {
  return loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'pglite://memory',
    JWT_SECRET: 'x'.repeat(40),
    CORS_ORIGINS: 'http://localhost:8080',
    DEV_LOGIN: 'true',
    DISCORD_CLIENT_ID: 'cid', DISCORD_CLIENT_SECRET: 'secret', DISCORD_REDIRECT_URI: 'http://localhost:8080/',
    DISCORD_GUILD_ID: 'guild',
    DISCORD_ROLE_MEMBER: ROLES.member, DISCORD_ROLE_MODERATOR: ROLES.moderator, DISCORD_ROLE_ADMIN: ROLES.admin,
    ...overrides,
  });
}

// Faux Discord : chaque `code` OAuth correspond à un membre fictif déclaré dans `members`
// (null = pas sur le serveur). Il passe par le vrai client src/lib/discord.js.
export function fakeDiscord(config, members = {}) {
  const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const fetchImpl = async (url, init = {}) => {
    if (url.endsWith('/oauth2/token')) {
      const code = new URLSearchParams(init.body).get('code');
      return code in members ? json(200, { access_token: `tok-${code}` }) : json(400, { error: 'invalid_grant' });
    }
    const auth = init.headers?.Authorization || '';
    if (auth.startsWith('Bearer tok-')) {
      const m = members[auth.slice('Bearer tok-'.length)];
      return m ? json(200, m) : json(404, {});
    }
    return json(500, {});
  };
  return createDiscord(config.discord, fetchImpl);
}

export const member = (id, username, roles) => ({ user: { id, username }, roles });

export async function setup({ members = {}, config: cfg = {}, seed = false } = {}) {
  const config = testConfig(cfg);
  const db = await createTestDb({ seed });
  const discord = fakeDiscord(config, members);
  const webhook = createWebhook('', undefined, { warn() {} });
  const app = await buildApp({ config, db, discord, webhook, logger: false });
  return { app, db, config, webhook, discord, close: async () => { await app.close(); await db.close(); } };
}

export const cookieOf = (res) => {
  const c = res.cookies.find((x) => x.name === 'obs_session');
  return c ? `obs_session=${c.value}` : null;
};

// Connexion de développement + acceptation de la charte : renvoie l'en-tête Cookie.
export async function login(app, username = 'alice', role = 'member', { charter = true } = {}) {
  const res = await app.inject({ method: 'POST', url: '/api/auth/dev', payload: { username, role } });
  if (res.statusCode !== 200) throw new Error(`login ${res.statusCode} ${res.body}`);
  const cookie = cookieOf(res);
  if (charter) {
    const r = await app.inject({ method: 'POST', url: '/api/me/charter', headers: { cookie }, payload: { version: '1.0' } });
    if (r.statusCode !== 200) throw new Error(`charter ${r.statusCode} ${r.body}`);
  }
  return cookie;
}
