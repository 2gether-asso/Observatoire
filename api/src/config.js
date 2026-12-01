// Configuration lue depuis les variables d'environnement (voir .env.example à la racine du dépôt).
const list = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);
const bool = (v) => ['1', 'true', 'yes', 'on'].includes(String(v || '').toLowerCase());

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';
  const missing = [];
  const need = (name) => { if (!env[name]) missing.push(name); return env[name]; };

  const config = {
    env: nodeEnv,
    isProd,
    port: Number(env.PORT || 3000),
    host: env.HOST || '0.0.0.0',
    databaseUrl: need('DATABASE_URL'),
    jwtSecret: need('JWT_SECRET'),
    sessionHours: Number(env.SESSION_HOURS || 12),
    cookieName: 'obs_session',
    cookieDomain: env.COOKIE_DOMAIN || undefined,
    corsOrigins: list(env.CORS_ORIGINS || 'http://localhost:8080'),
    charterVersion: env.CHARTER_VERSION || '1.0',
    letterTransitMinutes: Number(env.LETTER_TRANSIT_MINUTES || 120),
    timezone: env.TIMEZONE || 'Europe/Paris', // les jours du Carnet du ciel sont comptés dans ce fuseau
    recapFirstYear: Number(env.RECAP_FIRST_YEAR || 2026), // première année pour laquelle un récap est archivé
    migrateOnStart: env.MIGRATE_ON_START === undefined ? true : bool(env.MIGRATE_ON_START),
    devLogin: bool(env.DEV_LOGIN),
    moderationWebhookUrl: env.MODERATION_WEBHOOK_URL || '',
    roleRefreshMinutes: Number(env.ROLE_REFRESH_MINUTES || 360),
    discord: {
      clientId: env.DISCORD_CLIENT_ID || '',
      clientSecret: env.DISCORD_CLIENT_SECRET || '',
      redirectUri: env.DISCORD_REDIRECT_URI || '',
      guildId: env.DISCORD_GUILD_ID || '',
      botToken: env.DISCORD_BOT_TOKEN || '',
      roles: {
        member: list(env.DISCORD_ROLE_MEMBER),
        moderator: list(env.DISCORD_ROLE_MODERATOR),
        admin: list(env.DISCORD_ROLE_ADMIN),
      },
    },
  };

  if (!config.devLogin) {
    ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'DISCORD_REDIRECT_URI', 'DISCORD_GUILD_ID', 'DISCORD_ROLE_MEMBER'].forEach(need);
  }
  if (missing.length) throw new Error(`Variables d'environnement manquantes : ${missing.join(', ')}`);
  if (config.jwtSecret.length < 32) throw new Error('JWT_SECRET doit faire au moins 32 caractères.');
  if (isProd && config.devLogin) throw new Error('DEV_LOGIN est interdit en production.');
  return config;
}
