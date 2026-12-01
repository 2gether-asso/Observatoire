// Petits utilitaires d'interface partagés par toutes les vues.
window.UI = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const paragraphs = (text) => esc(text).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');

  const ICONS = {
    star: '<path d="M12 3.5l2.3 5.2 5.7.6-4.3 3.8 1.2 5.6L12 15.8l-4.9 2.9 1.2-5.6L4 9.3l5.7-.6z"/>',
    letter: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>',
    hourglass: '<path d="M7 3.5h10M7 20.5h10M8 3.5v2.5a4 4 0 0 0 1.6 3.2L12 11l2.4-1.8A4 4 0 0 0 16 6V3.5M8 20.5V18a4 4 0 0 1 1.6-3.2L12 13l2.4 1.8A4 4 0 0 1 16 18v2.5"/>',
    echo: '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V16.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z"/>',
    flask: '<path d="M9.5 3.5h5M10.5 3.5v5.5L5.3 17.6A2 2 0 0 0 7 20.5h10a2 2 0 0 0 1.7-2.9L13.5 9V3.5"/><path d="M7.5 15h9"/>',
    moon: '<path d="M19.5 14.6A7.5 7.5 0 1 1 9.4 4.5a6 6 0 0 0 10.1 10.1z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M14.5 6l-6 6 6 6"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    flag: '<path d="M6 21V4.5M6 4.5h10.5l-2 3.5 2 3.5H6"/>',
    lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    heart: '<path d="M12 19.5s-7-4.3-7-9.2A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.3c0 4.9-7 9.2-7 9.2z"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    book: '<path d="M5.5 4.5h9.5a2.5 2.5 0 0 1 2.5 2.5v13H8a2.5 2.5 0 0 1-2.5-2.5z"/><path d="M5.5 17.5A2.5 2.5 0 0 1 8 15h9.5"/><path d="M9.5 8.5h4.5"/>',
    eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
    shield: '<path d="M12 3.5l7 2.5v5.5c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6z"/>',
    phone: '<path d="M6.5 4h3l1.5 4-2 1.3a10 10 0 0 0 5.7 5.7l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 6.2 2 2 0 0 1 6.5 4z"/>',
    discord: '<path d="M8.5 7.5c2.3-.7 4.7-.7 7 0M7.5 16.5c2.8 1.1 6.2 1.1 9 0M6.5 7.5C5 10 4.5 12.5 4.7 15.5c1 .9 2 1.4 3.2 1.8l.9-1.6M17.5 7.5c1.5 2.5 2 5 1.8 8-1 .9-2 1.4-3.2 1.8l-.9-1.6"/><circle cx="9.5" cy="12.5" r="1"/><circle cx="14.5" cy="12.5" r="1"/>',
  };
  const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  // ——— Dates & durées (français) ———
  const pad = (n) => String(n).padStart(2, '0');
  const clock = (ts) => { const d = new Date(ts); return `${d.getHours()} h ${pad(d.getMinutes())}`; };
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  function dayLabel(ts) {
    const d = new Date(ts), today = new Date(), tomorrow = new Date(Date.now() + 864e5), yesterday = new Date(Date.now() - 864e5);
    if (sameDay(d, today)) return "aujourd'hui";
    if (sameDay(d, tomorrow)) return 'demain';
    if (sameDay(d, yesterday)) return 'hier';
    return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  const eta = (ts) => `${dayLabel(ts)} vers ${clock(ts)}`;
  const dateLong = (ts) => new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  function ago(ts) {
    const m = Math.round((Date.now() - ts) / 6e4);
    if (m < 1) return "à l'instant";
    if (m < 60) return `il y a ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `il y a ${h} h`;
    const j = Math.round(h / 24);
    if (j < 31) return `il y a ${j} jour${j > 1 ? 's' : ''}`;
    return `il y a ${Math.round(j / 30)} mois`;
  }
  function countdown(ms) {
    if (ms <= 0) return 'maintenant';
    const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    if (d >= 60) return `${Math.floor(d / 30)} mois et ${d % 30} j`;
    if (d >= 1) return `${d} j ${h} h`;
    if (h >= 1) return `${h} h ${pad(m)} min`;
    if (m >= 1) return `${m} min ${pad(sec)} s`;
    return `${sec} s`;
  }
  const durationLabel = (ms) => (ms >= 3600e3 ? `${Math.round(ms / 3600e3)} heure${ms >= 7200e3 ? 's' : ''}` : ms >= 60e3 ? `${Math.round(ms / 60e3)} minutes` : `${Math.round(ms / 1000)} secondes`);

  // Élément de compte à rebours mis à jour par le ticker global.
  const deadline = (ts, doneText = 'maintenant') => `<span class="countdown" data-deadline="${ts}" data-done-text="${esc(doneText)}">${countdown(ts - Date.now())}</span>`;
  const progress = (from, to) => `<div class="progress" data-progress-from="${from}" data-progress-to="${to}" style="--p:${Math.min(1, Math.max(0, (Date.now() - from) / (to - from)))}"><span></span></div>`;

  let onExpire = null;
  function tick() {
    let expired = false;
    document.querySelectorAll('[data-deadline]').forEach((el) => {
      const ms = +el.dataset.deadline - Date.now();
      if (ms <= 0) {
        el.textContent = el.dataset.doneText || 'maintenant';
        if (!el.dataset.done) { el.dataset.done = '1'; expired = true; }
      } else el.textContent = countdown(ms);
    });
    document.querySelectorAll('[data-progress-from]').forEach((el) => {
      const a = +el.dataset.progressFrom, b = +el.dataset.progressTo;
      el.style.setProperty('--p', Math.min(1, Math.max(0, (Date.now() - a) / (b - a))));
    });
    if (expired && onExpire) onExpire();
  }
  setInterval(tick, 1000);

  // ——— Fenêtres modales ———
  function modal({ title = '', body = '', className = '', onMount } = {}) {
    const root = document.getElementById('modal-root');
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `
      <div class="modal glass ${className}" role="dialog" aria-modal="true" ${title ? 'aria-labelledby="modal-title"' : ''}>
        <button class="modal-close icon-btn" type="button" aria-label="Fermer">${icon('close')}</button>
        ${title ? `<h2 class="modal-title" id="modal-title">${title}</h2>` : ''}
        <div class="modal-body">${body}</div>
      </div>`;
    root.appendChild(wrap);
    const previous = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    let closed = false;
    function close() {
      if (closed) return; closed = true;
      document.removeEventListener('keydown', onKey);
      wrap.classList.remove('open');
      setTimeout(() => wrap.remove(), 320);
      if (previous && previous.focus) previous.focus();
    }
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
    wrap.addEventListener('click', (e) => { if (e.target.closest('.modal-close, [data-close]')) close(); });
    requestAnimationFrame(() => {
      wrap.classList.add('open');
      const f = wrap.querySelector('[autofocus]') || wrap.querySelector('textarea, input:not([type=radio]):not([type=hidden]), .modal-body button');
      if (f) f.focus({ preventScroll: true });
    });
    if (onMount) onMount(wrap.querySelector('.modal'), close);
    return close;
  }

  function confirm({ title, text, confirmLabel = 'Confirmer', cancelLabel = 'Annuler', tone = 'gold' }) {
    return new Promise((resolve) => {
      let answered = false;
      modal({
        title,
        body: `<p class="modal-text">${text}</p>
          <div class="modal-actions"><button class="btn btn-ghost" data-close>${cancelLabel}</button><button class="btn btn-${tone}" data-ok autofocus>${confirmLabel}</button></div>`,
        onMount: (m, close) => {
          m.querySelector('[data-ok]').addEventListener('click', () => { answered = true; resolve(true); close(); });
          const obs = new MutationObserver(() => { if (!document.body.contains(m)) { obs.disconnect(); if (!answered) resolve(false); } });
          obs.observe(document.getElementById('modal-root'), { childList: true });
        },
      });
    });
  }

  function helpList(help) {
    return `<ul class="help-list">${(help || Api.HELP).map((h) => `
      <li><a href="tel:${h.tel}" class="help-item">${icon('phone')}<span><strong>${esc(h.name)}</strong><small>${esc(h.desc)}</small></span></a></li>`).join('')}</ul>`;
  }

  // Ressources renvoyées par l'API quand un contenu est mis en quarantaine.
  function helpModal(help, { private: isPrivate = false } = {}) {
    modal({
      title: 'On est là, doucement',
      className: 'modal-help',
      body: `
        <p class="modal-text">${isPrivate
          ? 'C\'est noté dans ton carnet, qui reste privé : rien n\'a été transmis à l\'équipe. Mais certains de tes mots nous laissent penser que tu traverses peut-être un moment lourd.'
          : 'Ton message a été mis de côté, avec soin : une personne de l\'équipe va le relire. Certains de tes mots nous laissent penser que tu traverses peut-être un moment lourd.'}</p>
        <p class="modal-text">Tu n'as pas à rester seul·e avec ça. Ces lignes sont gratuites, anonymes, et des personnes formées t'écoutent :</p>
        ${helpList(help)}
        <div class="modal-actions"><button class="btn btn-gold" data-close>Merci</button></div>`,
    });
  }

  const REPORT_REASONS = ['Propos blessants ou irrespectueux', 'Contenu inquiétant pour la personne qui l\'a écrit', 'Informations personnelles', 'Spam ou hors-sujet', 'Autre raison'];
  function reportModal(target_type, target_id, onDone) {
    modal({
      title: 'Signaler ce contenu',
      body: `
        <form class="form" data-report>
          <p class="modal-text">Ce contenu sera masqué pour toi tout de suite, et l'équipe de modération le regardera. Ton signalement reste anonyme.</p>
          <fieldset class="choice-list">
            <legend class="sr-only">Raison</legend>
            ${REPORT_REASONS.map((r, i) => `<label class="choice"><input type="radio" name="reason" value="${esc(r)}" ${i === 0 ? 'checked' : ''}><span>${esc(r)}</span></label>`).join('')}
          </fieldset>
          <div class="field"><label for="report-details">Précisions (facultatif)</label><textarea id="report-details" rows="2" maxlength="500"></textarea></div>
          <p class="form-error" role="alert"></p>
          <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Annuler</button><button class="btn btn-gold">Envoyer le signalement</button></div>
        </form>`,
      onMount: (m, close) => {
        const form = m.querySelector('form');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = form.querySelector('.btn-gold'); btn.disabled = true;
          try {
            await Api.reports.create({ target_type, target_id, reason: form.reason.value, details: form.querySelector('textarea').value });
            close();
            toast('Merci. Ce contenu est masqué pour toi, et l\'équipe va le regarder.');
            if (onDone) onDone();
          } catch (err) { form.querySelector('.form-error').textContent = err.message; btn.disabled = false; }
        });
      },
    });
  }

  function toast(message) {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = 'toast glass';
    el.textContent = message;
    root.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 600); }, 4200);
  }

  const loading = (label = 'Le ciel se prépare…') => `<div class="state-loading" role="status"><span class="loader"></span><span>${label}</span></div>`;
  const errorState = (err) => `
    <div class="state-error glass">
      <p class="serif">Le ciel est un peu voilé.</p>
      <p class="muted">${esc(err && err.message ? err.message : 'Une erreur inattendue est survenue.')}</p>
      <button class="btn" data-action="retry">Réessayer</button>
    </div>`;
  const empty = (text, extra = '') => `<div class="state-empty"><span class="empty-star">${icon('star')}</span><p>${text}</p>${extra}</div>`;

  // Compteur de caractères discret pour les zones de texte.
  function bindCounter(textarea, counterEl) {
    const max = +textarea.getAttribute('maxlength');
    const update = () => { counterEl.textContent = `${textarea.value.length} / ${max}`; counterEl.classList.toggle('near', textarea.value.length > max * 0.9); };
    textarea.addEventListener('input', update); update();
  }

  // ——— Micro-animations ———
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Quelques étincelles dorées qui montent doucement depuis un élément.
  function sparkle(el, { n = 7, color = '#F5D58A' } = {}) {
    if (calm() || !el) return;
    const r = el.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = 'fx-spark';
      s.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;--c:${color};--dx:${(Math.random() - 0.5) * 70}px;--dy:${-30 - Math.random() * 50}px;--s:${0.5 + Math.random() * 0.8};animation-delay:${i * 40}ms`;
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 1700);
    }
  }

  // Une petite enveloppe qui s'envole vers le ciel quand une lettre part.
  function flyEnvelope(el) {
    if (calm() || !el) return;
    const r = el.getBoundingClientRect();
    const f = document.createElement('span');
    f.className = 'fx-envelope';
    f.innerHTML = icon('letter');
    f.style.left = `${r.left + r.width / 2}px`;
    f.style.top = `${r.top}px`;
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 2300);
    sparkle(el, { n: 5, color: '#A5C8F0' });
  }

  // Sélecteur d'humeur (fenêtre « Allumer mon étoile » et note du carnet). Rien n'est pré-choisi par défaut.
  const moodPickerHtml = (legend, selected = null) => `
    <fieldset class="mood-picker">
      <legend>${legend}</legend>
      <div class="mood-grid">
        ${REF.MOODS.map((m) => `
          <label class="mood-opt" style="--c:${m.color}">
            <input type="radio" name="mood" value="${m.key}" required ${selected === m.key ? 'checked' : ''}>
            <span class="mood-orb" aria-hidden="true"></span>
            <span class="mood-label">${esc(m.label)}</span>
          </label>`).join('')}
      </div>
    </fieldset>`;

  // Petit symbole propre à chaque humeur (second repère, en plus de la couleur).
  const glyph = (key, cls = '') => `<svg class="mood-glyph ${cls}" viewBox="0 0 10 10" aria-hidden="true">${(REF.MOODS.find((m) => m.key === key) || REF.MOODS[0]).glyph}</svg>`;

  // Dates de jour « AAAA-MM-JJ » (jour calendaire, sans fuseau) → texte français.
  const dayText = (d, opts = { day: 'numeric', month: 'long', year: 'numeric' }) =>
    new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { ...opts, timeZone: 'UTC' });

  const moodOf = (key) => REF.MOODS.find((m) => m.key === key) || REF.MOODS[0];

  return {
    esc, paragraphs, icon, clock, eta, dateLong, ago, countdown, durationLabel, deadline, progress,
    modal, confirm, helpModal, helpList, reportModal, toast, loading, errorState, empty, bindCounter, moodOf, moodPickerHtml, glyph, dayText, sparkle, flyEnvelope,
    set onExpire(fn) { onExpire = fn; },
  };
})();
