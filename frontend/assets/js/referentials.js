// Référentiels de la plateforme (doivent rester alignés avec api/src/lib/domain.js et les CHECK du schéma SQL).
window.REF = {
  // Couleurs validées pour les graphiques sur fond sombre (OKLCH L 0.55–0.69, C ≥ 0.10, contraste ≥ 3:1,
  // toutes paires distinctes en vision normale). L'écart pour certains daltonismes reste dans la zone 6–8 :
  // chaque humeur porte donc aussi un symbole (glyph), utilisé partout où les couleurs sont côte à côte.
  MOODS: [
    { key: 'soleil', label: 'Soleil doux', color: '#BD9536', glyph: '<circle cx="5" cy="5" r="2.1" fill="currentColor"/>' },
    { key: 'brume',  label: 'Brume',       color: '#BE6F96', glyph: '<path d="M2.2 4h5.6M2.2 6.4h5.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>' },
    { key: 'pluie',  label: 'Pluie calme', color: '#4AA3D2', glyph: '<path d="M6.4 2.4 3.6 7.6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>' },
    { key: 'vent',   label: 'Vent léger',  color: '#308E63', glyph: '<path d="M1.8 5.6c1.1-1.5 2.1-1.5 3.2 0s2.1 1.5 3.2 0" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>' },
    { key: 'nuit',   label: 'Nuit claire', color: '#6B61C4', glyph: '<path d="M6.6 2.3a2.9 2.9 0 1 0 0 5.4 3.4 3.4 0 0 1 0-5.4z" fill="currentColor"/>' },
  ],

  // Thèmes proposés par l'association pour la Poste céleste.
  THEMES: [
    { id: 'pluie',   label: "Ce qui m'apaise quand il pleut",   hint: 'Pour les jours gris' },
    { id: 'monde',   label: "Un monde ou un jeu qui m'inspire", hint: 'Livres, jeux, films, univers' },
    { id: 'rien',    label: 'Discuter doucement de rien',       hint: 'Sans enjeu, juste écrire' },
    { id: 'semaine', label: 'Les petites choses de la semaine', hint: 'Ce qui a compté, même un peu' },
    { id: 'musique', label: 'Une musique qui me suit',          hint: 'Celle qui revient toujours' },
  ],

  NEEDS: [
    { key: 'calme',   label: 'Besoin de calme',  color: '#8DB4E8', hint: 'Pour poser les épaules' },
    { key: 'energie', label: "Panne d'énergie",  color: '#F5D58A', hint: 'Pour rallumer une petite flamme' },
    { key: 'tete',    label: 'Tête trop pleine', color: '#C4B5FD', hint: 'Pour faire un peu de place' },
    { key: 'evasion', label: "Envie d'évasion",  color: '#9FDCCB', hint: 'Pour partir sans bouger' },
  ],

  CATEGORIES: [
    { key: 'musique',  label: 'Un morceau' },
    { key: 'film',     label: 'Un film' },
    { key: 'recette',  label: 'Une recette simple' },
    { key: 'exercice', label: 'Un petit exercice' },
    { key: 'pensee',   label: 'Une pensée' },
  ],

  // Lignes d'écoute affichées dans le profil et après un contenu mis en quarantaine.
  HELP: [
    { name: '3114', desc: 'Numéro national de prévention du suicide · 24 h/24, 7 j/7, gratuit', tel: '3114' },
    { name: 'Fil Santé Jeunes', desc: '0 800 235 236 · anonyme et gratuit, tous les jours de 9 h à 23 h', tel: '0800235236' },
    { name: 'SOS Amitié', desc: '09 72 39 40 50 · écoute 24 h/24', tel: '0972394050' },
    { name: 'Urgence', desc: 'SAMU 15 · numéro européen 112', tel: '112' },
  ],
};
