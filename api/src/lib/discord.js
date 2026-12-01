// Client Discord minimal : échange du code OAuth2, lecture du membre et de ses rôles.
// `fetchImpl` est injectable pour les tests.
const API = 'https://discord.com/api/v10';

export function createDiscord(cfg, fetchImpl = globalThis.fetch) {
  async function call(url, init) {
    const res = await fetchImpl(url, init);
    if (res.status === 404) return null;
    if (!res.ok) {
      const err = new Error(`Discord a répondu ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  return {
    // https://discord.com/developers/docs/topics/oauth2#authorization-code-grant
    async exchangeCode(code) {
      const body = new URLSearchParams({
        client_id: cfg.clientId, client_secret: cfg.clientSecret, grant_type: 'authorization_code',
        code, redirect_uri: cfg.redirectUri,
      });
      const res = await fetchImpl(`${API}/oauth2/token`, {
        method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      if (!res.ok) { const err = new Error('Code OAuth2 invalide ou expiré'); err.status = res.status; throw err; }
      const json = await res.json();
      return json.access_token;
    },

    // Avec le jeton de l'utilisateur (scope guilds.members.read) : null s'il n'est pas sur le serveur.
    memberWithUserToken(accessToken) {
      return call(`${API}/users/@me/guilds/${cfg.guildId}/member`, { headers: { Authorization: `Bearer ${accessToken}` } });
    },

    // Avec le jeton du bot : sert au rafraîchissement périodique des rôles, sans l'utilisateur.
    memberWithBot(discordId) {
      if (!cfg.botToken) return Promise.resolve(undefined);
      return call(`${API}/guilds/${cfg.guildId}/members/${discordId}`, { headers: { Authorization: `Bot ${cfg.botToken}` } });
    },

    tierFromRoles(roles = []) {
      const has = (ids) => ids.some((id) => roles.includes(id));
      if (has(cfg.roles.admin)) return 'admin';
      if (has(cfg.roles.moderator)) return 'moderator';
      if (has(cfg.roles.member)) return 'member';
      return 'guest';
    },
  };
}
