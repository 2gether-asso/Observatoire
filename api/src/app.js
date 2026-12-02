// Construction de l'application Fastify (sans démarrer le serveur : utilisée telle quelle par les tests).
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import { ApiError } from './lib/domain.js';
import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import skyRoutes from './routes/sky.js';
import reportRoutes from './routes/reports.js';
import journalRoutes from './routes/journal.js';
import apothecaryRoutes from './routes/apothecary.js';
import moderationRoutes from './routes/moderation.js';
import letterRoutes from './routes/letters.js';
import echoRoutes from './routes/echoes.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export async function buildApp({ config, db, discord, webhook, logger = true }) {
  const app = Fastify({ logger, trustProxy: true, bodyLimit: 64 * 1024 });

  await app.register(helmet, { global: true });
  await app.register(cors, { origin: config.corsOrigins, credentials: true, methods: ['GET', 'POST', 'DELETE'] });
  await app.register(cookie);
  await app.register(jwt, { secret: config.jwtSecret, cookie: { cookieName: config.cookieName, signed: false } });
  // Limite comptée par compte quand la session est valide (plusieurs membres peuvent partager une même IP :
  // wifi d'un local, d'un établissement…), sinon par adresse IP.
  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
    keyGenerator: (req) => {
      const token = req.cookies?.[config.cookieName];
      if (token) {
        try { return `u:${app.jwt.verify(token).sub}`; } catch { /* jeton invalide : limite par IP */ }
      }
      return req.ip;
    },
  });

  // Protection CSRF : une requête qui modifie des données doit venir du front autorisé.
  // (Le cookie est SameSite=Lax ; cette vérification couvre aussi les autres sous-domaines du même site.)
  app.addHook('onRequest', async (req) => {
    if (SAFE_METHODS.has(req.method)) return;
    const origin = req.headers.origin;
    if (origin && !config.corsOrigins.includes(origin)) throw new ApiError(403, 'bad_origin', 'Origine non autorisée.');
  });

  // ——— Session ———
  app.decorate('issueSession', (reply, user) => {
    const token = app.jwt.sign({ sub: user.id, tier: user.role_tier }, { expiresIn: `${config.sessionHours}h` });
    reply.setCookie(config.cookieName, token, {
      httpOnly: true, secure: config.isProd, sameSite: 'lax', path: '/', domain: config.cookieDomain,
      maxAge: config.sessionHours * 3600,
    });
  });
  app.decorate('clearSession', (reply) => {
    reply.clearCookie(config.cookieName, { path: '/', domain: config.cookieDomain });
  });

  // Vérifie la session ET l'état du compte en base à chaque requête :
  // un bannissement ou un rôle retiré prend effet immédiatement, sans attendre l'expiration du jeton.
  app.decorate('authenticate', async (req) => {
    const token = req.cookies[config.cookieName];
    if (!token) throw new ApiError(401, 'unauthenticated', 'Connecte-toi pour continuer.');
    let payload;
    try { payload = app.jwt.verify(token); } catch { throw new ApiError(401, 'session_expired', 'Ta session a expiré, reconnecte-toi.'); }
    const { rows: [user] } = await db.query(
      `SELECT id, discord_id, discord_username, role_tier, is_banned, charter_version, erasure_requested_at, last_seen_at
         FROM users WHERE id = $1`, [payload.sub]);
    if (!user) throw new ApiError(401, 'unauthenticated', 'Compte introuvable, reconnecte-toi.');
    if (user.is_banned) throw new ApiError(403, 'banned', 'Ton accès à la plateforme est suspendu.');
    if (user.role_tier === 'guest') throw new ApiError(403, 'missing_role', 'Il te manque le rôle Discord nécessaire.');
    req.user = user;
    if (!user.last_seen_at || Date.now() - new Date(user.last_seen_at).getTime() > 5 * 60e3) {
      db.query('UPDATE users SET last_seen_at = now() WHERE id = $1', [user.id]).catch(() => {});
    }
  });
  app.decorate('requireCharter', async (req) => {
    if (req.user.charter_version !== config.charterVersion) {
      throw new ApiError(428, 'charter_required', 'Lis et accepte la charte pour continuer.', { charter_version: config.charterVersion });
    }
  });
  app.decorate('requireRole', (...roles) => async (req) => {
    if (!roles.includes(req.user.role_tier)) throw new ApiError(403, 'forbidden', 'Accès réservé.');
  });

  // ——— Erreurs : toujours { error: { code, message } }, jamais de détail interne ———
  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ApiError) {
      return reply.code(err.statusCode).send({ error: { code: err.code, message: err.message, ...err.extra } });
    }
    if (err.validation) {
      return reply.code(400).send({ error: { code: 'invalid', message: 'Certaines informations envoyées ne sont pas valides.' } });
    }
    if (err.statusCode === 429) {
      return reply.code(429).send({ error: { code: 'rate_limited', message: 'Doucement… réessaie dans un instant.' } });
    }
    req.log.error(err);
    return reply.code(500).send({ error: { code: 'server_error', message: 'Une erreur inattendue est survenue.' } });
  });
  app.setNotFoundHandler((req, reply) => reply.code(404).send({ error: { code: 'not_found', message: 'Cette route n\'existe pas.' } }));

  app.get('/api/health', async () => {
    await db.query('SELECT 1');
    return { ok: true };
  });

  const deps = { config, db, discord, webhook };
  await app.register(authRoutes, deps);
  await app.register(meRoutes, deps);
  await app.register(skyRoutes, deps);
  await app.register(reportRoutes, deps);
  await app.register(journalRoutes, deps);
  await app.register(apothecaryRoutes, deps);
  await app.register(moderationRoutes, deps);
  await app.register(letterRoutes, deps);
  await app.register(echoRoutes, deps);
  return app;
}
