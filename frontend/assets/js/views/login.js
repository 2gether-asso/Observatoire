// Écran d'entrée : connexion Discord (simulée) et état « rôle manquant ».
window.LoginView = {
  mount(root, state = 'idle') {
    this.root = root;
    this.render(state);
  },

  render(state) {
    const { icon } = UI;
    const body = {
      idle: `
        <button class="btn btn-discord btn-lg" data-action="login">${icon('discord')} Entrer avec Discord</button>
        <p class="login-note">Réservé aux membres vérifié·es de l'association 2gether.<br>Ton pseudo et ton avatar Discord ne seront jamais affichés ici.</p>
        <p class="login-note"><a href="#/charte">Lire la charte et la politique de données</a></p>`,
      loading: `
        <div class="state-loading" role="status"><span class="loader"></span><span>Vérification de ton rôle sur le serveur…</span></div>`,
      missing_role: `
        <div class="login-alert glass">
          <p class="serif">Ta place t'attend, mais pas tout à fait encore.</p>
          <p class="muted">L'Observatoire est ouvert aux personnes qui ont le rôle <strong>Membre Vérifié</strong> sur le serveur Discord de l'association. Si tu penses que c'est une erreur, écris à l'équipe sur Discord : elle t'aidera.</p>
          <div class="row-actions">
            <button class="btn" data-action="retry-login">Réessayer</button>          </div>
        </div>`,
      not_member: `
        <div class="login-alert glass">
          <p class="serif">On ne te trouve pas sur le serveur de l'association.</p>
          <p class="muted">L'Observatoire est réservé aux membres du serveur Discord de 2gether. Rejoins-le, puis reviens ici : le ciel t'attendra.</p>
          <button class="btn" data-action="login">Réessayer</button>
        </div>`,
      banned: `
        <div class="login-alert glass">
          <p class="serif">Ton accès est suspendu pour le moment.</p>
          <p class="muted">L'équipe de modération a suspendu ton accès à la plateforme. Si tu veux en parler, contacte l'équipe sur le serveur Discord de l'association.</p>
        </div>`,
      error: `
        <div class="login-alert glass">
          <p class="serif">La connexion n'a pas abouti.</p>
          <p class="muted">Discord ne nous a pas répondu. Réessaie dans un instant.</p>
          <button class="btn" data-action="login">Réessayer</button>
        </div>`,
    }[state];

    this.root.innerHTML = `
      <section class="login">
        <div class="login-halo" aria-hidden="true"></div>
        <div class="login-inner">
          <span class="login-glyph">${icon('star')}</span>
          <h1 class="login-title">L'Observatoire</h1>
          <p class="login-tagline">Un ciel calme pour se retrouver,<br>sans bruit, sans jugement, sans pression.</p>
          <div class="login-body">${body}</div>
        </div>
      </section>`;

    this.root.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => this.onAction(b.dataset.action)));
  },

  async onAction(action) {
    // API réelle : redirection vers Discord (OAuth2), puis le code revient à POST /api/auth/discord (voir api-live.js).
    this.render('loading');
    try {
      await Api.auth.login();
      App.enter();
    } catch (err) {
      this.render(['missing_role', 'not_member', 'banned'].includes(err.code) ? err.code : 'error');
    }
  },
};
