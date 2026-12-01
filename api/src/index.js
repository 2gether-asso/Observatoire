// Point d'entrée : configuration → base → migrations → API → tâches planifiées.
import { loadConfig } from './config.js';
import { createDb } from './db.js';
import { migrate } from './migrate.js';
import { buildApp } from './app.js';
import { createDiscord } from './lib/discord.js';
import { createWebhook } from './lib/webhook.js';
import { createJobs } from './jobs.js';

const config = loadConfig();
const db = createDb(config.databaseUrl);
if (config.migrateOnStart) await migrate(db);

const discord = createDiscord(config.discord);
const webhook = createWebhook(config.moderationWebhookUrl);
const app = await buildApp({ config, db, discord, webhook, logger: { level: config.isProd ? 'info' : 'debug' } });
const jobs = createJobs({ db, discord, config, log: app.log });

if (config.devLogin) app.log.warn('DEV_LOGIN actif : connexion sans Discord autorisée (développement uniquement).');
await app.listen({ port: config.port, host: config.host });
jobs.start();

const shutdown = async (signal) => {
  app.log.info(`${signal} reçu, arrêt propre…`);
  jobs.stop();
  await app.close();
  await db.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
