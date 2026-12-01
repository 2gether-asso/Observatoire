// Ambiance du ciel de fond : scintillement, constellations, étoiles filantes, poussière d'étoiles, aurores.
//
// L'intensité dépend du TAUX DE REMPLISSAGE du ciel :
//     taux = étoiles allumées sur les dernières 24 h / nombre total de membres (members_total, fourni par GET /api/sky)
// Comme chaque membre ne peut allumer qu'une étoile à la fois, ce taux correspond à la part de membres présents.
// Les paliers grandissent donc avec la communauté au lieu d'être fixés en nombre d'étoiles.
//
//   1. Calme   (< 10 %)     : scintillement seul
//   2. Éveil   (10 à 25 %)  : constellations discrètes, étoiles filantes rares
//   3. Vivant  (25 à 45 %)  : constellations plus nombreuses, étoiles filantes régulières, poussière d'étoiles dorée
//   4. Aurore  (≥ 45 %)     : aurores boréales vertes et violettes, pluies d'étoiles filantes
//
// Au sein d'un palier, l'intensité progresse en douceur (pas de saut brusque).
// Tout est désactivé ou figé avec prefers-reduced-motion.
window.Ambient = (() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const COLORS = ['255,255,255', '245,213,138', '196,181,253', '165,200,240'];

  const TIERS = [
    { key: 'calme',  label: 'Calme',  min: 0 },
    { key: 'eveil',  label: 'Éveil',  min: 0.10 },
    { key: 'vivant', label: 'Vivant', min: 0.25 },
    { key: 'aurore', label: 'Aurore', min: 0.45 },
  ];
  const FULL = 0.70; // au-delà, l'aurore est à son maximum

  let stars = 0, members = 1, focus = 1;
  let ratio = 0, tier = 0, progress = 0; // progress : avancement (0 → 1) à l'intérieur du palier
  let canvas, ctx, dots = [], shooting = [], motes = [];
  let nextShoot = Infinity, lastDraw = 0, lastFrame = 0, resizeTimer;

  const level = () => TIERS[tier].key;

  function apply() {
    ratio = stars / Math.max(1, members);
    tier = TIERS.reduce((acc, t, i) => (ratio >= t.min ? i : acc), 0);
    const lo = TIERS[tier].min, hi = tier < TIERS.length - 1 ? TIERS[tier + 1].min : FULL;
    progress = Math.max(0, Math.min(1, (ratio - lo) / (hi - lo)));

    // Aurores uniquement au dernier palier : elles apparaissent à 45 % et s'intensifient jusqu'à 70 %.
    const aurora = tier === 3 ? 0.45 + 0.55 * progress : 0;
    const root = document.documentElement;
    root.style.setProperty('--aurora', (aurora * (focus === 1 ? 0.7 : 0.42)).toFixed(3));
    root.style.setProperty('--life', ((tier + progress) / TIERS.length).toFixed(3));
    document.body.dataset.sky = level();
    scheduleShoot();
    syncMotes();
  }

  // ——— Étoiles filantes ———
  function scheduleShoot() {
    if (reduce.matches || tier === 0) { nextShoot = Infinity; return; }
    // Intervalle moyen par palier (début → fin du palier), en secondes.
    const ranges = { 1: [30, 20], 2: [16, 10], 3: [9, 5] };
    const [a, b] = ranges[tier];
    const mean = (a + (b - a) * progress) * 1000 / (focus === 1 ? 1 : 0.5);
    nextShoot = performance.now() + mean * (0.4 + Math.random() * 1.2);
  }

  function spawnShoot(t, opts = {}) {
    const w = innerWidth, h = innerHeight;
    const dir = Math.random() < 0.7 ? 1 : -1;
    const angle = ((16 + Math.random() * 24) * Math.PI) / 180;
    const speed = 0.55 + Math.random() * 0.45; // px/ms
    shooting.push({
      x: dir === 1 ? Math.random() * w * 0.65 : w * 0.35 + Math.random() * w * 0.65,
      y: Math.random() * h * 0.45,
      vx: Math.cos(angle) * speed * dir, vy: Math.sin(angle) * speed,
      born: t, dur: 900 + Math.random() * 800, len: 80 + Math.random() * 110,
      color: opts.color || (Math.random() < 0.6 ? COLORS[0] : COLORS[1 + Math.floor(Math.random() * 3)]),
    });
  }

  function drawShooting(t) {
    shooting = shooting.filter((s) => t - s.born < s.dur);
    for (const s of shooting) {
      const age = t - s.born, p = age / s.dur;
      const a = Math.sin(p * Math.PI);
      const hx = s.x + s.vx * age, hy = s.y + s.vy * age;
      const v = Math.hypot(s.vx, s.vy);
      const tx = hx - (s.vx / v) * s.len * (0.4 + 0.6 * a), ty = hy - (s.vy / v) * s.len * (0.4 + 0.6 * a);
      const g = ctx.createLinearGradient(tx, ty, hx, hy);
      g.addColorStop(0, `rgba(${s.color},0)`);
      g.addColorStop(1, `rgba(${s.color},${(0.85 * a).toFixed(3)})`);
      ctx.strokeStyle = g; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, 6);
      glow.addColorStop(0, `rgba(${s.color},${(0.9 * a).toFixed(3)})`);
      glow.addColorStop(1, `rgba(${s.color},0)`);
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(hx, hy, 6, 0, 6.283); ctx.fill();
    }
  }

  // ——— Poussière d'étoiles (lucioles lentes) ———
  function newMote(anywhere) {
    return {
      x: Math.random() * innerWidth,
      y: anywhere ? Math.random() * innerHeight : innerHeight + 10,
      r: 0.6 + Math.random() * 1.1, vy: -(0.006 + Math.random() * 0.012),
      sway: 10 + Math.random() * 24, phase: Math.random() * 6.28, freq: 0.0003 + Math.random() * 0.0005,
      color: Math.random() < 0.65 ? COLORS[1] : COLORS[2], alpha: 0.15 + Math.random() * 0.35,
    };
  }
  function syncMotes() {
    // Poussière d'étoiles à partir du palier « Vivant » : 4 → 14 au palier 3, 14 → 24 au palier 4.
    const base = tier === 2 ? 4 + 10 * progress : tier === 3 ? 14 + 10 * progress : 0;
    const target = reduce.matches ? 0 : Math.round(base * (focus === 1 ? 1 : 0.5));
    while (motes.length < target) motes.push(newMote(true));
    if (motes.length > target) motes.length = target;
  }
  function drawMotes(t, dt) {
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.y += m.vy * dt;
      if (m.y < -10) { motes[i] = newMote(false); continue; }
      const x = m.x + Math.sin(t * m.freq + m.phase) * m.sway;
      const fade = Math.min(1, (innerHeight - m.y) / 120, m.y / 120);
      const a = m.alpha * Math.max(0, fade) * (0.7 + 0.3 * Math.sin(t * 0.002 + m.phase));
      const g = ctx.createRadialGradient(x, m.y, 0, x, m.y, m.r * 4);
      g.addColorStop(0, `rgba(${m.color},${a.toFixed(3)})`);
      g.addColorStop(1, `rgba(${m.color},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, m.y, m.r * 4, 0, 6.283); ctx.fill();
    }
  }

  // ——— Fond étoilé ———
  function size() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    canvas.style.width = `${innerWidth}px`; canvas.style.height = `${innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round((innerWidth * innerHeight) / 5200);
    dots = Array.from({ length: n }, () => ({
      x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: Math.random() * 0.9 + 0.2,
      a: Math.random() * 0.45 + 0.1, s: Math.random() * 0.0009 + 0.0002, p: Math.random() * 6.28,
    }));
    draw(performance.now(), 0);
  }

  function draw(t, dt) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const amp = 0.35 + 0.05 * (tier + progress); // le scintillement s'accentue un peu avec la vie du ciel
    for (const d of dots) {
      const a = reduce.matches ? d.a : d.a * (1 - amp + amp * Math.sin(t * d.s + d.p));
      ctx.fillStyle = `rgba(226,232,240,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.283); ctx.fill();
    }
    if (motes.length) drawMotes(t, dt);
    if (shooting.length) drawShooting(t);
  }

  function loop(t) {
    const dt = Math.min(64, t - lastFrame || 16);
    lastFrame = t;
    if (!document.hidden && !reduce.matches) {
      if (t >= nextShoot) {
        spawnShoot(t);
        if (tier === 3 && Math.random() < 0.25 + 0.2 * progress) setTimeout(() => spawnShoot(performance.now()), 300 + Math.random() * 900);
        scheduleShoot();
      }
      const busy = shooting.length || motes.length;
      if (busy || t - lastDraw > 90) { draw(t, busy ? dt : t - lastDraw); lastDraw = t; }
    }
    requestAnimationFrame(loop);
  }

  function init() {
    canvas = document.getElementById('starfield');
    ctx = canvas.getContext('2d');
    addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(size, 200); });
    reduce.addEventListener('change', () => { apply(); draw(performance.now(), 0); });
    size();
    apply();
    requestAnimationFrame(loop);
  }

  return {
    init,
    TIERS,
    level,
    tierIndex: () => tier,
    ratio: () => ratio,
    // n étoiles allumées sur 24 h, total = nombre de membres de la plateforme.
    setSky(n, total) { stars = n; members = total || 1; apply(); },
    // Ratio imposé (écran de connexion, aperçu).
    setRatio(r, total = 100) { stars = Math.round(r * total); members = total; apply(); },
    setFocus(f) { if (f !== focus) { focus = f; apply(); } },
    // Une étoile filante dorée pour saluer une étoile qu'on vient d'allumer.
    celebrate() { if (!reduce.matches) spawnShoot(performance.now(), { color: COLORS[1] }); },
  };
})();
