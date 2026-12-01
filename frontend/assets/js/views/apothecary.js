// Module 5 — L'Apothicairerie poétique.
window.ApothecaryView = {
  async mount(host) {
    this.host = host;
    this.need = null;
    this.current = null;
    host.addEventListener('click', (e) => this.onClick(e));
    this.render();
  },

  render() {
    const { esc, icon } = UI;
    this.host.innerHTML = `
      <header class="page-head">
        <p class="eyebrow">${icon('flask')} L'Apothicairerie poétique</p>
        <h1>Un remède écrit par quelqu'un d'autre</h1>
        <p class="lede">Choisis ce dont tu as besoin, et tire une carte préparée par un·e autre membre : un morceau, un film, une recette, un petit exercice ou une pensée.</p>
      </header>
      <section class="section">
        <h2 class="section-title">De quoi as-tu besoin, là, maintenant ?</h2>
        <div class="jar-grid">
          ${REF.NEEDS.map((n) => `
            <button class="jar ${this.need === n.key ? 'selected' : ''}" data-need="${n.key}" style="--c:${n.color}" aria-pressed="${this.need === n.key}">
              <svg class="jar-svg" viewBox="0 0 64 80" aria-hidden="true">
                <path class="jar-liquid" d="M14.5 50h35l2.6 5.2A12 12 0 0 1 41.4 72H22.6a12 12 0 0 1-10.7-16.8z"/>
                <path class="jar-glass" d="M24 6h16M26.5 6v17L11.6 53a14 14 0 0 0 12.5 21h15.8a14 14 0 0 0 12.5-21L37.5 23V6"/>
                <circle class="jar-bubble" cx="28" cy="60" r="1.6"/><circle class="jar-bubble b2" cx="36" cy="64" r="1.1"/>
              </svg>
              <span class="jar-label">${esc(n.label)}</span>
              <span class="jar-hint">${esc(n.hint)}</span>
            </button>`).join('')}
        </div>
      </section>
      <section class="draw-zone" aria-live="polite">${this.need ? '' : '<p class="muted center">Choisis un flacon pour tirer une carte.</p>'}</section>
      <section class="section contribute glass">
        <div>
          <h2 class="section-title">Composer une ordonnance</h2>
          <p class="muted">Un jour, ton remède aidera quelqu'un qui traverse la même chose que toi.</p>
        </div>
        <button class="btn" data-action="compose">${icon('plus')} Écrire un remède</button>
      </section>`;
  },

  async draw() {
    const zone = this.host.querySelector('.draw-zone');
    const { esc, icon } = UI;
    let card = zone.querySelector('.draw-card');
    if (!card) {
      zone.innerHTML = `
        <div class="draw-card">
          <div class="draw-inner">
            <div class="draw-face draw-back" aria-hidden="true"><span>${icon('star')}</span></div>
            <div class="draw-face draw-front"></div>
          </div>
        </div>
        <div class="draw-actions" hidden>
          <button class="btn" data-action="again">Tirer une autre carte</button>
          <button class="btn btn-ghost btn-sm" data-action="report-remedy">${icon('flag')} Signaler</button>
        </div>`;
      card = zone.querySelector('.draw-card');
    }
    card.classList.remove('revealed');
    zone.querySelector('.draw-actions').hidden = true;
    const wait = new Promise((r) => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650));
    try {
      const [r] = await Promise.all([Api.apothecary.draw(this.need, this.current && this.current.id), wait]);
      this.current = r;
      const need = REF.NEEDS.find((n) => n.key === r.need_tag);
      const cat = REF.CATEGORIES.find((c) => c.key === r.category);
      card.style.setProperty('--c', need.color);
      card.querySelector('.draw-front').innerHTML = `
        <span class="remedy-cat">${esc(cat.label)}</span>
        <h3 class="remedy-title">${esc(r.title)}</h3>
        <p class="remedy-body">${esc(r.body)}</p>
        ${r.link ? `<a class="btn btn-sm" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${icon('link')} Écouter / voir</a>` : ''}
        <span class="remedy-sig">Ordonnance de ${esc(r.alias)}</span>`;
      requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('revealed')));
      setTimeout(() => UI.sparkle(card, { n: 6, color: need.color }), 700);
      zone.querySelector('.draw-actions').hidden = false;
      if (card.getBoundingClientRect().bottom > innerHeight) card.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    } catch (err) {
      this.current = null;
      zone.innerHTML = `<div class="state-empty"><p>${esc(err.message)}</p><button class="btn btn-sm" data-action="compose">Déposer un remède</button></div>`;
    }
  },

  onClick(e) {
    const jar = e.target.closest('[data-need]');
    if (jar) {
      this.need = jar.dataset.need;
      this.current = null;
      this.host.querySelectorAll('[data-need]').forEach((j) => { const on = j === jar; j.classList.toggle('selected', on); j.setAttribute('aria-pressed', on); });
      this.draw();
      return;
    }
    const a = e.target.closest('[data-action]');
    if (!a) return;
    if (a.dataset.action === 'again') this.draw();
    if (a.dataset.action === 'compose') this.composeModal();
    if (a.dataset.action === 'report-remedy' && this.current) UI.reportModal('remedy', this.current.id, () => this.draw());
  },

  composeModal() {
    const { esc } = UI;
    UI.modal({
      title: 'Composer une ordonnance',
      body: `
        <form class="form">
          <fieldset class="field"><legend>Pour quel besoin ?</legend>
            <div class="chips">${REF.NEEDS.map((n, i) => `<label class="chip" style="--c:${n.color}"><input type="radio" name="need" value="${n.key}" ${(this.need ? n.key === this.need : i === 0) ? 'checked' : ''}><span>${esc(n.label)}</span></label>`).join('')}</div>
          </fieldset>
          <fieldset class="field"><legend>Quel genre de remède ?</legend>
            <div class="chips">${REF.CATEGORIES.map((c, i) => `<label class="chip"><input type="radio" name="category" value="${c.key}" ${i === 0 ? 'checked' : ''}><span>${esc(c.label)}</span></label>`).join('')}</div>
          </fieldset>
          <div class="field"><label for="rem-title">Titre</label><input id="rem-title" maxlength="80" placeholder="Ex. Gymnopédie n°1 — Erik Satie"></div>
          <div class="field"><label for="rem-body">Ton ordonnance</label><textarea id="rem-body" class="serif" rows="4" maxlength="600" placeholder="Comment le prendre, pourquoi il fait du bien…"></textarea><span class="counter"></span></div>
          <div class="field"><label for="rem-link">Lien <span class="hint">(facultatif)</span></label><input id="rem-link" type="url" placeholder="https://"></div>
          <p class="form-note">Ton remède sera relu par l'équipe avant de rejoindre les flacons. Il sera signé d'un nom d'herboriste anonyme.</p>
          <p class="form-error" role="alert"></p>
          <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Annuler</button><button class="btn btn-gold">Déposer le remède</button></div>
        </form>`,
      onMount: (m, close) => {
        const form = m.querySelector('form');
        UI.bindCounter(form.querySelector('#rem-body'), form.querySelector('.counter'));
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            const res = await Api.apothecary.postRemedy({
              need_tag: form.need.value, category: form.category.value,
              title: form.querySelector('#rem-title').value, body: form.querySelector('#rem-body').value, link: form.querySelector('#rem-link').value.trim(),
            });
            close();
            if (res.flagged) UI.helpModal(res.help); else UI.toast('Merci pour ce remède. Il rejoindra les flacons après relecture.');
          } catch (err) { form.querySelector('.form-error').textContent = err.message; }
        });
      },
    });
  },
};
