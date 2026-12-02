// Notification de l'équipe via un webhook Discord privé.
// On n'y envoie jamais d'identité : seulement le type d'événement et, au plus, un court extrait.
const LABELS = {
  flagged: '🌧️ Contenu mis en quarantaine (filtre sensible)',
  report: '🚩 Nouveau signalement',
  review: '📝 Nouveau contenu à relire',
  reveal: '👁️ Levée d\'anonymat',
  ban: '⛔ Suspension d\'accès',
  unban: '✅ Accès rétabli',
  erasure: '🗑️ Demande d\'effacement RGPD',
  erased: '🗑️ Compte effacé (demande RGPD traitée)',
};

export function createWebhook(url, fetchImpl = globalThis.fetch, log = console) {
  const sent = []; // gardé pour les tests
  return {
    sent,
    async notify(kind, { type, excerpt, reason } = {}) {
      const lines = [LABELS[kind] || kind];
      if (type) lines.push(`Type : ${type}`);
      if (excerpt) lines.push(`> ${String(excerpt).slice(0, 180).replace(/\n/g, ' ')}`);
      if (reason) lines.push(`Motif : ${String(reason).slice(0, 300)}`);
      const content = lines.join('\n');
      sent.push({ kind, content });
      if (!url) return;
      try {
        await fetchImpl(url, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
          signal: AbortSignal.timeout(5000),
        });
      } catch (err) {
        log.warn?.(`[webhook] envoi impossible : ${err.message}`);
      }
    },
  };
}
