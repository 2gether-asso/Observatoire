// Mini back-office de modération (endpoints protégés côté API).
// La levée d'anonymat est réservée aux admins, exige un motif, et chaque levée est inscrite au journal,
// consultable par toute l'équipe. L'identité révélée n'est affichée que dans la fenêtre, jamais conservée dans la page.
window.ModerationView = {
  async mount(host) {
    this.host = host;
    this.tab = this.tab || 'items';
    host.addEventListener('click', (e) => this.onClick(e));
    await this.load();
  },
  refresh() { return this.load(); },

  typeLabel: { star: 'Étoile', letter: 'Lettre', question: 'Question', answer: 'Écho', remedy: 'Remède' },

  async load() {
    const isAdmin = Api.auth.session().role_tier === 'admin';
    const [{ items, reports }, log, erasures] = await Promise.all([
      Api.mod.queue(), Api.mod.auditLog(), isAdmin ? Api.admin.erasures() : Promise.resolve([]),
    ]);
    const { esc, icon, ago, dateLong } = UI;
    const statusPill = (s) => (s === 'flagged' ? '<span class="pill pill-lav">Quarantaine · filtre sensible</span>' : s === 'pending' ? '<span class="pill pill-calm">À relire</span>' : `<span class="pill">${esc(s)}</span>`);
    const revealBtn = (type, id) => (isAdmin
      ? `<button class="btn btn-sm btn-reveal" data-reveal-type="${type}" data-reveal-id="${id}">${icon('eye')} Lever l'anonymat</button>`
      : '');

    const tabs = [
      ['items', 'Contenus à traiter', items.length],
      ['reports', 'Signalements', reports.length],
      ['audit', 'Journal', log.length],
      ...(isAdmin ? [['erasures', 'Effacements RGPD', erasures.length]] : []),
    ];

    let body;
    if (this.tab === 'items') {
      body = items.length ? items.map((i) => `
        <article class="mod-card glass ${i.status}">
          <header><strong>${this.typeLabel[i.type]}</strong>${statusPill(i.status)}<span class="muted small">${ago(i.created_at)} · réf. ${esc(i.author_ref)}</span></header>
          <p class="serif">${esc(i.text)}</p>
          <div class="row-actions">
            <button class="btn btn-sm" data-decide="approve" data-type="${i.type}" data-id="${i.id}">Approuver</button>
            <button class="btn btn-sm btn-ghost" data-decide="hide" data-type="${i.type}" data-id="${i.id}">Masquer</button>
            ${revealBtn(i.type, i.id)}
          </div>
        </article>`).join('') : UI.empty('Rien à traiter. Le ciel est calme.');
    } else if (this.tab === 'reports') {
      body = reports.length ? reports.map((r) => `
        <article class="mod-card glass">
          <header><strong>${this.typeLabel[r.target_type]}</strong><span class="pill">${esc(r.reason)}</span><span class="muted small">${ago(r.created_at)} · auteur réf. ${esc(r.author_ref || '—')}</span></header>
          <p class="serif">${esc(r.excerpt)}</p>
          ${r.details ? `<p class="muted small">Précisions : ${esc(r.details)}</p>` : ''}
          <div class="row-actions">
            <button class="btn btn-sm" data-resolve="${r.id}" data-hide="1">Masquer le contenu</button>
            <button class="btn btn-sm btn-ghost" data-resolve="${r.id}">Classer sans suite</button>
            ${revealBtn(r.target_type, r.target_id)}
          </div>
        </article>`).join('') : UI.empty('Aucun signalement en attente.');
    } else if (this.tab === 'erasures' && isAdmin) {
      body = erasures.length ? erasures.map((r) => {
        const days = Math.ceil((r.deadline_at - Date.now()) / 86400e3);
        return `
        <article class="mod-card glass">
          <header><strong>@${esc(r.discord_username)}</strong>
            <span class="pill ${days <= 7 ? 'pill-lav' : 'pill-calm'}">${days > 0 ? `${days} j restants` : 'Délai dépassé'}</span>
            <span class="muted small">demandé le ${dateLong(r.erasure_requested_at)} · à traiter avant le ${dateLong(r.deadline_at)}</span></header>
          <p class="muted small">L'effacement supprime définitivement le compte et tous ses contenus (étoiles, carnet, lettres, échos, remèdes). Il est inscrit au journal.</p>
          <div class="row-actions">
            <button class="btn btn-sm btn-reveal" data-erase="${esc(r.user_ref)}" data-name="${esc(r.discord_username)}">Effacer le compte</button>
            <button class="btn btn-sm btn-ghost" data-cancel-erasure="${esc(r.user_ref)}">La personne a annulé sa demande</button>
          </div>
        </article>`;
      }).join('') : UI.empty('Aucune demande d\'effacement en attente.');
    } else {
      const actionLabel = { reveal: 'a levé l\'anonymat de', ban: 'a suspendu l\'accès de', unban: 'a rétabli l\'accès de', erase: 'a effacé le compte de' };
      body = log.length ? `<ul class="audit-list">${log.map((a) => `
        <li class="audit-row glass">
          <span class="audit-icon ${a.action}">${icon(a.action === 'reveal' ? 'eye' : 'shield')}</span>
          <div>
            <p><strong>${esc(a.actor)}</strong> ${actionLabel[a.action]} <strong>${esc(a.discord_username)}</strong>${a.target_label ? ` <span class="muted">(à propos d'${a.target_label})</span>` : ''}</p>
            <p class="muted small">Motif : « ${esc(a.reason)} » · ${ago(a.created_at)}</p>
          </div>
        </li>`).join('')}</ul>` : UI.empty('Le journal est vide pour l\'instant.');
    }

    this.host.innerHTML = `
      <a href="#/profil" class="back">${icon('back')} Profil</a>
      <header class="page-head">
        <p class="eyebrow">${icon('shield')} Modération</p>
        <h1>Prendre soin du ciel</h1>
        <p class="lede">Les références internes ne sont visibles qu'ici, par l'équipe. ${isAdmin
          ? 'En tant qu\'admin, tu peux lever l\'anonymat d\'un contenu quand la sécurité d\'un membre ou une sanction l\'exige : chaque levée est journalisée et visible par toute l\'équipe.'
          : 'La levée d\'anonymat est réservée aux administrateur·rices ; tu peux consulter le journal des levées.'}</p>
      </header>
      <div class="tabs" role="tablist">
        ${tabs.map(([k, l, n]) => `<button role="tab" class="tab ${this.tab === k ? 'active' : ''}" data-tab="${k}" aria-selected="${this.tab === k}">${l} <span class="tab-n">${n}</span></button>`).join('')}
      </div>
      <section class="stack">${body}</section>`;
  },

  // Toute erreur de l'API (droits, limite de requêtes, contenu déjà traité…) s'affiche en message, jamais en exception.
  onClick(e) {
    this.handleClick(e).catch((err) => { UI.toast(err.message); this.load().catch(() => {}); });
  },

  async handleClick(e) {
    const tab = e.target.closest('[data-tab]');
    if (tab) { this.tab = tab.dataset.tab; return this.load(); }
    const rv = e.target.closest('[data-reveal-type]');
    if (rv) return this.revealModal(rv.dataset.revealType, rv.dataset.revealId);
    const d = e.target.closest('[data-decide]');
    if (d) {
      await Api.mod.decide(d.dataset.type, d.dataset.id, d.dataset.decide);
      UI.toast(d.dataset.decide === 'approve' ? 'Contenu approuvé.' : 'Contenu masqué.');
      return this.load();
    }
    const er = e.target.closest('[data-erase]');
    if (er) {
      const ok = await UI.confirm({
        title: 'Effacer ce compte ?',
        text: `Le compte de @${UI.esc(er.dataset.name)} et tous ses contenus seront supprimés définitivement. Cette action ne peut pas être annulée.`,
        confirmLabel: 'Effacer définitivement',
      });
      if (!ok) return;
      try { await Api.admin.erase(er.dataset.erase); UI.toast('Compte effacé. L\'action est inscrite au journal.'); } catch (err) { UI.toast(err.message); }
      return this.load();
    }
    const ce = e.target.closest('[data-cancel-erasure]');
    if (ce) {
      try { await Api.admin.cancelErasure(ce.dataset.cancelErasure); UI.toast('Demande annulée.'); } catch (err) { UI.toast(err.message); }
      return this.load();
    }
    const r = e.target.closest('[data-resolve]');
    if (r) { await Api.mod.resolveReport(r.dataset.resolve, !!r.dataset.hide); UI.toast('Signalement traité.'); return this.load(); }
    if (e.target.closest('[data-action="retry"]')) this.load();
  },

  // Étape 1 : motif + confirmation. Étape 2 : fiche d'identité.
  revealModal(type, id) {
    const { icon } = UI;
    const reasons = [
      'Contenu en quarantaine : risque pour la sécurité de la personne, besoin de la contacter.',
      'Propos graves signalés : identification nécessaire pour une sanction.',
      'Signalements répétés visant le même compte.',
    ];
    UI.modal({
      title: 'Lever l\'anonymat',
      className: 'modal-reveal',
      body: `
        <form class="form" data-reveal-form>
          <div class="reveal-warning">
            ${icon('shield')}
            <p>L'anonymat est la promesse faite aux membres. Ne le lève que si c'est <strong>nécessaire</strong> pour protéger quelqu'un ou appliquer une sanction.
            Ton nom, la date et ton motif seront inscrits au <strong>journal</strong>, visible par toute l'équipe.</p>
          </div>
          <fieldset class="choice-list">
            <legend class="field-legend">Motif</legend>
            ${reasons.map((r, i) => `<label class="choice"><input type="radio" name="preset" value="${i}"><span>${UI.esc(r)}</span></label>`).join('')}
          </fieldset>
          <div class="field">
            <label for="reveal-reason">Précise le contexte</label>
            <textarea id="reveal-reason" rows="3" maxlength="500" placeholder="Pourquoi cette levée est-elle nécessaire ?"></textarea>
          </div>
          <label class="choice confirm-choice"><input type="checkbox" name="confirm"><span>Je confirme que cette levée est nécessaire et proportionnée.</span></label>
          <p class="form-error" role="alert"></p>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-close>Annuler</button>
            <button class="btn btn-reveal" disabled>${icon('eye')} Révéler l'identité</button>
          </div>
        </form>`,
      onMount: (m, close) => {
        const form = m.querySelector('form');
        const ta = form.querySelector('textarea');
        const submit = form.querySelector('.btn-reveal');
        const sync = () => { submit.disabled = !form.confirm.checked; };
        form.addEventListener('change', (e) => {
          if (e.target.name === 'preset' && !ta.value.trim()) ta.value = reasons[+e.target.value];
          sync();
        });
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          submit.disabled = true;
          try {
            const who = await Api.mod.reveal({ target_type: type, target_id: id, reason: ta.value });
            this.renderIdentity(m, close, who);
            this.load(); // met à jour le compteur du journal
          } catch (err) { form.querySelector('.form-error').textContent = err.message; sync(); }
        });
      },
    });
  },

  renderIdentity(modalEl, close, who) {
    const { esc, icon, ago, dateLong } = UI;
    const body = modalEl.querySelector('.modal-body');
    modalEl.querySelector('.modal-title').textContent = 'Identité de l\'auteur·rice';
    body.innerHTML = `
      <div class="identity-card">
        <div class="identity-main">
          <span class="identity-avatar" aria-hidden="true">${esc(who.discord_username.slice(0, 1).toUpperCase())}</span>
          <div>
            <p class="identity-name">@${esc(who.discord_username)}</p>
            <p class="identity-id"><code>${esc(who.discord_id)}</code>
              <button class="link-btn" data-copy="${esc(who.discord_id)}">${icon('copy')} Copier l'ID</button></p>
          </div>
          ${who.is_banned ? '<span class="pill pill-lav">Accès suspendu</span>' : ''}
        </div>
        <dl class="identity-facts">
          <div><dt>Membre depuis</dt><dd>${dateLong(who.member_since)}</dd></div>
          <div><dt>Dernière visite</dt><dd>${ago(who.last_seen_at)}</dd></div>
          <div><dt>Contenus publiés</dt><dd>${who.stats.contents}</dd></div>
          <div><dt>Mis en quarantaine</dt><dd>${who.stats.flagged}</dd></div>
          <div><dt>Masqués</dt><dd>${who.stats.hidden}</dd></div>
          <div><dt>Signalements reçus</dt><dd>${who.stats.reports_against}</dd></div>
        </dl>
        ${who.stats.previous_reveals > 0 ? `<p class="muted small">L'anonymat de ce compte a déjà été levé ${who.stats.previous_reveals} fois.</p>` : ''}
        ${who.recent.length ? `
          <details class="identity-recent">
            <summary>Derniers contenus (${who.recent.length})</summary>
            <ul>${who.recent.map((c) => `<li><span class="muted small">${this.typeLabel[c.type]} · ${c.status} · ${ago(c.created_at)}</span><span class="serif">${esc(c.text.slice(0, 140))}${c.text.length > 140 ? '…' : ''}</span></li>`).join('')}</ul>
          </details>` : ''}
        ${who.is_banned && who.ban_reason ? `<p class="muted small">Motif de suspension : « ${esc(who.ban_reason)} »</p>` : ''}
      </div>
      <div class="modal-actions">
        <a class="btn btn-sm" href="https://discord.com/users/${esc(who.discord_id)}" target="_blank" rel="noopener noreferrer">${icon('discord')} Ouvrir dans Discord</a>
        ${who.is_banned
          ? `<button class="btn btn-sm" data-unban>Rétablir l'accès</button>`
          : `<button class="btn btn-sm btn-ghost" data-ban>Suspendre l'accès</button>`}
        <button class="btn btn-gold btn-sm" data-close>Fermer</button>
      </div>
      <p class="muted small reveal-foot">Cette identité n'est pas conservée dans la page : elle disparaît à la fermeture de cette fenêtre.</p>`;

    body.querySelector('[data-copy]').addEventListener('click', async (e) => {
      try { await navigator.clipboard.writeText(e.currentTarget.dataset.copy); UI.toast('ID Discord copié.'); } catch { UI.toast('Copie impossible : sélectionne l\'ID à la main.'); }
    });
    const ban = body.querySelector('[data-ban]');
    if (ban) {
      ban.addEventListener('click', () => {
        ban.closest('.modal-actions').insertAdjacentHTML('beforebegin', `
          <form class="form ban-form">
            <div class="field"><label for="ban-reason">Raison de la suspension</label><input id="ban-reason" maxlength="200" placeholder="Ex. propos haineux répétés"></div>
            <p class="form-error" role="alert"></p>
            <div class="row-actions"><button class="btn btn-sm btn-reveal">Confirmer la suspension</button></div>
          </form>`);
        ban.remove();
        const f = body.querySelector('.ban-form');
        f.querySelector('input').focus();
        f.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          try {
            await Api.mod.setBan(who.user_ref, true, f.querySelector('input').value);
            UI.toast(`Accès de @${who.discord_username} suspendu.`);
            close(); this.load();
          } catch (err) { f.querySelector('.form-error').textContent = err.message; }
        });
      });
    }
    const unban = body.querySelector('[data-unban]');
    if (unban) unban.addEventListener('click', async () => {
      await Api.mod.setBan(who.user_ref, false);
      UI.toast(`Accès de @${who.discord_username} rétabli.`);
      close(); this.load();
    });
  },
};
