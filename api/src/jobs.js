// Tâches planifiées internes à l'API : purge selon les durées de conservation de la charte.
// Les rôles Discord sont vérifiés à chaque connexion (pas de bot) : une session dure au plus SESSION_HOURS.
// Les durées ci-dessous doivent rester alignées avec la section « Combien de temps nous les gardons » de la charte.
export const RETENTION = {
  closedThreads: '6 months',
  resolvedReports: '12 months',
  auditLog: '12 months',
  inactiveAccounts: '24 months',
};

export function createJobs({ db, log = console }) {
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

  const timers = [];
  return {
    purge,
    start() {
      const safe = (fn, name) => () => fn().catch((err) => log.error?.(`[jobs] ${name} : ${err.message}`));
      timers.push(setInterval(safe(purge, 'purge'), 15 * 60e3));
      safe(purge, 'purge')();
    },
    stop() { timers.forEach(clearInterval); },
  };
}
