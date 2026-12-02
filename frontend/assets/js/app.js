// Routeur, coquille de navigation, ciel de fond.
window.App = (() => {
  const NAV = [
    { key: 'ciel', label: 'Observatoire', icon: 'star' },
    { key: 'carnet', label: 'Carnet', icon: 'book' },
    { key: 'poste', label: 'Poste', icon: 'letter' },
    { key: 'echos', label: 'Échos', icon: 'echo' },
    { key: 'apothicaire', label: 'Apothicaire', icon: 'flask' },
  ];
  const ROUTES = [
    { re: /^\/ciel$/, view: () => SkyView, nav: 'ciel', module: 'ciel', title: 'Le Ciel' },
    { re: /^\/poste$/, view: () => PostView, nav: 'poste', module: 'poste', title: 'La Poste céleste' },
    { re: /^\/poste\/([\w-]+)$/, view: () => ThreadView, nav: 'poste', module: 'poste', title: 'Correspondance' },
    { re: /^\/carnet$/, view: () => JournalView, nav: 'carnet', module: 'carnet', title: 'Mon carnet du ciel' },
    { re: /^\/echos$/, view: () => EchoesView, nav: 'echos', module: 'echos', title: 'Le Mur des Échos' },
    { re: /^\/echos\/([\w-]+)$/, view: () => QuestionView, nav: 'echos', module: 'echos', title: 'Échos' },
    { re: /^\/apothicaire$/, view: () => ApothecaryView, nav: 'apothicaire', module: 'apothicaire', title: "L'Apothicairerie" },
    { re: /^\/profil$/, view: () => ProfileView, nav: null, title: 'Profil' },
    { re: /^\/moderation$/, view: () => ModerationView, nav: null, module: 'moderation', title: 'Modération' },
    { re: /^\/charte$/, view: () => CharterView, nav: null, title: 'Charte' },
  ];

  const app = () => document.getElementById('app');
  let current = null;
  let tintFetched = false;

  function setTint(moodKey) {
    const m = REF.MOODS.find((x) => x.key === moodKey);
    document.documentElement.style.setProperty('--tint', m ? m.color : '#C4B5FD');
  }

  function renderShell() {
    const { icon } = UI;
    app().innerHTML = `
      <a class="skip-link" href="#view">Aller au contenu</a>
      <header class="topbar glass">
        <a class="brand" href="#/ciel"><span class="brand-glyph">${icon('star')}</span><span>L'Observatoire</span></a>
        <a class="profile-btn icon-btn" href="#/profil" aria-label="Mon profil anonyme et mes signalements" title="Profil anonyme & signalements">${icon('moon')}</a>
      </header>
      <nav class="nav" aria-label="Navigation principale">
        ${NAV.map((n) => `<a href="#/${n.key}" data-nav="${n.key}"><span class="nav-icon">${icon(n.icon)}<span class="glow-dot" aria-hidden="true"></span></span><span class="nav-label">${n.label}</span></a>`).join('')}
      </nav>
      <main id="view" class="view" tabindex="-1"></main>`;
  }

  function updateGlows() {
    const n = Api.notifications();
    document.querySelectorAll('[data-nav]').forEach((a) => {
      const on = !!n[a.dataset.nav];
      a.classList.toggle('has-glow', on);
      const label = a.querySelector('.nav-label').textContent;
      a.setAttribute('aria-label', on ? `${label} — du nouveau t'attend` : label);
    });
  }

  async function route() {
    if (current && current.view.destroy) current.view.destroy();
    current = null;
    document.getElementById('modal-root').innerHTML = '';

    const session = Api.auth.session();
    const wantsCharter = /^#\/charte$/.test(location.hash);

    // Écrans hors coquille : connexion, charte publique, acceptation de la charte.
    if (!session.loggedIn || session.charter_version !== CHARTER.version) {
      document.body.classList.add('is-login');
      tintFetched = false;
      Ambient.setFocus(1);
      Ambient.setRatio(0.3);
      if (!session.loggedIn && !wantsCharter) {
        document.title = "L'Observatoire";
        return LoginView.mount(app(), Api.auth.loginState());
      }
      document.title = "Charte · L'Observatoire";
      app().innerHTML = '<main class="view standalone"><div class="view-host"></div></main>';
      window.scrollTo(0, 0);
      return CharterView.mount(app().querySelector('.view-host'), session.loggedIn ? 'accept' : 'public');
    }
    document.body.classList.remove('is-login');
    if (!document.querySelector('.topbar')) renderShell();

    const path = location.hash.replace(/^#/, '') || '/ciel';
    const match = ROUTES.map((r) => ({ r, m: path.match(r.re) })).find((x) => x.m);
    if (!match) { location.replace('#/ciel'); return; }

    document.querySelectorAll('[data-nav]').forEach((a) => {
      const on = a.dataset.nav === match.r.nav;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = `${match.r.title} · L'Observatoire`;
    Ambient.setFocus(match.r.nav === 'ciel' ? 1 : 0.5);

    const viewEl = document.getElementById('view');
    viewEl.innerHTML = '';
    const host = document.createElement('div');
    host.className = 'view-host';
    viewEl.appendChild(host);
    host.innerHTML = UI.loading();
    // Module pas encore livré par l'API : page d'attente plutôt qu'une erreur.
    const view = match.r.module && !Api.available[match.r.module] ? SoonView : match.r.view();
    current = { view, host };
    window.scrollTo(0, 0);

    try {
      await view.mount(host, ...(view === SoonView ? [match.r.module] : match.m.slice(1)));
      if (!Api.journal.cachedReminders()) Api.journal.reminders().then(updateGlows).catch(() => {});
      if (Api.available.poste) Api.letters.unread().then(updateGlows).catch(() => {});
      if (!tintFetched && match.r.nav !== 'ciel') { tintFetched = true; Api.sky.get().then((d) => { setTint(d.weather.dominant); Ambient.setSky(d.weather.total, d.members_total); }).catch(() => {}); }
    } catch (err) {
      if (err.status === 401) { Api.auth.logout(); return route(); }
      if (err.status === 428 || (err.status === 403 && ['banned', 'missing_role'].includes(err.code))) return route();
      host.innerHTML = UI.errorState(err);
      const retry = host.querySelector('[data-action="retry"]');
      if (retry) retry.addEventListener('click', (e) => { e.stopPropagation(); route(); });
    }
    updateGlows();
  }

  function enter() {
    if (!location.hash || location.hash === '#') location.replace('#/ciel');
    route();
  }

  // Quand un compte à rebours arrive à zéro (lettre arrivée, étoile éteinte…), on rafraîchit doucement.
  UI.onExpire = () => {
    updateGlows();
    if (current && current.view.refresh && !document.querySelector('.modal-backdrop')) {
      current.view.refresh().catch(() => {});
    }
  };
  setInterval(() => { if (Api.auth.session().loggedIn) updateGlows(); }, 15e3);
  // Une lettre peut arriver pendant qu'on est sur une autre page : on vérifie la Poste toutes les 2 minutes.
  setInterval(() => {
    if (Api.auth.session().loggedIn && Api.available.poste && !document.hidden) Api.letters.unread().then(updateGlows).catch(() => {});
  }, 120e3);

  addEventListener('hashchange', route);
  addEventListener('DOMContentLoaded', async () => {
    Ambient.init();
    if (Api.ready) {
      document.getElementById('app').innerHTML = UI.loading('Ouverture du ciel…');
      await Api.ready();
    }
    route();
  });

  return { route, enter, setTint, updateGlows };
})();
