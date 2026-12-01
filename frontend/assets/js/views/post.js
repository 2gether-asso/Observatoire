// Module 2 — La Poste céleste.
window.PostView = {
  async mount(host) {
    this.host = host;
    host.addEventListener('click', (e) => this.onClick(e));
    await this.load();
  },
  refresh() { return this.load(); },

  async load() {
    const [threads, themes] = await Promise.all([Api.letters.threads(), Api.letters.themes()]);
    const { esc, icon, durationLabel } = UI;
    const current = threads.filter((t) => t.status !== 'closed');
    const closed = threads.filter((t) => t.status === 'closed');
    this.host.innerHTML = `
      <header class="page-head">
        <p class="eyebrow">${icon('letter')} La Poste céleste</p>
        <h1>Des lettres qui prennent leur temps</h1>
        <p class="lede">Une correspondance anonyme, au rythme lent du courrier. Chaque lettre voyage environ ${durationLabel(Api.settings().transitMs)} avant d'arriver. Personne n'attend de réponse immédiate.</p>
      </header>

      <section class="section">
        <h2 class="section-title">Tes correspondances</h2>
        ${current.length ? `<div class="stack">${current.map((t) => this.threadCard(t)).join('')}</div>`
          : UI.empty('Aucune correspondance pour l\'instant. Choisis un thème ci-dessous pour commencer.')}
      </section>

      <section class="section">
        <h2 class="section-title">Commencer une correspondance</h2>
        <p class="muted">Choisis un thème proposé par l'association. Tu recevras un nom de plume rien que pour cet échange.</p>
        <div class="theme-grid">
          ${themes.map((t) => `
            <button class="theme-card glass" data-theme="${esc(t.id)}" ${t.mine_waiting || t.mine_active ? 'disabled' : ''}>
              <span class="theme-title">${esc(t.label)}</span>
              <span class="theme-sub">${t.mine_waiting ? 'Tu es dans la file d\'attente' : t.mine_active ? 'Correspondance en cours' : esc(t.hint)}</span>
            </button>`).join('')}
        </div>
      </section>

      ${closed.length ? `
      <section class="section">
        <details class="closed-threads">
          <summary>Fils refermés (${closed.length})</summary>
          <div class="stack">${closed.map((t) => this.threadCard(t)).join('')}</div>
        </details>
      </section>` : ''}`;
  },

  threadCard(t) {
    const { esc, eta } = UI;
    let state, cls = '';
    if (t.status === 'waiting') { state = '<span class="pill pill-calm"><span class="pulse"></span>En attente d\'un·e correspondant·e…</span>'; cls = 'waiting'; }
    else if (t.status === 'closed') { state = '<span class="pill">Fil refermé doucement</span>'; cls = 'closed'; }
    else if (t.awaiting) { state = '<span class="pill pill-gold">Une lettre t\'attend</span>'; cls = 'awaiting'; }
    else if (t.incoming_eta) state = `<span class="pill pill-blue">Une lettre est en route · arrivée ${eta(t.incoming_eta)}</span>`;
    else if (t.outgoing_eta) state = `<span class="pill">Ta lettre voyage · arrivée ${eta(t.outgoing_eta)}</span>`;
    else if (t.last_from_me) state = '<span class="pill">Ta lettre est arrivée</span>';
    else state = '<span class="pill">À toi d\'écrire, à ton rythme</span>';

    const who = t.status === 'waiting'
      ? `Tu signes <em>${esc(t.my_alias)}</em>`
      : `Avec <em>${esc(t.their_alias)}</em> · tu signes <em>${esc(t.my_alias)}</em>`;
    return `
      <a class="thread-card glass ${cls}" href="#/poste/${t.id}">
        <span class="thread-theme">${esc(t.theme)}</span>
        <span class="thread-who">${who}</span>
        <span class="thread-state">${state}</span>
      </a>`;
  },

  async onClick(e) {
    const themeBtn = e.target.closest('[data-theme]');
    if (themeBtn && !themeBtn.disabled) {
      const label = themeBtn.querySelector('.theme-title').textContent;
      const ok = await UI.confirm({
        title: `« ${UI.esc(label)} »`,
        text: 'Tu recevras un nom de plume pour cet échange. Si personne n\'attend encore sur ce thème, tu entreras dans une file d\'attente calme : la correspondance commencera dès qu\'une autre personne le choisira.',
        confirmLabel: 'Choisir ce thème',
      });
      if (!ok) return;
      try {
        const res = await Api.letters.match(themeBtn.dataset.theme);
        if (res.matched) {
          UI.toast(`Une correspondance commence. Tu signes « ${res.thread.my_alias} ».`);
          location.hash = `#/poste/${res.thread.id}`;
        } else {
          UI.toast('Tu es dans la file d\'attente. La correspondance démarrera dès qu\'une personne choisira ce thème.');
          this.load();
        }
      } catch (err) { UI.toast(err.message); }
    }
    if (e.target.closest('[data-action="retry"]')) this.load();
  },
};

