// Module 1 — L'Observatoire & la Météo intérieure.
window.SkyView = {
  async mount(host) {
    this.host = host;
    this.placing = null;
    host.classList.add('sky-view');
    host.addEventListener('click', (e) => this.onClick(e));
    this.onKey = (e) => { if (e.key === 'Escape') { this.closeBubble(); if (this.placing) this.cancelPlacing(); } };
    document.addEventListener('keydown', this.onKey);
    await this.load();
  },

  destroy() { document.removeEventListener('keydown', this.onKey); },
  refresh() { return this.load(); },

  async load() {
    const data = await Api.sky.get();
    this.data = data;
    App.setTint(data.weather.dominant);
    Ambient.setSky(data.weather.total, data.members_total);
    const captions = {
      calme: 'Le ciel est calme ce soir. Chaque étoile allumée le réveille un peu.',
      eveil: 'Le ciel s\'éveille : des constellations commencent à se dessiner.',
      vivant: 'Le ciel s\'anime : des étoiles filantes passent, une poussière d\'or flotte.',
      aurore: 'Le ciel est plein ce soir : des aurores boréales dansent au-dessus de nous.',
    };
    const { icon, deadline } = UI;
    this.host.innerHTML = `
      ${this.weatherHtml(data.weather)}
      <div class="sky ${this.placing ? 'placing' : ''}" aria-label="Le ciel des dernières 24 heures">
        <div class="sky-halo" aria-hidden="true"></div>
        <svg class="constellations" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>
        ${data.stars.map((s) => this.starHtml(s)).join('')}
        <div class="placing-hint glass" role="status">
          <span>Touche le ciel là où tu veux déposer ton étoile.</span>
          <button class="btn btn-sm btn-ghost" data-action="cancel-placing">Annuler</button>
        </div>
      </div>
      <div class="sky-footer">
        ${data.my_star
          ? `<p class="my-star-note">${icon('star')} Ton étoile brille encore · elle s'éteindra doucement dans ${deadline(data.my_star.expires_at)}</p>`
          : `<button class="btn btn-gold btn-lg" data-action="light">${icon('spark')} Allumer mon étoile</button>`}
        <span class="carnet-links">
          ${data.my_star ? `<button class="carnet-link" data-action="note">${icon('plus')} Noter mon humeur dans mon carnet</button>` : ''}
          <a class="carnet-link" href="#/carnet">${icon('book')} Mon carnet du ciel</a>
        </span>
        <p class="sky-caption"><span class="sky-mood">${captions[Ambient.level()]}</span>${data.stars.length ? '<br>Touche une étoile pour lire la pensée qu\'elle porte.' : ''}</p>
      </div>`;
    this.drawConstellations();
  },

  // Relie doucement les étoiles voisines ; plus le ciel est vivant, plus il y a de traits.
  drawConstellations() {
    const svg = this.host.querySelector('.constellations');
    const sky = this.host.querySelector('.sky');
    const stars = this.data.stars;
    const level = Ambient.level();
    if (!svg || level === 'calme' || stars.length < 4) return;
    const W = sky.clientWidth, H = sky.clientHeight;
    const max = Math.min(stars.length - 1, { eveil: 6, vivant: 12, aurore: 18 }[level]);
    const edges = [];
    stars.forEach((a, i) => stars.forEach((b, j) => {
      if (j <= i) return;
      const d = Math.hypot(((a.pos_x - b.pos_x) / 100) * W, ((a.pos_y - b.pos_y) / 100) * H);
      if (d < Math.min(170, W * 0.22)) edges.push({ a, b, d });
    }));
    edges.sort((x, y) => x.d - y.d);
    const degree = {};
    const chosen = [];
    for (const e of edges) {
      if (chosen.length >= max) break;
      if ((degree[e.a.id] || 0) >= 2 || (degree[e.b.id] || 0) >= 2) continue;
      degree[e.a.id] = (degree[e.a.id] || 0) + 1;
      degree[e.b.id] = (degree[e.b.id] || 0) + 1;
      chosen.push(e);
    }
    svg.innerHTML = chosen.map((e, i) => `<line x1="${e.a.pos_x}" y1="${e.a.pos_y}" x2="${e.b.pos_x}" y2="${e.b.pos_y}" pathLength="1" vector-effect="non-scaling-stroke" style="--i:${i}"/>`).join('');
  },

  weatherHtml(w) {
    if (!w.total) {
      return `<div class="weather glass"><p class="weather-text"><span class="eyebrow">Météo du ciel · 24 h</span>Le ciel est encore vide ce soir. Tu peux y allumer la première étoile.</p></div>`;
    }
    const parts = w.parts.map((p) => ({ ...p, m: UI.moodOf(p.mood) }));
    const words = parts.map((p, i) => (i === 0 ? `<strong>${p.pct} % ${p.m.label}</strong>` : `${p.pct} % ${p.m.label}`));
    const sentence = words.length > 1 ? `${words.slice(0, -1).join(', ')} et ${words[words.length - 1]}` : words[0];
    return `
      <div class="weather glass">
        <p class="weather-text"><span class="eyebrow">Météo du ciel · 24 h</span>Aujourd'hui, le ciel est à ${sentence}.</p>
        <div class="weather-bar" role="img" aria-label="Répartition des humeurs : ${parts.map((p) => `${p.pct} % ${p.m.label}`).join(', ')}">
          ${parts.map((p) => `<span style="flex:${p.pct};--c:${p.m.color}" title="${p.pct} % ${p.m.label}"></span>`).join('')}
        </div>
      </div>`;
  },

  starHtml(s) {
    const m = UI.moodOf(s.mood);
    let h = 0; for (const ch of s.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const label = s.is_mine ? 'Ton étoile' : `Étoile de ${s.alias}${s.thought ? ', avec une pensée' : ''}`;
    return `<button class="star ${s.thought ? 'has-thought' : ''} ${s.is_mine ? 'mine' : ''}" data-star="${s.id}"
      style="left:${s.pos_x}%;top:${s.pos_y}%;--c:${m.color};--d:${(3.5 + (h % 40) / 10).toFixed(1)}s;--delay:-${h % 6}s"
      aria-label="${UI.esc(label)}"></button>`;
  },

  onClick(e) {
    const action = e.target.closest('[data-action]');
    if (action) {
      const a = action.dataset.action;
      if (a === 'light') return this.openLightModal();
      if (a === 'note') return JournalView.noteModal({ onSaved: () => this.offerSouvenir() });
      if (a === 'cancel-placing') return this.cancelPlacing();
      if (a === 'report-star') { const id = action.dataset.id; this.closeBubble(); return UI.reportModal('star', id, () => this.load()); }
      if (a === 'retry') return this.load();
    }
    const sky = e.target.closest('.sky');
    if (!sky) return;
    if (this.placing) {
      if (e.target.closest('.placing-hint')) return;
      const r = sky.getBoundingClientRect();
      return this.placeStar(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
    }
    const star = e.target.closest('[data-star]');
    if (star) return this.showBubble(star.dataset.star);
    if (!e.target.closest('.star-bubble')) this.closeBubble();
  },

  showBubble(id) {
    const s = this.data.stars.find((x) => x.id === id);
    if (!s) return;
    this.closeBubble();
    const { esc, ago } = UI;
    const m = UI.moodOf(s.mood);
    const sky = this.host.querySelector('.sky');
    sky.querySelector(`[data-star="${id}"]`).classList.add('active');
    const b = document.createElement('div');
    b.className = `star-bubble glass ${s.pos_y < 32 ? 'below' : ''}`;
    b.innerHTML = `
      <div class="bubble-head"><span class="mood-dot" style="--c:${m.color}"></span><span class="bubble-alias">${s.is_mine ? 'Ton étoile · ' : ''}${esc(s.alias)}</span></div>
      ${s.thought ? `<p class="bubble-thought">${esc(s.thought)}</p>` : '<p class="bubble-thought quiet">Une présence, sans un mot.</p>'}
      <div class="bubble-foot"><span>${m.label} · ${ago(s.created_at)}</span>${s.is_mine ? '' : `<button class="link-btn" data-action="report-star" data-id="${s.id}">Signaler</button>`}</div>`;
    sky.appendChild(b);
    const W = sky.clientWidth, bw = b.offsetWidth;
    const x = Math.min(W - bw / 2 - 8, Math.max(bw / 2 + 8, (s.pos_x / 100) * W));
    b.style.left = `${x}px`;
    b.style.top = `${s.pos_y}%`;
    requestAnimationFrame(() => b.classList.add('show'));
  },

  closeBubble() {
    this.host.querySelectorAll('.star-bubble').forEach((b) => b.remove());
    this.host.querySelectorAll('.star.active').forEach((s) => s.classList.remove('active'));
  },

  openLightModal() {
    UI.modal({
      title: 'Allumer mon étoile',
      body: `
        <form class="form" data-light>
          ${UI.moodPickerHtml('Comment est ton ciel intérieur ce soir ?')}
          <div class="field">
            <label for="thought">Un mot, si tu veux <span class="hint">— ou juste ta présence</span></label>
            <textarea id="thought" class="serif" rows="3" maxlength="140" placeholder="Ce soir, je…"></textarea>
            <span class="counter"></span>
          </div>
          <fieldset class="dest-picker">
            <legend class="field-legend">Où la déposer ?</legend>
            <label class="choice"><input type="radio" name="dest" value="sky" checked>
              <span><strong>Dans le ciel</strong><small>Elle brillera 24 heures sous un nom d'astre éphémère, puis s'éteindra d'elle-même.</small></span></label>
            <label class="choice"><input type="radio" name="dest" value="carnet">
              <span><strong>Seulement dans mon carnet</strong><small>Une note privée, que toi seul·e peux lire. Rien n'apparaît dans le ciel.</small></span></label>
          </fieldset>
          <label class="choice keep-choice">
            <input type="checkbox" name="keep" ${this.data.journal_enabled ? 'checked' : ''}>
            <span><strong>Garder aussi cette étoile dans mon carnet du ciel</strong>
              <small>Une copie privée, pour revoir tes humeurs au fil de l'année. Tu peux l'effacer quand tu veux.</small></span>
          </label>
          <p class="form-error" role="alert"></p>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-close>Annuler</button>
            <button class="btn btn-gold" data-submit>Placer mon étoile</button>
          </div>
        </form>`,
      onMount: (m, close) => {
        const form = m.querySelector('form');
        const keep = form.querySelector('.keep-choice');
        const submit = form.querySelector('[data-submit]');
        UI.bindCounter(form.querySelector('textarea'), form.querySelector('.counter'));
        form.addEventListener('change', () => {
          const carnet = form.dest.value === 'carnet';
          keep.hidden = carnet;
          submit.textContent = carnet ? 'Noter dans mon carnet' : 'Placer mon étoile';
        });
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (!form.mood.value) { form.querySelector('.form-error').textContent = 'Choisis d\'abord la couleur de ton ciel.'; return; }
          const thought = form.querySelector('textarea').value;
          if (form.dest.value === 'carnet') {
            submit.disabled = true;
            try {
              const res = await Api.journal.note({ mood: form.mood.value, thought });
              close();
              if (res.help) UI.helpModal(res.help, { private: true });
              else UI.toast(res.replaced ? 'Ton humeur du jour est mise à jour dans ton carnet.' : 'C\'est noté dans ton carnet, rien que pour toi.');
              this.offerSouvenir();
              this.load();
            } catch (err) { form.querySelector('.form-error').textContent = err.message; submit.disabled = false; }
            return;
          }
          this.placing = { mood: form.mood.value, thought, keep: form.keep.checked };
          close();
          this.host.querySelector('.sky').classList.add('placing');
        });
      },
    });
  },

  cancelPlacing() {
    this.placing = null;
    const sky = this.host.querySelector('.sky');
    if (sky) sky.classList.remove('placing');
  },

  async placeStar(x, y) {
    const { mood, thought, keep } = this.placing;
    this.cancelPlacing();
    try {
      const res = await Api.sky.postStar({ mood, thought, keep, pos_x: x, pos_y: y });
      if (res.flagged) { UI.helpModal(res.help); return this.load(); }
      await this.load();
      const el = this.host.querySelector(`[data-star="${res.star.id}"]`);
      if (el) { el.classList.add('born'); Ambient.celebrate(); setTimeout(() => this.showBubble(res.star.id), 900); }
      UI.toast(res.kept ? 'Ton étoile est posée, et une copie l\'attend dans ton carnet.' : 'Ton étoile est posée dans le ciel.');
      if (res.kept) this.offerSouvenir();
    } catch (err) {
      UI.toast(err.message);
    }
  },

  // Après avoir gardé une étoile : s'il y a un anniversaire (1 mois, 6 mois, 1 an jour pour jour), on le signale doucement.
  async offerSouvenir() {
    try {
      const r = await Api.journal.reminders();
      App.updateGlows();
      const s = r.reminders.find((x) => x.souvenir?.exact);
      if (!s) return;
      const m = UI.moodOf(s.souvenir.mood);
      setTimeout(() => UI.toast(`${s.label} jour pour jour, tu avais allumé une étoile ${m.label}. Ton carnet t'attend.`), 2600);
    } catch { /* le rappel est un bonus : silence en cas d'erreur */ }
  },
};
