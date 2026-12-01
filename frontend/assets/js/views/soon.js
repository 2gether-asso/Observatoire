// Page d'attente pour un module pas encore ouvert (voir Api.available).
window.SoonView = {
  TEXTS: {
    poste: { icon: 'letter', title: 'La Poste céleste', line: 'Les premières enveloppes sont en train d\'être pliées.', more: 'Bientôt, tu pourras écrire des lettres anonymes à un·e autre membre, au rythme lent du courrier.' },
    echos: { icon: 'echo', title: 'Le Mur des Échos', line: 'Le mur attend ses premières questions.', more: 'Bientôt, tu pourras poser des questions ouvertes et déposer des réponses anonymes, sans likes ni classement.' },
    apothicaire: { icon: 'flask', title: 'L\'Apothicairerie poétique', line: 'Les flacons sont en train d\'être remplis.', more: 'Bientôt, tu pourras tirer un petit remède écrit par un·e autre membre, et composer le tien.' },
    moderation: { icon: 'shield', title: 'L\'espace de modération', line: 'Les outils de l\'équipe arrivent avec la prochaine étape.', more: 'File de relecture, signalements, journal et levée d\'anonymat encadrée.' },
  },

  async mount(host, module) {
    const t = this.TEXTS[module] || { icon: 'star', title: 'Bientôt', line: 'Cette partie du ciel s\'allume bientôt.', more: '' };
    const { icon } = UI;
    host.innerHTML = `
      <section class="soon">
        <span class="soon-orb" aria-hidden="true">${icon(t.icon)}</span>
        <p class="eyebrow">Bientôt</p>
        <h1>${t.title}</h1>
        <p class="soon-line">${t.line}</p>
        <p class="muted">${t.more}</p>
        <a class="btn btn-gold" href="#/ciel">${icon('star')} Retourner au ciel</a>
      </section>`;
  },
};