window.ThreadView = {
  async mount(host, id) {
    this.host = host;
    this.id = id;
    host.addEventListener('click', (e) => this.onClick(e));
    host.addEventListener('input', (e) => { if (e.target.id === 'letter-body') sessionStorage.setItem(this.draftKey(), e.target.value); });
    host.addEventListener('submit', (e) => this.onSubmit(e));
    await this.load();
  },
  refresh() { return this.load(); },
  draftKey() { return `draft-${this.id}`; },

  async load() {
    const t = await Api.letters.thread(this.id);
    this.thread = t;
    const { esc, icon, durationLabel } = UI;
    const draft = sessionStorage.getItem(this.draftKey()) || '';
    let footer = '';
    if (t.status === 'active') {
      footer = `
        <form class="composer glass" data-form="send">
          <label for="letter-body" class="eyebrow">Ta lettre à ${esc(t.their_alias)}</label>
          <textarea id="letter-body" class="serif paper" rows="7" maxlength="4000" placeholder="Prends ton temps. Il n'y a pas d'urgence ici…">${esc(draft)}</textarea>
          <div class="composer-foot">
            <span class="muted small">Elle mettra environ ${durationLabel(Api.settings().transitMs)} à arriver. Ton brouillon est gardé si tu pars.</span>
            <button class="btn btn-gold">${icon('letter')} Envoyer la lettre</button>
          </div>
          <p class="form-error" role="alert"></p>
        </form>`;
    } else if (t.status === 'waiting') {
      footer = `
        <div class="waiting-box glass">
          <span class="waiting-orbit" aria-hidden="true"><span></span></span>
          <p class="serif">Tu es dans la file d'attente.</p>
          <p class="muted">Dès qu'une personne choisira ce thème, la correspondance commencera ici. Tu n'as rien à faire, tu peux fermer la page.</p>
          <button class="btn btn-ghost btn-sm" data-action="leave">Quitter la file</button>
        </div>`;
    } else {
      footer = `<p class="closed-note">${t.closed_by_me ? 'Tu as refermé ce fil.' : 'Ce fil a été refermé avec douceur.'} Les lettres restent ici, en souvenir.</p>`;
    }

    this.host.innerHTML = `
      <a href="#/poste" class="back">${icon('back')} Toutes les correspondances</a>
      <header class="thread-head">
        <p class="eyebrow">${esc(t.theme)}</p>
        <h1>${t.their_alias ? `Avec ${esc(t.their_alias)}` : 'En attente…'}</h1>
        <p class="muted">Tu signes <em class="serif">${esc(t.my_alias)}</em>. Ton pseudo Discord n'est jamais montré.</p>
        ${t.status === 'active' ? `
          <div class="thread-tools">
            <button class="btn btn-sm btn-ghost" data-action="close">Clore doucement</button>
            <button class="btn btn-sm btn-ghost" data-action="block">Ne plus être mis·e en relation</button>
          </div>` : ''}
      </header>
      <div class="letters">
        ${t.letters.length ? t.letters.map((l) => this.letterHtml(l)).join('') : (t.status === 'active' ? '<p class="muted center">Aucune lettre encore. L\'un·e de vous deux peut commencer.</p>' : '')}
      </div>
      ${footer}`;
  },

  letterHtml(l) {
    const { esc, icon, eta, ago, deadline, progress, paragraphs } = UI;
    const closing = l.is_closing ? ' closing' : '';
    if (l.from_me) {
      const status = l.flagged
        ? '<span class="letter-flag">Mise de côté pour relecture — elle ne sera pas livrée pour l\'instant.</span>'
        : l.delivered ? `Arrivée ${ago(l.deliver_at)}` : `En transit · arrivée ${eta(l.deliver_at)}`;
      return `
        <article class="letter mine${closing}${l.delivered ? '' : ' in-transit'}">
          <header><span class="sig">Toi · ${esc(l.alias)}</span><span class="when">${status}</span></header>
          <div class="letter-body">${paragraphs(l.body)}</div>
          ${!l.delivered && !l.flagged ? progress(l.sent_at, l.deliver_at) : ''}
        </article>`;
    }
    if (!l.delivered) {
      return `
        <article class="letter sealed transit">
          <span class="envelope" aria-hidden="true">${icon('letter')}</span>
          <p class="serif">${esc(l.alias)} t'a écrit. La lettre est en chemin.</p>
          <p class="muted small">Arrivée estimée ${eta(l.deliver_at)} · dans ${deadline(l.deliver_at, 'quelques instants')}</p>
          ${progress(l.sent_at, l.deliver_at)}
        </article>`;
    }
    if (!l.read) {
      return `
        <article class="letter sealed arrived${closing}">
          <span class="envelope glow" aria-hidden="true">${icon('letter')}</span>
          <p class="serif">${l.is_closing ? `Un dernier mot de ${esc(l.alias)} est arrivé.` : `Une lettre de ${esc(l.alias)} est arrivée.`}</p>
          <button class="btn btn-gold" data-open="${l.id}">Ouvrir la lettre</button>
        </article>`;
    }
    return `
      <article class="letter theirs${closing}">
        <header><span class="sig">${esc(l.alias)}</span><span class="when">Arrivée ${ago(l.deliver_at)}</span></header>
        <div class="letter-body">${paragraphs(l.body)}</div>
        <footer><button class="link-btn" data-report="${l.id}">${icon('flag')} Signaler</button></footer>
      </article>`;
  },

  async onClick(e) {
    const t = e.target;
    const open = t.closest('[data-open]');
    if (open) {
      open.disabled = true;
      try {
        await Api.letters.open(this.id, open.dataset.open);
        await this.load();
        const el = this.host.querySelector(`[data-report="${open.dataset.open}"]`);
        if (el) { const art = el.closest('.letter'); art.classList.add('unfolding'); art.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        App.updateGlows();
      } catch (err) { UI.toast(err.message); open.disabled = false; }
      return;
    }
    const rep = t.closest('[data-report]');
    if (rep) return UI.reportModal('letter', rep.dataset.report, () => this.load());
    const action = t.closest('[data-action]');
    if (!action) return;
    const a = action.dataset.action;
    if (a === 'retry') return this.load();
    if (a === 'leave') {
      try { await Api.letters.leave(this.id); UI.toast('Tu as quitté la file d\'attente.'); location.hash = '#/poste'; } catch (err) { UI.toast(err.message); }
    }
    if (a === 'close') return this.closeModal();
    if (a === 'block') {
      const ok = await UI.confirm({
        title: 'Ne plus être mis·e en relation',
        text: `Le fil avec ${UI.esc(this.thread.their_alias)} sera refermé, et vous ne serez plus jamais apparié·es. Cette personne ne sera pas prévenue de ce choix précis.`,
        confirmLabel: 'Confirmer',
      });
      if (!ok) return;
      try { await Api.letters.block(this.id); UI.toast('C\'est fait. Tu peux retrouver ce choix dans ton profil.'); location.hash = '#/poste'; } catch (err) { UI.toast(err.message); }
    }
  },

  closeModal() {
    const presets = [
      'Merci pour ces mots partagés. Je referme ce fil avec douceur, je te souhaite de belles soirées.',
      'J\'ai besoin de faire une pause dans mes correspondances. Merci pour cet échange, prends soin de toi.',
      'Cet échange m\'a fait du bien. Je vais m\'arrêter là, avec le sourire. Merci.',
    ];
    UI.modal({
      title: 'Clore doucement',
      body: `
        <form class="form" data-close-form>
          <p class="modal-text">Un dernier mot sera envoyé à ${UI.esc(this.thread.their_alias)}, puis le fil sera refermé. Aucune explication n'est demandée.</p>
          <fieldset class="choice-list">
            <legend class="sr-only">Message de fin</legend>
            ${presets.map((p, i) => `<label class="choice serif"><input type="radio" name="preset" value="${i}" ${i === 0 ? 'checked' : ''}><span>${UI.esc(p)}</span></label>`).join('')}
            <label class="choice"><input type="radio" name="preset" value="custom"><span>Écrire mon propre mot</span></label>
          </fieldset>
          <div class="field custom-field" hidden><textarea class="serif" rows="3" maxlength="600" placeholder="Ton dernier mot…"></textarea></div>
          <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Garder le fil ouvert</button><button class="btn btn-gold">Envoyer et refermer</button></div>
        </form>`,
      onMount: (m, close) => {
        const form = m.querySelector('form');
        const custom = form.querySelector('.custom-field');
        form.addEventListener('change', () => { custom.hidden = form.preset.value !== 'custom'; });
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const v = form.preset.value;
          const message = v === 'custom' ? custom.querySelector('textarea').value : presets[+v];
          try {
            const res = await Api.letters.close(this.id, message);
            close();
            if (res.flagged) UI.helpModal(res.help); else UI.toast('Le fil est refermé. Ton dernier mot est en route.');
            this.load();
          } catch (err) { UI.toast(err.message); }
        });
      },
    });
  },

  async onSubmit(e) {
    const form = e.target.closest('[data-form="send"]');
    if (!form) return;
    e.preventDefault();
    const ta = form.querySelector('textarea');
    const btn = form.querySelector('.btn-gold');
    btn.disabled = true;
    try {
      const res = await Api.letters.send(this.id, ta.value);
      sessionStorage.removeItem(this.draftKey());
      if (res.flagged) UI.helpModal(res.help);
      else { UI.flyEnvelope(btn); UI.toast(`Ta lettre s'envole. Arrivée prévue ${UI.eta(res.deliver_at)}.`); }
      await this.load();
    } catch (err) {
      form.querySelector('.form-error').textContent = err.message;
      btn.disabled = false;
    }
  },
};
