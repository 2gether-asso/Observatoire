// Tâches planifiées internes à l'API : purge (durées de conservation de la charte) et rafraîchissement des rôles.
// Les durées ci-dessous doivent rester alignées avec la section « Combien de temps nous les gardons » de la charte.
export const RETENTION = {
  closedThreads: '6 months',
  resolvedReports: '12 months',
  auditLog: '12 months',
  inactiveAccounts: '24 months',
};

export function createJobs({ db, discord, config, log = console }) {
  async function purge() {
    const run = async (label, sql) => {
      const res = await db.query(sql);
      if (res.affectedRows || res.rowCount) log.info?.(`[purge] ${label} : ${res.affectedRows ?? res.rowCount}`);
    };
    await run('étoiles expirées', 'DELETE FROM sky_stars WHERE expires_at <= now()');
    await run('fils clos', `DELETE FROM letter_threads WHERE status = 'closed' AND closed_at < now() - interval '${RETENTION.closedThreads}'`);
    await run('signalements traités', `DELETE FROM reports WHERE resolved AND resolved_at < now() - interval '${RETENTION.resolvedReports}'`);
    await run('journal de modération', `DELETE FROM audit_log WHERE created_at < now() - interval '${RETENTION.auditLog}'`);
    await run('comptes inactifs', `DELETE FROM users WHERE last_seen_at < now() - interval '${RETENTION.inactiveAccounts}'`);
  }

  // Revérifie les rôles Discord des membres actifs (via le bot), par petits lots pour respecter les limites de Discord.
  async function refreshRoles(batch = 50) {
    if (!config.discord.botToken) return 0;
    const { rows } = await db.query(
      `SELECT id, discord_id FROM users
        WHERE role_tier <> 'guest' AND discord_id NOT LIKE 'dev-%'
          AND last_seen_at > now() - interval '30 days'
          AND (roles_checked_at IS NULL OR roles_checked_at < now() - make_interval(mins => $1))
        ORDER BY roles_checked_at NULLS FIRST LIMIT $2`, [config.roleRefreshMinutes, batch]);
    let n = 0;
    for (const u of rows) {
      let member;
      try { member = await discord.memberWithBot(u.discord_id); }
      catch (err) { log.warn?.(`[roles] arrêt du lot : ${err.message}`); break; } // 429 ou panne : on reprendra au prochain passage
      const tier = member ? discord.tierFromRoles(member.roles) : 'guest';
      await db.query('UPDATE users SET role_tier = $2, roles_checked_at = now() WHERE id = $1', [u.id, tier]);
      n += 1;
    }
    return n;
  }

  const timers = [];
  return {
    purge,
    refreshRoles,
    start() {
      const safe = (fn, name) => () => fn().catch((err) => log.error?.(`[jobs] ${name} : ${err.message}`));
      timers.push(setInterval(safe(purge, 'purge'), 15 * 60e3));
      timers.push(setInterval(safe(refreshRoles, 'rôles'), 10 * 60e3));
      safe(purge, 'purge')();
    },
    stop() { timers.forEach(clearInterval); },
  };
}
