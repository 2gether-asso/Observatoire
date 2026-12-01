// Carnet du ciel : l'historique privé de ses étoiles, en tableau de couleurs sur l'année,
// avec des rappels « il y a 1 mois / 6 mois / 1 an » en mode souvenir ou progression.
// Visible uniquement par son autrice ou auteur (l'API ne l'expose à personne d'autre).
window.JournalView = {
  MODE_KEY: 'obs-carnet-mode',
  NOTE: 'Aucune couleur n\'est meilleure qu\'une autre : c\'est simplement ton ciel.',

  async mount(host) {
    this.host = host;
    this.year = null;
    this.mode = localStorage.getItem(this.MODE_KEY) || 'souvenir';
    host.classList.add('journal-view');
    host.addEventListener('click', (e) => this.onClick(e));
    host.addEventListener('change', (e) => this.onChange(e));
    await this.load();
  },
  refresh() { return this.load(); },

  async load() {
    const [j, r, rc] = await Promise.all([Api.journal.get(this.year), Api.journal.reminders(), Api.journal.recaps()]);
    this.data = j;
    this.year = j.year;
    this.reminders = r;
    this.recaps = rc.recaps;
    this.erasedYears = rc.erased_years || [];
    this.byDay = {};
    j.entries.forEach((e) => { (this.byDay[e.day] = this.byDay[e.day] || []).push(e); });
    Api.journal.markSeen();
    App.updateGlows();
    this.render();
  },

  // ——— Rendu ———
  render() {
    const { icon } = UI;
    const j = this.data;
    const empty = !j.entries.length && !this.reminders.reminders.length && !this.recaps.length;
    this.host.innerHTML = `
      <header class="page-head">
        <p class="eyebrow">${icon('book')} Mon carnet du ciel</p>
        <h1>Faire le point, doucement</h1>
        <p class="lede">Chaque étoile que tu gardes devient une couleur. Ce carnet est à toi seul·e : ni les autres membres ni l'équipe ne peuvent le lire.</p>
      </header>
      ${!j.enabled ? this.consentHtml(j.entries.length > 0) : this.todayHtml()}
      ${this.recapBannerHtml()}
      ${this.reminders.reminders.length ? this.remindersHtml() : ''}
      ${empty && j.enabled ? UI.empty('Ton carnet est encore vierge. Allume une étoile en cochant « Garder cette étoile dans mon carnet » : elle viendra colorer ce jour.', '<a class="btn btn-sm" href="#/ciel">Aller au ciel</a>') : ''}
      ${!empty ? this.yearHtml() : ''}
      ${this.recaps.length ? this.yearsHtml() : ''}
      ${this.settingsHtml()}`;
  },

  consentHtml(hasEntries) {
    return `
      <section class="consent glass">
        <span class="consent-orb" aria-hidden="true">${UI.icon('book')}</span>
        <div>
          <h2>${hasEntries ? 'Ton carnet est en pause' : 'Tenir un carnet de ton ciel ?'}</h2>
          <p>Si tu l'actives, l'humeur et le petit mot de chaque étoile que tu choisis de garder y seront conservés, jour après jour. Tu pourras revoir ton année en couleurs et recevoir des rappels « il y a un mois, six mois, un an ».</p>
          <p class="muted small">Un historique d'humeurs est quelque chose d'intime : il n'est tenu qu'avec ton accord, il n'est visible que par toi, et tu peux l'effacer entièrement à tout moment.</p>
          <button class="btn btn-gold" data-action="enable">${hasEntries ? 'Reprendre mon carnet' : 'Activer mon carnet'}</button>
        </div>
      </section>`;
  },

  // ——— Humeur du jour (seulement dans le carnet) ———
  todayNote() {
    return (this.byDay[this.data.today] || []).find((e) => e.source === 'carnet') || null;
  },

  todayHtml() {
    const { esc, glyph } = UI;
    const n = this.data.year === Number(this.data.today.slice(0, 4)) ? this.todayNote() : null;
    if (!n) {
      return `
        <section class="today-card glass">
          <div><h2>Comment te sens-tu aujourd'hui ?</h2>
          <p class="muted small">Note ton humeur rien que pour toi, sans allumer d'étoile dans le ciel.</p></div>
          <button class="btn btn-gold" data-action="note">${UI.icon('plus')} Noter mon humeur du jour</button>
        </section>`;
    }
    const m = UI.moodOf(n.mood);
    return `
      <section class="today-card glass noted" style="--c:${m.color}">
        <div>
          <p class="reminder-when">Ton humeur du jour</p>
          <div class="reminder-mood"><span class="mood-chip" style="--c:${m.color}">${glyph(n.mood)}</span><span>${m.label}</span></div>
          ${n.thought ? `<blockquote class="reminder-thought">« ${esc(n.thought)} »</blockquote>` : ''}
        </div>
        <button class="btn btn-sm" data-action="note">Modifier</button>
      </section>`;
  },

  // Fenêtre partagée avec le Ciel (« Noter mon humeur dans mon carnet »).
  noteModal({ initial = null, onSaved } = {}) {
    UI.modal({
      title: initial ? 'Modifier mon humeur du jour' : 'Noter mon humeur du jour',
      body: `
        <form class="form">
          ${UI.moodPickerHtml('Comment est ton ciel intérieur aujourd\'hui ?', initial?.mood)}
          <div class="field">
            <label for="note-thought">Un mot, si tu veux</label>
            <textarea id="note-thought" class="serif" rows="3" maxlength="140" placeholder="Aujourd'hui, je…">${UI.esc(initial?.thought || '')}</textarea>
            <span class="counter"></span>
          </div>
          <p class="form-note">${UI.icon('lock')} Seulement dans ton carnet : rien n'apparaît dans le ciel, et personne d'autre ne peut le lire. Une note par jour, modifiable jusqu'à minuit.</p>
          <p class="form-error" role="alert"></p>
          <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Annuler</button><button class="btn btn-gold">Noter dans mon carnet</button></div>
        </form>`,
      onMount: (m, close) => {
        const form = m.querySelector('form');
        const ta = form.querySelector('textarea');
        UI.bindCounter(ta, form.querySelector('.counter'));
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (!form.mood.value) { form.querySelector('.form-error').textContent = 'Choisis d\'abord une couleur.'; return; }
          const btn = form.querySelector('.btn-gold'); btn.disabled = true;
          try {
            const res = await Api.journal.note({ mood: form.mood.value, thought: ta.value });
            close();
            if (res.help) UI.helpModal(res.help, { private: true });
            else UI.toast(res.replaced ? 'Ton humeur du jour est mise à jour.' : 'C\'est noté dans ton carnet, rien que pour toi.');
            if (onSaved) onSaved(res);
          } catch (err) { form.querySelector('.form-error').textContent = err.message; btn.disabled = false; }
        });
      },
    });
  },

  // ——— Récaps annuels ———
  // Une année est archivée le 1er janvier suivant (côté API). En janvier, un bandeau annonce le récap de l'année écoulée.
  recapOf(year) { return this.recaps.find((r) => r.year === year) || null; },

  recapBannerHtml() {
    const t = this.data.today;
    if (Number(t.slice(5, 7)) !== 1) return '';
    const year = Number(t.slice(0, 4)) - 1;
    if (!this.recapOf(year)) return '';
    return `
      <section class="recap-banner glass">
        <span class="recap-orb" aria-hidden="true">${UI.icon('spark')}</span>
        <div><h2>Ton récap ${year} est prêt</h2>
          <p class="muted small">Ton année en couleurs, archivée pour toi : tu pourras la retrouver et la comparer aux suivantes.</p></div>
        <button class="btn btn-gold" data-recap="${year}">Exporter le récap</button>
      </section>`;
  },

  // « Mes années » : un récap par année terminée, et ce qui a changé d'une année à l'autre.
  yearsHtml() {
    const { glyph } = UI;
    const rows = this.recaps.map((r, i) => {
      const prev = this.recaps[i - 1];
      const w = { total: r.entries, parts: r.parts };
      const m = r.top_mood ? UI.moodOf(r.top_mood) : null;
      return `
        <article class="year-row glass">
          <div class="year-row-head">
            <h3>${r.year}</h3>
            <span class="muted small">${r.days} jour${r.days > 1 ? 's' : ''} sous le ciel</span>
            ${m ? `<span class="reminder-mood small-mood"><span class="mood-chip sm" style="--c:${m.color}">${glyph(r.top_mood)}</span>${m.label}</span>` : ''}
          </div>
          ${this.stackBar(w, `Mes couleurs en ${r.year}`)}
          ${prev ? `<p class="compare-text">Par rapport à ${prev.year} : ${this.compareSentence({ total: prev.entries, parts: prev.parts }, w).replace(' qu\'à cette époque', '').replace(/^./, (c) => c.toLowerCase())}</p>` : ''}
          <div class="row-actions">
            <button class="btn btn-sm" data-recap="${r.year}">${UI.icon('spark')} Exporter le récap</button>
            <button class="link-btn" data-remove-recap="${r.year}">Effacer ce récap</button>
          </div>
        </article>`;
    });
    return `
      <section class="section years">
        <h2 class="section-title">Mes années</h2>
        <p class="muted small years-note">Chaque 1er janvier, ton année écoulée est archivée ici : seulement tes couleurs, jamais tes mots. Ces récaps sont gardés sans limite de durée pour suivre ton évolution, tant que ton compte existe, et tu peux les effacer quand tu veux.</p>
        <div class="stack">${rows.reverse().join('')}</div>
        <p class="muted small reminder-note">${this.NOTE}</p>
      </section>`;
  },

  // ——— Rappels ———
  remindersHtml() {
    const tabs = [['souvenir', 'Souvenir'], ['progression', 'Progression']];
    return `
      <section class="section reminders">
        <div class="section-row">
          <h2 class="section-title">Il y a…</h2>
          <div class="segmented" role="radiogroup" aria-label="Façon de revoir le passé">
            ${tabs.map(([k, l]) => `<button role="radio" aria-checked="${this.mode === k}" class="${this.mode === k ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}
          </div>
        </div>
        <div class="reminder-grid">${this.reminders.reminders.map((r) => (this.mode === 'souvenir' ? this.souvenirCard(r) : this.progressCard(r))).join('')}</div>
        ${this.mode === 'progression' ? `<p class="muted small reminder-note">${this.NOTE}</p>` : ''}
      </section>`;
  },

  souvenirCard(r) {
    const { esc, dayText, glyph } = UI;
    const s = r.souvenir;
    if (!s) {
      return `
        <article class="reminder glass">
          <p class="reminder-when">${r.label}</p>
          <p class="reminder-date">${dayText(r.target_day)}</p>
          <p class="muted">Pas d'étoile ce jour-là. Passe en mode <button class="link-btn inline" data-mode="progression">Progression</button> pour voir ton ciel de cette période.</p>
        </article>`;
    }
    const m = UI.moodOf(s.mood);
    return `
      <article class="reminder glass ${s.exact ? 'exact' : ''}" style="--c:${m.color}">
        <p class="reminder-when">${r.label}${s.exact ? ' <span class="pill pill-gold">jour pour jour</span>' : ''}</p>
        <p class="reminder-date">${dayText(s.day)}${s.exact ? '' : ` <span class="muted small">(le plus proche du ${dayText(r.target_day, { day: 'numeric', month: 'long' })})</span>`}</p>
        <div class="reminder-mood"><span class="mood-chip" style="--c:${m.color}">${glyph(s.mood)}</span><span>${m.label}</span></div>
        ${s.thought ? `<blockquote class="reminder-thought">« ${esc(s.thought)} »</blockquote>` : '<p class="muted reminder-thought quiet">Ce jour-là, tu as laissé ta présence, sans un mot.</p>'}
      </article>`;
  },

  progressCard(r) {
    const { dayText } = UI;
    const sentence = this.compareSentence(r.then, r.now);
    return `
      <article class="reminder glass">
        <p class="reminder-when">${r.label}</p>
        <div class="compare">
          ${this.stackBar(r.then, `Autour du ${dayText(r.target_day, { day: 'numeric', month: 'long' })}`)}
          ${this.stackBar(r.now, 'Ces 30 derniers jours')}
        </div>
        <p class="compare-text">${sentence}</p>
        <p class="muted small">Présence : ${r.then.days} jour${r.then.days > 1 ? 's' : ''} sur 30 à l'époque, ${r.now.days} ces 30 derniers jours.</p>
      </article>`;
  },

  // Barre 100 % empilée (une seule échelle), segments séparés de 2 px, infobulle par segment.
  stackBar(w, label) {
    if (!w.total) return `<div class="stack-row"><span class="stack-label">${label}</span><div class="stackbar empty"><span>pas d'étoile gardée</span></div></div>`;
    // Ordre fixe des humeurs (pas trié par taille) : les barres restent comparables d'une période à l'autre.
    const order = (k) => REF.MOODS.findIndex((m) => m.key === k);
    w = { ...w, parts: [...w.parts].sort((a, b) => order(a.mood) - order(b.mood)) };
    const aria = w.parts.map((p) => `${p.pct} % ${UI.moodOf(p.mood).label}`).join(', ');
    return `
      <div class="stack-row">
        <span class="stack-label">${label}</span>
        <div class="stackbar" role="img" aria-label="${label} : ${aria}">
          ${w.parts.map((p) => { const m = UI.moodOf(p.mood); return `<span class="seg" style="flex:${p.pct};--c:${m.color}" data-tip="${m.label} · ${p.pct} %" tabindex="0"></span>`; }).join('')}
        </div>
      </div>`;
  },

  // Description neutre de l'évolution (jamais « mieux » ou « moins bien »).
  compareSentence(then, now) {
    if (!then.total || !now.total) {
      return then.total ? 'Tu n\'as pas gardé d\'étoile ces 30 derniers jours : ton ciel d\'alors t\'attend ici.' : 'Tu n\'avais pas encore gardé d\'étoile à cette période.';
    }
    const pct = (w, k) => (w.parts.find((p) => p.mood === k) || { pct: 0 }).pct;
    const deltas = REF.MOODS.map((m) => ({ m, d: pct(now, m.key) - pct(then, m.key) })).filter((x) => Math.abs(x.d) >= 10);
    const up = deltas.filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 2);
    const down = deltas.filter((x) => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 2);
    if (!up.length && !down.length) return 'Ton ciel est resté assez semblable, avec les mêmes couleurs.';
    const fmt = (arr, word) => arr.map((x) => `${word} de <strong>${x.m.label}</strong>`).join(' et ');
    return [up.length && fmt(up, 'plus'), down.length && fmt(down, 'moins')].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) + ' qu\'à cette époque.';
  },

  // ——— Année ———
  yearHtml() {
    const { icon } = UI;
    const j = this.data;
    const counts = {};
    j.entries.forEach((e) => { counts[e.mood] = (counts[e.mood] || 0) + 1; });
    const days = Object.keys(this.byDay).length;
    const year = { total: j.entries.length, parts: this.parts(counts) };
    const idx = j.years.indexOf(this.year);
    return `
      <section class="section year">
        <div class="section-row">
          <h2 class="section-title">Mon année en couleurs</h2>
          ${this.recapOf(this.year) ? `<button class="btn btn-sm" data-recap="${this.year}">${icon('spark')} Exporter le récap</button>` : ''}
          <div class="year-switch">
            <button class="icon-btn" data-year="${j.years[idx - 1] || ''}" ${idx > 0 ? '' : 'disabled'} aria-label="Année précédente">${icon('back')}</button>
            <span class="year-label">${this.year}</span>
            <button class="icon-btn flip" data-year="${j.years[idx + 1] || ''}" ${idx < j.years.length - 1 ? '' : 'disabled'} aria-label="Année suivante">${icon('back')}</button>
          </div>
        </div>

        <div class="year-summary glass">
          <p class="year-stat"><strong>${days}</strong> jour${days > 1 ? 's' : ''} d'étoile${days > 1 ? 's' : ''} gardé${days > 1 ? 's' : ''} en ${this.year}</p>
          ${year.total ? this.stackBar(year, 'Toute l\'année') : ''}
          ${this.legendHtml(counts)}
        </div>

        ${year.total ? this.ribbonHtml() : ''}

        <div class="months">${Array.from({ length: 12 }, (_, m) => this.monthHtml(m)).join('')}</div>

        <details class="as-list">
          <summary>Voir mon carnet en liste</summary>
          ${this.listHtml()}
        </details>
      </section>`;
  },

  // Pourcentages arrondis dont la somme fait exactement 100 (méthode du plus fort reste, comme l'API).
  parts(counts) {
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    if (!total) return [];
    const raw = REF.MOODS.filter((m) => counts[m.key]).map((m) => { const exact = (counts[m.key] * 100) / total; return { mood: m.key, exact, pct: Math.floor(exact) }; });
    const rest = 100 - raw.reduce((a, p) => a + p.pct, 0);
    [...raw].sort((a, b) => (b.exact - b.pct) - (a.exact - a.pct)).slice(0, rest).forEach((p) => { p.pct += 1; });
    return raw.map(({ mood, pct }) => ({ mood, pct }));
  },

  legendHtml(counts) {
    return `<ul class="mood-legend">${REF.MOODS.map((m) => `
      <li><span class="mood-chip" style="--c:${m.color}">${UI.glyph(m.key)}</span>${m.label}<span class="legend-n">${counts[m.key] || 0} j</span></li>`).join('')}</ul>`;
  },

  // Ruban des 12 mois : la part de chaque humeur, mois par mois (barres 100 %, une seule échelle).
  ribbonHtml() {
    const months = Array.from({ length: 12 }, (_, m) => {
      const counts = {};
      this.data.entries.filter((e) => Number(e.day.slice(5, 7)) === m + 1).forEach((e) => { counts[e.mood] = (counts[e.mood] || 0) + 1; });
      return { m, counts, parts: this.parts(counts), n: Object.values(counts).reduce((a, b) => a + b, 0) };
    });
    const name = (m, style) => new Date(Date.UTC(this.year, m, 15)).toLocaleDateString('fr-FR', { month: style, timeZone: 'UTC' });
    return `
      <div class="ribbon" role="group" aria-label="Évolution de tes humeurs mois par mois en ${this.year}">
        ${months.map((x) => `
          <div class="ribbon-col">
            <div class="ribbon-bar ${x.n ? '' : 'empty'}" ${x.n ? '' : `aria-label="${name(x.m, 'long')} : aucune étoile"`}>
              ${x.parts.map((p) => { const md = UI.moodOf(p.mood); return `<span class="seg" style="flex:${p.pct};--c:${md.color}" tabindex="0" data-tip="${name(x.m, 'long')} · ${md.label} ${p.pct} % (${x.counts[p.mood]} j)"></span>`; }).join('')}
            </div>
            <span class="ribbon-m" aria-hidden="true">${name(x.m, 'short').replace('.', '')}</span>
          </div>`).join('')}
      </div>`;
  },

  // Mini-calendrier d'un mois (semaines du lundi au dimanche), une case par jour.
  monthHtml(m) {
    const { glyph, esc } = UI;
    const y = this.year;
    const first = new Date(Date.UTC(y, m, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    const len = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const name = first.toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' });
    const cells = [];
    for (let i = 0; i < offset; i++) cells.push('<span class="day pad" aria-hidden="true"></span>');
    for (let d = 1; d <= len; d++) {
      const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const list = this.byDay[key];
      const future = key > this.data.today;
      const today = key === this.data.today ? ' today' : '';
      if (list) {
        const e = list[list.length - 1];
        const md = UI.moodOf(e.mood);
        cells.push(`<button class="day filled${today}" style="--c:${md.color}" data-day="${key}" data-tip="${d} ${name} · ${md.label}${list.length > 1 ? ` (+${list.length - 1})` : ''}" aria-label="${d} ${name} : ${md.label}${e.thought ? `, « ${esc(e.thought)} »` : ''}">${glyph(e.mood)}</button>`);
      } else {
        cells.push(`<span class="day ${future ? 'future' : 'none'}${today}" aria-hidden="true"></span>`);
      }
    }
    return `
      <div class="month">
        <h3 class="month-name">${name}</h3>
        <div class="month-grid">
          ${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d) => `<span class="dow" aria-hidden="true">${d}</span>`).join('')}
          ${cells.join('')}
        </div>
      </div>`;
  },

  listHtml() {
    const { esc, dayText } = UI;
    if (!this.data.entries.length) return '<p class="muted">Aucune étoile gardée cette année.</p>';
    return `<table class="journal-table">
      <thead><tr><th>Jour</th><th>Humeur</th><th>Ton mot</th></tr></thead>
      <tbody>${[...this.data.entries].reverse().map((e) => `
        <tr><td>${dayText(e.day, { weekday: 'short', day: 'numeric', month: 'long' })}</td>
            <td><span class="mood-chip sm" style="--c:${UI.moodOf(e.mood).color}">${UI.glyph(e.mood)}</span> ${UI.moodOf(e.mood).label}</td>
            <td class="serif">${e.thought ? esc(e.thought) : '<span class="muted">—</span>'}</td></tr>`).join('')}
      </tbody></table>`;
  },

  settingsHtml() {
    const j = this.data;
    return `
      <section class="section journal-settings panel glass">
        <h2 class="panel-title">Réglages du carnet</h2>
        <label class="switch"><input type="checkbox" data-setting="reminders" ${j.reminders_enabled ? 'checked' : ''}><span class="switch-ui" aria-hidden="true"></span>
          <span>Me rappeler mes souvenirs (il y a un mois, six mois, un an)</span></label>
        <div class="row-actions">
          ${j.enabled ? '<button class="btn btn-sm btn-ghost" data-action="pause">Mettre mon carnet en pause</button>' : ''}
          ${j.entries.length || this.data.years.length > 1 ? '<button class="btn btn-sm btn-ghost" data-action="clear">Effacer tout mon carnet</button>' : ''}
          ${this.recaps.length ? '<button class="btn btn-sm btn-ghost" data-action="clear-recaps">Effacer tous mes récaps annuels</button>' : ''}
          ${this.erasedYears.length ? `<button class="btn btn-sm btn-ghost" data-action="restore-recaps">Recréer mes récaps effacés (${this.erasedYears.join(', ')})</button>` : ''}
        </div>
        <p class="muted small">Mettre en pause arrête d'ajouter des étoiles sans rien effacer. L'effacement est définitif.</p>
      </section>`;
  },

  // ——— Fenêtre d'un jour ———
  dayModal(day) {
    const { esc, dayText, glyph, clock } = UI;
    const list = this.byDay[day] || [];
    UI.modal({
      title: dayText(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase()),
      body: `
        <ul class="day-entries">${list.map((e) => { const m = UI.moodOf(e.mood); return `
          <li>
            <div class="reminder-mood"><span class="mood-chip" style="--c:${m.color}">${glyph(e.mood)}</span><span>${m.label}</span><span class="muted small">· ${e.source === 'carnet' ? 'note du carnet' : 'étoile du ciel'} · ${clock(e.created_at)}</span></div>
            ${e.thought ? `<blockquote class="reminder-thought">« ${esc(e.thought)} »</blockquote>` : '<p class="muted quiet">Une présence, sans un mot.</p>'}
            <button class="link-btn" data-remove="${e.id}">Effacer cette étoile de mon carnet</button>
          </li>`; }).join('')}</ul>
        <div class="modal-actions"><button class="btn btn-gold" data-close>Fermer</button></div>`,
      onMount: (m, close) => {
        m.addEventListener('click', async (ev) => {
          const b = ev.target.closest('[data-remove]');
          if (!b) return;
          b.disabled = true;
          try { await Api.journal.remove(b.dataset.remove); close(); UI.toast('Effacée de ton carnet.'); this.load(); }
          catch (err) { UI.toast(err.message); b.disabled = false; }
        });
      },
    });
  },

  clearModal() {
    UI.modal({
      title: 'Effacer tout mon carnet',
      body: `
        <form class="form">
          <p class="modal-text">Toutes les étoiles gardées et les notes, de toutes les années, seront effacées définitivement. Personne, même l'équipe, ne pourra les retrouver.</p>
          ${this.recaps.length ? `
          <label class="choice"><input type="checkbox" name="recaps">
            <span><strong>Effacer aussi mes récaps annuels</strong><small class="muted">Sinon, tes années archivées (${this.recaps.map((r) => r.year).join(', ')}) restent dans « Mes années ».</small></span></label>` : ''}
          <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Annuler</button><button class="btn btn-gold">Tout effacer</button></div>
        </form>`,
      onMount: (m, close) => {
        const form = m.querySelector('form');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            const recaps = !!form.recaps?.checked;
            await Api.journal.clear({ recaps });
            close();
            this.year = null;
            UI.toast(recaps ? 'Ton carnet et tes récaps sont effacés.' : 'Ton carnet est effacé. Tes récaps annuels sont conservés.');
            this.load();
          } catch (err) { UI.toast(err.message); }
        });
      },
    });
  },

  // ——— Interactions ———
  async onClick(e) {
    const mode = e.target.closest('[data-mode]');
    if (mode) { this.mode = mode.dataset.mode; localStorage.setItem(this.MODE_KEY, this.mode); return this.render(); }
    const yr = e.target.closest('[data-year]');
    if (yr && yr.dataset.year) { this.year = Number(yr.dataset.year); return this.load(); }
    const day = e.target.closest('[data-day]');
    if (day) return this.dayModal(day.dataset.day);
    const recap = e.target.closest('[data-recap]');
    if (recap) {
      const snap = this.recapOf(Number(recap.dataset.recap));
      return snap ? Recap.open(snap).catch((err) => UI.toast(err.message)) : UI.toast('Ce récap n\'existe pas encore.');
    }
    const rm = e.target.closest('[data-remove-recap]');
    if (rm) {
      const y = rm.dataset.removeRecap;
      const ok = await UI.confirm({ title: `Effacer le récap ${y}`, text: `Le récap archivé de ${y} sera effacé définitivement, et il ne sera pas recréé automatiquement. Tu pourras le recréer toi-même plus tard depuis les réglages du carnet, tant que tes étoiles de ${y} y sont encore.`, confirmLabel: 'Effacer' });
      if (!ok) return;
      try { await Api.journal.removeRecap(y); UI.toast(`Récap ${y} effacé.`); return this.load(); } catch (err) { return UI.toast(err.message); }
    }
    const a = e.target.closest('[data-action]');
    if (!a) return;
    try {
      if (a.dataset.action === 'note') {
        return this.noteModal({ initial: this.todayNote(), onSaved: () => { this.year = null; this.load(); } });
      }
      if (a.dataset.action === 'enable') {
        await Api.journal.settings({ enabled: true });
        UI.toast('Ton carnet est ouvert. La case « garder dans mon carnet » sera cochée pour tes prochaines étoiles.');
        return this.load();
      }
      if (a.dataset.action === 'pause') {
        await Api.journal.settings({ enabled: false });
        UI.toast('Carnet en pause. Rien n\'a été effacé.');
        return this.load();
      }
      if (a.dataset.action === 'clear') return this.clearModal();
      if (a.dataset.action === 'clear-recaps') {
        const ok = await UI.confirm({
          title: 'Effacer tous mes récaps annuels',
          text: `Tes récaps ${this.recaps.map((r) => r.year).join(', ')} seront effacés définitivement et ne seront pas recréés automatiquement. Les étoiles de ton carnet ne sont pas touchées.`,
          confirmLabel: 'Tout effacer',
        });
        if (!ok) return;
        await Api.journal.clearRecaps();
        UI.toast('Tes récaps annuels sont effacés.');
        return this.load();
      }
      if (a.dataset.action === 'restore-recaps') {
        await Api.journal.restoreRecaps();
        UI.toast('Tes récaps sont recréés à partir des étoiles qui restent dans ton carnet.');
        return this.load();
      }
      if (a.dataset.action === 'retry') return this.load();
    } catch (err) { UI.toast(err.message); }
  },

  async onChange(e) {
    if (e.target.dataset.setting !== 'reminders') return;
    try {
      await Api.journal.settings({ reminders: e.target.checked });
      UI.toast(e.target.checked ? 'Les rappels de souvenirs sont activés.' : 'Plus de rappels de souvenirs.');
      this.load();
    } catch (err) { UI.toast(err.message); e.target.checked = !e.target.checked; }
  },
};
