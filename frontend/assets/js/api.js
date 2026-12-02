// Client de l'API de L'Observatoire (OBS_CONFIG.API_BASE_URL).
// Les vues n'appellent que cet objet : mêmes noms de méthodes que les routes du cahier des charges.
//
// Tous les modules sont livrés. Api.available permet encore d'en fermer un temporairement (page « bientôt »).
window.Api = (() => {
  const C = window.OBS_CONFIG;
  const BASE = C.API_BASE_URL.replace(/\/$/, '');
  let session = null;      // { role_tier, charter_version }
  let loginState = 'idle'; // idle | missing_role | not_member | banned | error
  let remindersCache = null; // derniers rappels du Carnet (pour la lueur de la navigation)
  let lettersAwaiting = 0;   // lettres arrivées et pas encore ouvertes (lueur de la Poste)
  let transitMs = 2 * 3600e3; // durée de voyage d'une lettre, donnée par l'API (GET /api/me)

  class ApiError extends Error {
    constructor(status, code, message, extra = {}) { super(message); Object.assign(this, extra, { status, code }); }
  }

  // Les dates arrivent en ISO ; les vues travaillent en millisecondes.
  const toMs = (v) => {
    if (Array.isArray(v)) return v.map(toMs);
    if (v && typeof v === 'object') {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k.endsWith('_at') && typeof x === 'string' ? Date.parse(x) : toMs(x)]));
    }
    return v;
  };

  async function http(method, path, body) {
    let res;
    try {
      res = await fetch(BASE + path, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError(0, 'network', 'Impossible de joindre le serveur. Vérifie ta connexion et réessaie.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const e = data.error || {};
      if (res.status === 401) session = null;
      if (res.status === 403 && ['banned', 'missing_role'].includes(e.code)) { session = null; loginState = e.code; }
      if (res.status === 428 && session) session.charter_version = null; // nouvelle version de la charte à accepter
      throw new ApiError(res.status, e.code || 'error', e.message || 'Une erreur inattendue est survenue.', e);
    }
    return toMs(data);
  }

  // Appelé une fois au démarrage : retour de Discord (?code=…&state=…) ou reprise de session.
  async function ready() {
    const params = new URLSearchParams(location.search);
    if (params.has('code') || params.has('error')) {
      const code = params.get('code');
      const state = params.get('state');
      const expected = sessionStorage.getItem('obs-oauth-state');
      sessionStorage.removeItem('obs-oauth-state');
      ['code', 'state', 'error', 'error_description'].forEach((k) => params.delete(k));
      history.replaceState(null, '', location.pathname + (params.toString() ? `?${params}` : '') + location.hash);
      if (!code || !state || state !== expected) { loginState = 'error'; return; }
      try {
        const r = await http('POST', '/api/auth/discord', { code });
        session = r.user;
      } catch (e) {
        loginState = ['missing_role', 'not_member', 'banned'].includes(e.code) ? e.code : 'error';
      }
      return;
    }
    try {
      const me = await http('GET', '/api/me');
      session = { role_tier: me.role_tier, charter_version: me.charter_version };
      if (Number.isFinite(me.settings?.transitMs)) transitMs = me.settings.transitMs;
    } catch { session = null; }
  }

  const id = (v) => encodeURIComponent(v);

  const auth = {
    session: () => ({ loggedIn: !!session, role_tier: session?.role_tier, charter_version: session?.charter_version ?? null }),
    loginState: () => loginState,
    async login() {
      loginState = 'idle';
      if (C.DEV_LOGIN) {
        const r = await http('POST', '/api/auth/dev', { username: 'dev', role: C.DEV_ROLE });
        session = r.user;
        return r.user;
      }
      // OAuth2 Discord : le secret n'est jamais dans le front, seul le code revient à l'API.
      const state = crypto.randomUUID();
      sessionStorage.setItem('obs-oauth-state', state);
      const url = new URL('https://discord.com/oauth2/authorize');
      url.search = new URLSearchParams({
        client_id: C.DISCORD_CLIENT_ID,
        response_type: 'code',
        redirect_uri: location.origin + location.pathname,
        scope: 'identify guilds.members.read',
        state,
        prompt: 'none',
      });
      location.assign(url.toString());
      return new Promise(() => {}); // la page part vers Discord
    },
    logout() {
      session = null;
      remindersCache = null;
      lettersAwaiting = 0;
      loginState = 'idle';
      http('POST', '/api/auth/logout').catch(() => {});
    },
  };

  return {
    ApiError,
    HELP: REF.HELP,
    ready,
    auth,

    // Modules ouverts. Passer un module à false affiche la page « bientôt » à la place (fermeture temporaire).
    available: { ciel: true, carnet: true, poste: true, echos: true, apothicaire: true, moderation: true },

    sky: {
      get: () => http('GET', '/api/sky'),
      postStar: (body) => http('POST', '/api/sky/star', body),
    },
    // Apothicairerie : tirage parmi les remèdes approuvés (`exclude` = la carte affichée), dépôt « à relire ».
    apothecary: {
      draw: (need, exclude) => http('GET', `/api/apothecary/draw?${new URLSearchParams({ need, ...(exclude ? { exclude } : {}) })}`),
      postRemedy: (body) => http('POST', '/api/apothecary/remedies', body),
    },
    // Modération (équipe) ; levée d'anonymat et suspensions réservées aux admins.
    mod: {
      queue: () => http('GET', '/api/mod/queue'),
      decide: (type, id, decision) => http('POST', `/api/mod/items/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, { decision }),
      resolveReport: (id, hide) => http('POST', `/api/mod/reports/${encodeURIComponent(id)}`, { hide: !!hide }),
      reveal: (body) => http('POST', '/api/mod/reveal', body),
      setBan: (userRef, banned, reason) => http('POST', `/api/mod/users/${encodeURIComponent(userRef)}/ban`, { banned, ...(reason ? { reason } : {}) }),
      auditLog: () => http('GET', '/api/mod/audit'),
    },
    reports: {
      create: (body) => http('POST', '/api/reports', body),
    },
    me: {
      get: () => http('GET', '/api/me'),
      unblock: (id) => http('DELETE', `/api/me/blocks/${encodeURIComponent(id)}`),
      resetHidden: () => http('DELETE', '/api/me/hidden'),
      requestErasure: () => http('POST', '/api/me/erasure'),
      // Export RGPD : le fichier JSON brut (dates ISO), à télécharger tel quel.
      async exportData() {
        const res = await fetch(`${BASE}/api/me/export`, { credentials: 'include' }).catch(() => null);
        if (!res || !res.ok) throw new ApiError(res?.status || 0, 'export_failed', "L'export n'a pas pu être préparé. Réessaie dans un instant.");
        return res.blob();
      },
      async acceptCharter(version) {
        await http('POST', '/api/me/charter', { version });
        if (session) session.charter_version = version;
        return { ok: true };
      },
    },

    // Poste céleste.
    letters: {
      themes: () => http('GET', '/api/letters/themes'),
      threads: () => http('GET', '/api/letters/threads'),
      thread: (threadId) => http('GET', `/api/letters/threads/${id(threadId)}`),
      async open(threadId, letterId) {
        const r = await http('POST', `/api/letters/threads/${id(threadId)}/letters/${id(letterId)}/open`);
        lettersAwaiting = Math.max(0, lettersAwaiting - 1);
        return r;
      },
      send: (threadId, body) => http('POST', `/api/letters/threads/${id(threadId)}/letters`, { body }),
      match: (theme) => http('POST', '/api/letters/match', { theme }),
      leave: (threadId) => http('POST', `/api/letters/threads/${id(threadId)}/leave`),
      close: (threadId, body) => http('POST', `/api/letters/threads/${id(threadId)}/close`, { body }),
      block: (threadId) => http('POST', `/api/letters/threads/${id(threadId)}/block`),
      async unread() {
        lettersAwaiting = (await http('GET', '/api/letters/unread')).awaiting;
        return lettersAwaiting;
      },
    },
    // Mur des Échos.
    echoes: {
      questions: () => http('GET', '/api/echoes/questions'),
      question: (qid) => http('GET', `/api/echoes/questions/${id(qid)}`),
      postQuestion: (question) => http('POST', '/api/echoes/questions', { question }),
      postAnswer: (qid, answer) => http('POST', `/api/echoes/questions/${id(qid)}/answers`, { answer }),
      comfort: (answerId) => http('POST', `/api/echoes/answers/${id(answerId)}/comfort`),
    },
    // Outil RGPD (admins) : demandes d'effacement.
    admin: {
      erasures: () => http('GET', '/api/admin/erasures'),
      cancelErasure: (userRef) => http('POST', `/api/admin/erasures/${id(userRef)}/cancel`),
      erase: (userRef) => http('DELETE', `/api/admin/users/${id(userRef)}`),
    },

    // Carnet du ciel (privé).
    journal: {
      get: (year) => http('GET', `/api/journal${year ? `?year=${year}` : ''}`),
      async reminders() {
        remindersCache = await http('GET', '/api/journal/reminders');
        return remindersCache;
      },
      note: (body) => http('POST', '/api/journal/entries', body), // humeur du jour, seulement dans le carnet
      settings: (body) => http('POST', '/api/journal/settings', body),
      remove: (id) => http('DELETE', `/api/journal/entries/${encodeURIComponent(id)}`),
      clear: ({ recaps = false } = {}) => http('DELETE', `/api/journal${recaps ? '?recaps=true' : ''}`),
      // Récaps annuels archivés (une fois l'année terminée, conservés jusqu'à effacement).
      recaps: () => http('GET', '/api/journal/recaps'),
      removeRecap: (year) => http('DELETE', `/api/journal/recaps/${Number(year)}`),
      clearRecaps: () => http('DELETE', '/api/journal/recaps'),
      restoreRecaps: () => http('POST', '/api/journal/recaps/restore'),
      cachedReminders: () => remindersCache,
      // Le souvenir du jour a été vu : la lueur du Carnet s'éteint jusqu'au prochain anniversaire.
      markSeen() { if (remindersCache) localStorage.setItem('obs-carnet-seen', remindersCache.today); },
    },

    // Lueur douce dans la navigation : un souvenir « jour pour jour » (1 mois, 6 mois, 1 an) pas encore vu aujourd'hui.
    notifications: () => {
      const r = remindersCache;
      const souvenir = !!r && r.reminders.some((x) => x.souvenir?.exact) && localStorage.getItem('obs-carnet-seen') !== r.today;
      return { carnet: souvenir, poste: lettersAwaiting > 0 };
    },
    settings: () => ({ transitMs }),
  };
})();
