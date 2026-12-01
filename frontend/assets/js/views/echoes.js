// Module 4 — Le Mur des Échos.
window.EchoesView = {
  async mount(host) {
    this.host = host;
    host.addEventListener('click', (e) => this.onClick(e));
    await this.load();
  },
  refresh() { return this.load(); },

  async load() {
    const qs = await Api.echoes.questions();
    const { esc, icon, ago } = UI;
    this.host.innerHTML = `
      <header class="page-head">
        <p class="eyebrow">${icon('echo')} Le Mur des Échos</p>
        <h1>Des questions qui résonnent</h1>
        <p class="lede">Des questions ouvertes, des réponses anonymes. Pas de likes, pas de classement, pas de débat : juste des échos.</p>
        <button class="btn btn-gold" data-action="ask">${icon('plus')} Poser une question</button>
      </header>
      <section class="section">
        ${qs.length ? `<div class="echo-list">${qs.map((q) => `
          ${q.status === 'approved' ? `<a class="echo-q glass" href="#/echos/${q.id}">` : '<div class="echo-q glass pending">'}
            <span class="echo-q-text">${esc(q.question)}</span>
            <span class="echo-q-meta">${q.status === 'approved'
              ? `${q.answers_count ? `${q.answers_count} écho${q.answers_count > 1 ? 's' : ''}` : 'Pas encore d\'écho — la première voix ?'} · ${ago(q.created_at)}`
              : q.status === 'pending' ? '<span class="pill pill-calm">Ta question est en relecture</span>' : '<span class="pill">Mise de côté par l\'équipe</span>'}</span>
          ${q.status === 'approved' ? '</a>' : '</div>'}`).join('')}</div>`
          : UI.empty('Le mur est encore silencieux.')}
      </section>`;
  },

  onClick(e) {
    if (e.target.closest('[data-action="ask"]')) return this.askModal();
    if (e.target.closest('[data-action="retry"]')) return this.load();
  },

  askModal() {
    UI.modal({
      title: 'Poser une question',
      body: `
        <form class="form">
          <div class="field">
            <label for="q-text">Une question ouverte, douce ou intime</label>
            <textarea id="q-text" class="serif" rows="3" maxlength="200" placeholder="Qu'est-ce qui t'a fait sourire aujourd'hui ?"></textarea>
            <span class="counter"></span>
          </div>
          <p class="form-note">Elle sera relue par l'équipe avant d'apparaître sur le mur, sans ton pseudo.</p>
          <p class="form-error" role="alert"></p>
          <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Annuler</button><button class="btn btn-gold">Proposer la question</button></div>
        </form>`,
      onMount: (m, close) => {
        const form = m.querySelector('form');
        UI.bindCounter(form.querySelector('textarea'), form.querySelector('.counter'));
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            const res = await Api.echoes.postQuestion(form.querySelector('textarea').value);
            close();
            if (res.flagged) UI.helpModal(res.help); else UI.toast('Merci ! Ta question apparaîtra après une petite relecture.');
            this.load();
          } catch (err) { form.querySelector('.form-error').textContent = err.message; }
        });
      },
    });
  },
};

window.QuestionView = {
  async mount(host, id) {
    this.host = host;
    this.id = id;
    host.addEventListener('click', (e) => this.onClick(e));
    host.addEventListener('submit', (e) => this.onSubmit(e));
    await this.load();
  },
  refresh() { return this.load(); },

  async load() {
    const q = await Api.echoes.question(this.id);
    const { esc, icon } = UI;
    const mineCount = q.answers.filter((a) => a.is_mine).length;
    this.host.innerHTML = `
      <a href="#/echos" class="back">${icon('back')} Le Mur des Échos</a>
      <header class="question-head">
        <h1 class="question-big">${esc(q.question)}</h1>
      </header>
      <section class="answer-grid">
        ${q.answers.length ? q.answers.map((a) => this.answerHtml(a)).join('') : '<p class="muted">Pas encore d\'écho. Ta voix peut être la première.</p>'}
      </section>
      ${q.status === 'approved' ? `
      <form class="composer glass" data-form="answer">
        <label for="answer-body" class="eyebrow">${mineCount ? 'Déposer une autre carte' : 'Déposer ma carte'}</label>
        <textarea id="answer-body" class="serif" rows="3" maxlength="600" placeholder="Quelques mots, à ta façon…"></textarea>
        <div class="composer-foot"><span class="counter"></span><button class="btn btn-gold">Déposer ma carte</button></div>
        <p class="form-error" role="alert"></p>
      </form>` : ''}`;
    const ta = this.host.querySelector('#answer-body');
    if (ta) UI.bindCounter(ta, this.host.querySelector('.composer .counter'));
  },

  answerHtml(a) {
    const { esc, icon, ago } = UI;
    let foot;
    if (a.is_mine) {
      const n = a.comfort_count || 0;
      foot = a.status !== 'approved'
        ? '<span class="pill">Mise de côté pour relecture</span>'
        : `<p class="comfort-private">${icon('spark')} ${n ? `${n} personne${n > 1 ? 's ont' : ' a'} été touchée${n > 1 ? 's' : ''} par ce mot` : 'Les signes de réconfort apparaîtront ici'}<span class="hint">visible par toi seul·e</span></p>`;
    } else {
      foot = `
        <button class="comfort-btn ${a.comforted_by_me ? 'sent' : ''}" data-comfort="${a.id}" ${a.comforted_by_me ? 'disabled' : ''}>
          ${icon('heart')}<span>${a.comforted_by_me ? 'Signe envoyé' : 'Ce mot m\'a touché'}</span>
        </button>
        <button class="link-btn" data-report="${a.id}" aria-label="Signaler cette réponse">${icon('flag')}</button>`;
    }
    return `
      <article class="answer-card ${a.is_mine ? 'mine' : ''}">
        <p class="answer-text">${esc(a.answer)}</p>
        <div class="answer-meta"><span>${a.is_mine ? 'Toi · ' : ''}${esc(a.alias)} · ${ago(a.created_at)}</span></div>
        <div class="answer-foot">${foot}</div>
      </article>`;
  },

  async onClick(e) {
    const c = e.target.closest('[data-comfort]');
    if (c && !c.disabled) {
      c.disabled = true;
      try {
        await Api.echoes.comfort(c.dataset.comfort);
        c.classList.add('sent', 'just-sent');
        UI.sparkle(c.querySelector('.icon'));
        c.querySelector('span').textContent = 'Signe envoyé';
      } catch (err) { UI.toast(err.message); c.disabled = false; }
      return;
    }
    const r = e.target.closest('[data-report]');
    if (r) return UI.reportModal('answer', r.dataset.report, () => this.load());
    if (e.target.closest('[data-action="retry"]')) this.load();
  },

  async onSubmit(e) {
    const form = e.target.closest('[data-form="answer"]');
    if (!form) return;
    e.preventDefault();
    try {
      const res = await Api.echoes.postAnswer(this.id, form.querySelector('textarea').value);
      if (res.flagged) UI.helpModal(res.help); else UI.toast('Ta carte est déposée sur le mur.');
      await this.load();
    } catch (err) { form.querySelector('.form-error').textContent = err.message; }
  },
};
