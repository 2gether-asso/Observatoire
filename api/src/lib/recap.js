// Récap annuel du Carnet du ciel : un instantané archivé une fois l'année terminée.
// Il ne contient que des couleurs et des totaux (jamais les mots), pour pouvoir redessiner l'image
// et suivre l'évolution d'une année sur l'autre, même si les entrées quotidiennes sont effacées ensuite.
import { MOODS, weatherOf } from './domain.js';

export const MOOD_CODE = { soleil: 's', brume: 'b', pluie: 'p', vent: 'v', nuit: 'n' };
const SEASONS = [
  { key: 'hiver', months: [0, 1, 11] },
  { key: 'printemps', months: [2, 3, 4] },
  { key: 'ete', months: [5, 6, 7] },
  { key: 'automne', months: [8, 9, 10] },
];

const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const dayOfYear = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5);
};
const top = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1] || MOODS.indexOf(a[0]) - MOODS.indexOf(b[0]))[0]?.[0] ?? null;

// entries : [{ day: 'AAAA-MM-JJ', mood, created_at }] d'une seule année, triées par jour puis heure.
export function computeRecap(year, entries) {
  const counts = {};
  const months = Array.from({ length: 12 }, () => ({}));
  const grid = Array(isLeap(year) ? 366 : 365).fill('.');
  const daysPerMonth = Array(12).fill(0);
  const seen = new Set();
  for (const e of entries) {
    counts[e.mood] = (counts[e.mood] || 0) + 1;
    const m = Number(e.day.slice(5, 7)) - 1;
    months[m][e.mood] = (months[m][e.mood] || 0) + 1;
    grid[dayOfYear(e.day)] = MOOD_CODE[e.mood]; // la dernière entrée du jour colore la case
    if (!seen.has(e.day)) { seen.add(e.day); daysPerMonth[m] += 1; }
  }
  const seasons = Object.fromEntries(SEASONS.map((s) => {
    const c = {};
    s.months.forEach((m) => Object.entries(months[m]).forEach(([k, n]) => { c[k] = (c[k] || 0) + n; }));
    return [s.key, top(c)];
  }));
  const max = Math.max(...daysPerMonth);
  return {
    year,
    days: seen.size,
    entries: entries.length,
    counts,
    months,
    seasons,
    top_mood: top(counts),
    best_month: max > 0 ? daysPerMonth.indexOf(max) : null,
    grid: grid.join(''),
  };
}

// Forme renvoyée au front (avec la répartition en pourcentages dont la somme fait 100).
export const publicRecap = (r) => ({
  year: r.year, days: r.days, entries: r.entries, counts: r.counts, months: r.months, seasons: r.seasons,
  top_mood: r.top_mood, best_month: r.best_month, grid: r.grid, created_at: r.created_at,
  parts: weatherOf(r.counts).parts,
});
