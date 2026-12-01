// Authentification : OAuth2 Discord (+ connexion de développement, jamais en production).
import { ApiError } from '../lib/domain.js';

// Ce que le front a le droit de savoir sur la personne connectée : jamais son identité Discord.
export const publicUser = (user, config) => ({
  role_tier: user.role_tier,
  charter_version: user.charter_version,
  charter_current: config.charterVersion,
  erasure_requested_at: user.erasure_requested_at,
});

async function upsertUser(db, { discordId, username, tier }) {
  const { rows: [user] } = await db.query(
    `INSERT INTO users (discord_id, discord_username, role_tier, roles_checked_at, last_seen_at)
          VALUES ($1, $2, $3, now(), now())
     ON CONFLICT (discord_id) DO UPDATE
          SET discord_username = EXCLUDED.discord_username, role_tier = EXCLUDED.role_tier,
              roles_checked_at = now(), last_seen_at = now()
     RETURNING *`, [discordId, username, tier]);
  return user;
}

export default async function authRoutes(app, { config, db, discord }) {
  // POST /api/auth/discord — le front envoie le `code` reçu de Discord.
  app.post('/api/auth/discord', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    schema: { body: { type: 'object', required: ['code'], additionalProperties: false, properties: { code: { type: 'string', minLength: 1, maxLength: 200 } } } },
  }, async (req, reply) => {
    let accessToken;
    try { accessToken = await discord.exchangeCode(req.body.code); }
    catch { throw new ApiError(400, 'invalid_code', 'La connexion avec Discord a échoué. Réessaie.'); }

    const member = await discord.memberWithUserToken(accessToken);
    if (!member || !member.user) throw new ApiError(403, 'not_member', 'Il faut être membre du serveur Discord de l\'association.');

    const tier = discord.tierFromRoles(member.roles);
    if (tier === 'guest') {
      // On ne crée pas de compte pour une personne sans le rôle requis ; on révoque un compte existant.
      await db.query(`UPDATE users SET role_tier = 'guest', roles_checked_at = now() WHERE discord_id = $1`, [member.user.id]);
      throw new ApiError(403, 'missing_role', 'Il te manque le rôle Discord nécessaire.');
    }
    const user = await upsertUser(db, { discordId: member.user.id, username: member.user.username, tier });
    if (user.is_banned) throw new ApiError(403, 'banned', 'Ton accès à la plateforme est suspendu.');
    app.issueSession(reply, user);
    return { user: publicUser(user, config) };
  });

  // POST /api/auth/dev — uniquement si DEV_LOGIN=true (refusé au démarrage en production).
  if (config.devLogin) {
    app.post('/api/auth/dev', {
      schema: { body: { type: 'object', additionalProperties: false, properties: {
        username: { type: 'string', pattern: '^[a-z0-9._-]{2,32}$' },
        role: { type: 'string', enum: ['member', 'moderator', 'admin'] },
      } } },
    }, async (req, reply) => {
      const username = req.body?.username || 'dev';
      const user = await upsertUser(db, { discordId: `dev-${username}`, username, tier: req.body?.role || 'member' });
      if (user.is_banned) throw new ApiError(403, 'banned', 'Ton accès à la plateforme est suspendu.');
      app.issueSession(reply, user);
      return { user: publicUser(user, config) };
    });
  }

  app.post('/api/auth/logout', async (req, reply) => {
    app.clearSession(reply);
    return { ok: true };
  });
}
