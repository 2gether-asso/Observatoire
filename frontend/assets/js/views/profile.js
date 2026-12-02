// Profil anonyme : blocages, masquages, signalements, RGPD, ressources d'aide.
window.ProfileView = {
  async mount(host) {
    this.host = host;
    host.addEventListener('click', (e) => this.onClick(e));
    await this.load();
  },
  refresh() { return this.load(); },

  async load() {
    const me = await Api.me.get();
    const { esc, icon, ago, dateLong } = UI;
    const typeLabel = { star: 'Étoile', letter: 'Lettre', question: 'Question', answer: 'Écho', remedy: 'Remède' };
    this.host.innerHTML = `
      <header class="page-head">
        <p class="eyebrow">${icon('moon')} Ton profil</p>
        <h1>Ici, tu n'as pas de nom</h1>
        <p class="lede">Tu es connecté·e grâce à Discord, mais ton pseudo et ton avatar n'apparaissent nulle part. Chaque espace te donne un nom d'astre ou de plume éphémère.</p>
      </header>

      <div class="profile-grid">
        <section class="panel glass">
          <h2 class="panel-title">${icon('shield')} Ton accès</h2>
          <p>${{ admin: 'Membre vérifié·e · administration', moderator: 'Membre vérifié·e · équipe de modération' }[me.role_tier] || 'Membre vérifié·e'}</p>
          <p class="muted small">Ton rôle Discord est vérifié à chaque connexion (une session dure au plus 12 heures). S'il est retiré, l'accès se referme à la connexion suivante.</p>
          ${['moderator', 'admin'].includes(me.role_tier) ? `<a class="btn btn-sm" href="#/moderation">Ouvrir l'espace de modération</a>` : ''}
        </section>

        <section class="panel glass">
          <h2 class="panel-title">Personnes bloquées</h2>
          ${me.blocks.length ? `<ul class="plain-list">${me.blocks.map((b) => `
            <li><span><em class="serif">${esc(b.alias)}</em><small class="muted"> · ${esc(b.context)} · ${ago(b.created_at)}</small></span><button class="btn btn-sm btn-ghost" data-unblock="${b.id}">Débloquer</button></li>`).join('')}</ul>`
          : '<p class="muted small">Personne. Si tu bloques quelqu\'un depuis la Poste, vous ne serez plus jamais mis·es en relation.</p>'}
        </section>

        <section class="panel glass">
          <h2 class="panel-title">Contenus masqués</h2>
          <p>${me.hidden_count ? `${me.hidden_count} contenu${me.hidden_count > 1 ? 's' : ''} masqué${me.hidden_count > 1 ? 's' : ''} pour toi.` : 'Aucun contenu masqué.'}</p>
          ${me.hidden_count ? '<button class="btn btn-sm btn-ghost" data-action="reset-hidden">Tout réafficher</button>' : ''}
        </section>

        <section class="panel glass">
          <h2 class="panel-title">${icon('flag')} Mes signalements</h2>
          ${me.reports.length ? `<ul class="plain-list">${me.reports.map((r) => `
            <li class="report-row"><span><strong>${typeLabel[r.target_type]}</strong> · ${esc(r.reason)}<small class="muted excerpt">« ${esc((r.excerpt || '').slice(0, 90))}${(r.excerpt || '').length > 90 ? '…' : ''} »</small></span>
              <span class="pill ${r.resolved ? '' : 'pill-calm'}">${r.resolved ? 'Traité' : 'En cours'}</span></li>`).join('')}</ul>`
          : '<p class="muted small">Tu n\'as rien signalé. Le bouton « Signaler » est disponible sur chaque contenu.</p>'}
        </section>

        <section class="panel glass panel-help">
          <h2 class="panel-title">Si ça ne va pas</h2>
          <p class="muted small">Ces lignes sont gratuites et anonymes. Tu peux appeler même si tu ne sais pas quoi dire.</p>
          ${UI.helpList()}
        </section>

        <section class="panel glass">
          <h2 class="panel-title">Tes données</h2>
          <p class="muted small">Tes échanges transitent de façon chiffrée (HTTPS). Tu peux télécharger toutes tes données, ou demander l'effacement de ton compte et de tes contenus, à tout moment.</p>
          <a class="btn btn-sm btn-ghost" href="#/charte">${icon('shield')} Lire la charte et la politique de données</a>
          <button class="btn btn-sm btn-ghost" data-action="export">Télécharger mes données (JSON)</button>
          ${me.erasure_requested_at
            ? `<p class="pill pill-calm">Demande d'effacement envoyée le ${dateLong(me.erasure_requested_at)}</p>`
            : '<button class="btn btn-sm btn-ghost" data-action="erase">Demander l\'effacement de mes données</button>'}
          <button class="btn btn-sm" data-action="logout">Se déconnecter</button>
        </section>

      </div>`;
  },

  async onClick(e) {
    const ub = e.target.closest('[data-unblock]');
    if (ub) { await Api.me.unblock(ub.dataset.unblock); UI.toast('Débloqué·e.'); return this.load(); }
    const a = e.target.closest('[data-action]');
    if (!a) return;
    switch (a.dataset.action) {
      case 'retry': return this.load();
      case 'reset-hidden': await Api.me.resetHidden(); UI.toast('Tous les contenus sont de nouveau visibles.'); return this.load();
      case 'logout': Api.auth.logout(); return App.route();
      case 'export': {
        a.disabled = true;
        try {
          const blob = await Api.me.exportData();
          const url = URL.createObjectURL(blob);
          const link = Object.assign(document.createElement('a'), { href: url, download: 'observatoire-mes-donnees.json' });
          document.body.appendChild(link); link.click(); link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 10e3);
          UI.toast('Tes données sont téléchargées.');
        } catch (err) { UI.toast(err.message); }
        a.disabled = false;
        return;
      }
      case 'erase': {
        const ok = await UI.confirm({
          title: 'Effacer mes données',
          text: 'Ton compte, tes étoiles, ton carnet du ciel, tes lettres, échos et remèdes seront supprimés définitivement. Ta demande sera traitée par l\'équipe sous 30 jours au plus. Tu peux revenir sur ta décision en écrivant à l\'équipe avant ce délai.',
          confirmLabel: 'Envoyer la demande',
        });
        if (ok) { await Api.me.requestErasure(); UI.toast('Ta demande est envoyée.'); this.load(); }
        return;
      }
    }
  },
};
