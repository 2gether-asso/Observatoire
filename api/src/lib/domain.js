// Référentiels et règles métier partagées (miroir de frontend/assets/js/mock-data.js).
import { randomInt } from 'node:crypto';

export const MOODS = ['soleil', 'brume', 'pluie', 'vent', 'nuit'];
export const TARGET_TYPES = ['star', 'letter', 'question', 'answer', 'remedy'];
export const TARGET_TABLES = {
  star: { table: 'sky_stars', author: 'user_id', text: 'thought' },
  letter: { table: 'letters', author: 'sender_id', text: 'body' },
  question: { table: 'echo_questions', author: 'user_id', text: 'question' },
  answer: { table: 'echo_answers', author: 'user_id', text: 'answer' },
  remedy: { table: 'apothecary_remedies', author: 'user_id', text: "title || ' — ' || body" },
};

// ——— Pseudonymes éphémères ———
const ASTRES = ['Nébuleuse', 'Comète', 'Aurore', 'Pléiade', 'Céphée', 'Andromède', 'Orion', 'Lyre', 'Cassiopée', 'Véga',
  'Altaïr', 'Sirius', 'Polaris', 'Draco', 'Antarès', 'Hydra', 'Cygne', 'Persée', 'Capella', 'Rigel'];
const PLUME_A = ['Plume', 'Encre', 'Sillage', 'Brise', 'Ondée', 'Lueur', 'Murmure', 'Givre', 'Papier', 'Halo'];
const PLUME_B = ["d'Orion", 'de Lyra', 'de Véga', "d'Hydra", 'de Cygne', "d'Andromède", 'de Persée', 'de Capella', "d'Altaïr", 'de Céphée'];
const pick = (a) => a[randomInt(a.length)];
export const astre = () => `${pick(ASTRES)} #${2 + randomInt(40)}`;
export const plume = () => `${pick(PLUME_A)} ${pick(PLUME_B)}`;
export const herboriste = () => `Herboriste #${2 + randomInt(40)}`;

// ——— Filtre de détresse (appliqué avant insertion) ———
const SENSITIVE = ['suicid', 'me tuer', 'me foutre en l air', 'en finir', 'envie de mourir', 'veux mourir',
  'plus envie de vivre', 'me faire du mal', 'scarif', 'tout arreter', 'disparaitre pour toujours'];
const normalize = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');
export const isSensitive = (...texts) => texts.some((t) => { const n = normalize(t); return SENSITIVE.some((k) => n.includes(k)); });

export const HELP = [
  { name: '3114', desc: 'Numéro national de prévention du suicide · 24 h/24, 7 j/7, gratuit', tel: '3114' },
  { name: 'Fil Santé Jeunes', desc: '0 800 235 236 · anonyme et gratuit, tous les jours de 9 h à 23 h', tel: '0800235236' },
  { name: 'SOS Amitié', desc: '09 72 39 40 50 · écoute 24 h/24', tel: '0972394050' },
  { name: 'Urgence', desc: 'SAMU 15 · numéro européen 112', tel: '112' },
];

// ——— Météo collective : pourcentages arrondis dont la somme fait exactement 100 ———
export function weatherOf(counts) {
  const total = MOODS.reduce((a, m) => a + (counts[m] || 0), 0);
  if (!total) return { total: 0, parts: [], dominant: null };
  const raw = MOODS.map((m) => { const exact = ((counts[m] || 0) * 100) / total; return { mood: m, exact, pct: Math.floor(exact) }; });
  const rest = 100 - raw.reduce((a, p) => a + p.pct, 0);
  [...raw].sort((a, b) => (b.exact - b.pct) - (a.exact - a.pct)).slice(0, rest).forEach((p) => { p.pct += 1; });
  const parts = raw.filter((p) => p.pct > 0).sort((a, b) => b.pct - a.pct).map(({ mood, pct }) => ({ mood, pct }));
  return { total, parts, dominant: parts[0].mood };
}

// Erreur métier renvoyée au front sous la forme { error: { code, message } }.
export class ApiError extends Error {
  constructor(status, code, message, extra = {}) { super(message); this.statusCode = status; this.code = code; this.extra = extra; }
}
