// Configuration du front-end.
(() => {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const params = new URLSearchParams(location.search);

  window.OBS_CONFIG = {
    API_BASE_URL: local ? 'http://localhost:3000' : 'https://api.observatoire.2gether-asso.fr',
    // Identifiant PUBLIC de l'application Discord (le secret reste dans le .env de l'API).
    DISCORD_CLIENT_ID: '1577428285959311454',
    // Développement uniquement : connexion sans Discord si l'API locale a DEV_LOGIN=true.
    // Désactivable avec ?dev=0, rôle choisi avec ?role=member|moderator|admin.
    DEV_LOGIN: local && params.get('dev') !== '0',
    DEV_ROLE: params.get('role') || 'member',
  };
})();
