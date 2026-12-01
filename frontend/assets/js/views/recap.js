// Récap annuel du Carnet du ciel : une image (1080 × 1350) dessinée sur l'appareil, à exporter ou partager.
// Elle est dessinée à partir du récap ARCHIVÉ par l'API (GET /api/journal/recaps), créé le 1er janvier qui suit l'année :
// elle reste donc identique d'une fois sur l'autre, même si des entrées sont effacées ensuite.
// L'image ne contient que des couleurs et des repères, jamais les mots du carnet. Rien n'est envoyé au serveur.
window.Recap = (() => {
  const W = 1080, H = 1350;
  const INK = '#E2E8F0', INK_SOFT = '#CBD5E1', MUTED = '#94A3B8', FAINT = '#64748B';
  const SEASONS = [['hiver', 'Hiver'], ['printemps', 'Printemps'], ['ete', 'Été'], ['automne', 'Automne']];
  const CODE = { s: 'soleil', b: 'brume', p: 'pluie', v: 'vent', n: 'nuit' };
  const monthName = (y, m, style = 'long') => new Date(Date.UTC(y, m, 15)).toLocaleDateString('fr-FR', { month: style, timeZone: 'UTC' });
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ——— Lecture du récap archivé ———
  function fromSnapshot(r) {
    const byDay = {};
    for (let i = 0; i < r.grid.length; i++) {
      const mood = CODE[r.grid[i]];
      if (mood) byDay[new Date(Date.UTC(r.year, 0, 1 + i)).toISOString().slice(0, 10)] = { mood };
    }
    return {
      year: r.year,
      byDay,
      total: r.entries,
      // ordre fixe des humeurs : deux récaps d'années différentes se comparent d'un coup d'œil
      parts: [...r.parts].sort((a, b) => REF.MOODS.findIndex((m) => m.key === a.mood) - REF.MOODS.findIndex((m) => m.key === b.mood)),
      top: r.top_mood ? { mood: r.top_mood } : null,
      days: r.days,
      bestMonth: r.best_month ?? 0,
      seasons: SEASONS.map(([k, name]) => ({ name, mood: r.seasons[k] || null })),
    };
  }

  // ——— Dessin ———
  async function glyphImages() {
    const out = {};
    await Promise.all(REF.MOODS.map((m) => new Promise((resolve) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="40" height="40" color="#ffffff">${m.glyph}</svg>`;
      const img = new Image();
      img.onload = () => { out[m.key] = img; resolve(); };
      img.onerror = () => resolve();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    })));
    return out;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
  }

  function spaced(ctx, text, x, y, spacing) {
    let cx = x;
    for (const ch of text) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + spacing; }
  }

  async function draw(canvas, s) {
    await Promise.all(['400 72px Lora', 'italic 400 34px Lora', '600 22px Inter', '400 22px Inter', '500 64px Lora'].map((f) => document.fonts.load(f)));
    const glyphs = await glyphImages();
    const ctx = canvas.getContext('2d');
    canvas.width = W; canvas.height = H;

    // Fond : nuit profonde, halo teinté par l'humeur la plus présente, poussière d'étoiles.
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0B1222'); bg.addColorStop(0.55, '#0F172A'); bg.addColorStop(1, '#1E293B');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const tint = s.top ? UI.moodOf(s.top.mood).color : '#C4B5FD';
    const halo = ctx.createRadialGradient(W / 2, 260, 0, W / 2, 260, 620);
    halo.addColorStop(0, `${tint}33`); halo.addColorStop(1, `${tint}00`);
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
    let seed = s.year;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = `rgba(226,232,240,${(0.08 + rnd() * 0.4).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 0.4 + rnd() * 1.3, 0, Math.PI * 2); ctx.fill();
    }

    const X0 = 80;
    // En-tête
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = MUTED; ctx.font = '600 22px Inter';
    spaced(ctx, 'L\'OBSERVATOIRE · MON CARNET DU CIEL', X0, 110, 2.5);
    ctx.fillStyle = INK; ctx.font = '400 72px Lora';
    ctx.fillText(`Mon année ${s.year}`, X0, 196);
    ctx.fillStyle = INK_SOFT; ctx.font = 'italic 400 34px Lora';
    ctx.fillText('racontée en couleurs', X0, 246);

    // Année en pixels : 12 lignes (mois) × 31 colonnes (jours)
    const gridX = X0 + 44, gridY = 326, gap = 4;
    const cell = (W - X0 - gridX - gap * 30) / 31;
    ctx.font = '600 20px Inter'; ctx.textBaseline = 'middle';
    for (let m = 0; m < 12; m++) {
      const y = gridY + m * (cell + gap);
      ctx.fillStyle = MUTED;
      ctx.fillText(monthName(s.year, m, 'narrow').toUpperCase(), X0 + 6, y + cell / 2 + 1);
      const len = new Date(Date.UTC(s.year, m + 1, 0)).getUTCDate();
      for (let d = 1; d <= len; d++) {
        const x = gridX + (d - 1) * (cell + gap);
        const key = `${s.year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const e = s.byDay[key];
        roundRect(ctx, x, y, cell, cell, 6);
        if (e) {
          ctx.fillStyle = UI.moodOf(e.mood).color; ctx.fill();
          const g = glyphs[e.mood];
          if (g) { ctx.globalAlpha = 0.85; const gs = cell * 0.62; ctx.drawImage(g, x + (cell - gs) / 2, y + (cell - gs) / 2, gs, gs); ctx.globalAlpha = 1; }
        } else {
          ctx.fillStyle = 'rgba(148,163,184,0.09)'; ctx.fill();
        }
      }
    }
    let y = gridY + 12 * (cell + gap) + 66;

    // Répartition de l'année (barre 100 %, segments séparés de 4 px)
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = MUTED; ctx.font = '600 20px Inter';
    spaced(ctx, 'MES COULEURS DE L\'ANNÉE', X0, y, 2);
    y += 22;
    const barW = W - X0 * 2, segGap = 4;
    const usable = barW - segGap * (s.parts.length - 1);
    let bx = X0;
    s.parts.forEach((p) => {
      const w = Math.max(8, (usable * p.pct) / 100);
      roundRect(ctx, bx, y, w, 24, 6); ctx.fillStyle = UI.moodOf(p.mood).color; ctx.fill();
      bx += w + segGap;
    });
    y += 64;
    // Légende : pastille + nom + pourcentage (texte dans les encres de texte, jamais dans la couleur de la série)
    ctx.font = '400 22px Inter';
    let lx = X0;
    REF.MOODS.forEach((m) => {
      const pct = (s.parts.find((p) => p.mood === m.key) || { pct: 0 }).pct;
      const label = `${m.label} ${pct} %`;
      const w = 30 + ctx.measureText(label).width + 30;
      if (lx + w > W - X0) { lx = X0; y += 40; }
      roundRect(ctx, lx, y - 20, 22, 22, 6); ctx.fillStyle = m.color; ctx.fill();
      if (glyphs[m.key]) { ctx.globalAlpha = 0.85; ctx.drawImage(glyphs[m.key], lx + 4, y - 16, 14, 14); ctx.globalAlpha = 1; }
      ctx.fillStyle = INK_SOFT; ctx.fillText(label, lx + 32, y - 2);
      lx += w;
    });
    y += 96;

    // Trois repères
    const col = (W - X0 * 2) / 3;
    const stat = (i, big, small, mood) => {
      const x = X0 + i * col;
      ctx.fillStyle = INK; ctx.font = '500 64px Lora';
      if (mood) {
        roundRect(ctx, x, y - 46, 48, 48, 12); ctx.fillStyle = UI.moodOf(mood).color; ctx.fill();
        if (glyphs[mood]) { ctx.globalAlpha = 0.9; ctx.drawImage(glyphs[mood], x + 10, y - 36, 28, 28); ctx.globalAlpha = 1; }
        ctx.fillStyle = INK; ctx.font = '400 34px Lora'; ctx.fillText(big, x + 62, y - 10);
      } else ctx.fillText(big, x, y);
      ctx.fillStyle = MUTED; ctx.font = '400 22px Inter';
      ctx.fillText(small, x, y + 40);
    };
    stat(0, String(s.days), `jour${s.days > 1 ? 's' : ''} sous le ciel`);
    if (s.top) stat(1, UI.moodOf(s.top.mood).label, 'humeur la plus présente', s.top.mood);
    stat(2, cap(monthName(s.year, s.bestMonth)), 'mois le plus présent');
    y += 136;

    // Saisons
    ctx.fillStyle = MUTED; ctx.font = '600 20px Inter';
    spaced(ctx, 'MES SAISONS', X0, y, 2);
    y += 44;
    const sw = (W - X0 * 2 - 3 * 16) / 4;
    s.seasons.forEach((se, i) => {
      const x = X0 + i * (sw + 16);
      roundRect(ctx, x, y - 32, sw, 74, 16);
      ctx.fillStyle = 'rgba(30,41,59,0.75)'; ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.2)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = MUTED; ctx.font = '400 20px Inter'; ctx.fillText(se.name, x + 18, y - 4);
      if (se.mood) {
        const m = UI.moodOf(se.mood);
        roundRect(ctx, x + 18, y + 10, 20, 20, 5); ctx.fillStyle = m.color; ctx.fill();
        ctx.fillStyle = INK; ctx.font = '400 22px Inter'; ctx.fillText(m.label, x + 46, y + 28);
      } else { ctx.fillStyle = FAINT; ctx.font = 'italic 400 22px Lora'; ctx.fillText('—', x + 18, y + 28); }
    });

    // Pied de page
    ctx.fillStyle = INK_SOFT; ctx.font = 'italic 400 26px Lora';
    ctx.textAlign = 'center';
    ctx.fillText('Aucune couleur n\'est meilleure qu\'une autre : c\'est simplement mon ciel.', W / 2, H - 92);
    ctx.fillStyle = FAINT; ctx.font = '400 20px Inter';
    ctx.fillText('observatoire.2gether-asso.fr', W / 2, H - 52);
    ctx.textAlign = 'left';
  }

  // ——— Fenêtre ———
  // snapshot : un récap archivé, tel que renvoyé par Api.journal.recaps().
  async function open(snapshot) {
    const s = fromSnapshot(snapshot);
    const year = s.year;
    const top = s.top ? UI.moodOf(s.top.mood).label : '—';
    const canShare = !!navigator.canShare;
    UI.modal({
      title: `Ton récap ${year}`,
      className: 'modal-recap',
      body: `
        <div class="recap-preview"><canvas aria-hidden="true"></canvas><span class="loader"></span></div>
        <p class="sr-only">En ${year} : ${s.days} jours sous le ciel. Humeur la plus présente : ${top}. Mois le plus présent : ${monthName(year, s.bestMonth)}.
          Répartition : ${s.parts.map((p) => `${UI.moodOf(p.mood).label} ${p.pct} %`).join(', ')}.
          Saisons : ${s.seasons.map((x) => `${x.name} ${x.mood ? UI.moodOf(x.mood).label : 'sans étoile'}`).join(', ')}.</p>
        <p class="form-note">${UI.icon('lock')} L'image est créée sur ton appareil : rien n'est envoyé. Elle montre seulement tes couleurs, jamais tes mots.</p>
        <div class="modal-actions">
          ${canShare ? `<button class="btn" data-share>${UI.icon('spark')} Partager</button>` : ''}
          <button class="btn btn-gold" data-save>Exporter le récap</button>
        </div>`,
      onMount: async (m) => {
        const canvas = m.querySelector('canvas');
        try { await draw(canvas, s); } catch (err) { UI.toast('L\'image n\'a pas pu être dessinée.'); console.error(err); }
        m.querySelector('.recap-preview').classList.add('ready');
        const fileName = `mon-annee-${year}-observatoire.png`;
        const blob = () => new Promise((r) => canvas.toBlob(r, 'image/png'));
        m.querySelector('[data-save]').addEventListener('click', async () => {
          const url = URL.createObjectURL(await blob());
          const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          UI.sparkle(m.querySelector('[data-save]'));
        });
        const share = m.querySelector('[data-share]');
        if (share) {
          share.addEventListener('click', async () => {
            const file = new File([await blob()], fileName, { type: 'image/png' });
            if (navigator.canShare({ files: [file] })) {
              try { await navigator.share({ files: [file], title: `Mon année ${year}` }); } catch { /* partage annulé */ }
            } else UI.toast('Le partage n\'est pas disponible ici : enregistre plutôt l\'image.');
          });
        }
      },
    });
  }

  return { fromSnapshot, draw, open };
})();
