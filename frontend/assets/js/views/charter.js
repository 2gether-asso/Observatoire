// Charte de la plateforme (règles de vie + informations RGPD).
// Les passages <mark class="todo">…</mark> sont à compléter par le bureau de l'association avant la mise en production.
// Toute modification de fond doit incrémenter CHARTER.version : les membres devront alors l'accepter à nouveau.
window.CHARTER = {
  version: '1.0',
  date: '1er décembre 2026',
  sections: [
    {
      id: 'esprit',
      title: "L'esprit du lieu",
      html: `
        <p>L'Observatoire est un espace calme, anonyme et sans compétition, réservé aux membres de l'association 2gether. On y vient pour déposer une pensée, écrire une lettre, garder la trace de ses humeurs pour faire le point, ou partager un petit remède, sans pression et sans jugement.</p>
        <p>Il n'y a ici ni likes publics, ni classement, ni débat. Chaque personne y apparaît sous un nom d'astre ou de plume éphémère. En entrant, tu t'engages à préserver ce calme pour toi et pour les autres.</p>`,
    },
    {
      id: 'acces',
      title: 'Qui peut entrer',
      html: `
        <p>L'accès est réservé aux membres du serveur Discord de l'association qui ont le rôle <strong>Membre Vérifié</strong>, et âgés d'au moins 18 ans. Ce rôle est vérifié à chaque connexion, et une session dure au plus 12 heures : s'il est retiré, l'accès se referme automatiquement à la connexion suivante.</p>
        <p>Ton compte est personnel. Ne le prête pas, et ne partage pas ta session.</p>`,
    },
    {
      id: 'conduite',
      title: 'Ce que tu t\'engages à respecter',
      html: `
        <ul>
          <li><strong>Le respect</strong> : pas d'insulte, de moquerie, de harcèlement, de propos haineux ou discriminatoires.</li>
          <li><strong>L'anonymat des autres</strong> : ne cherche pas à deviner ni à révéler qui se cache derrière un nom d'astre, et ne partage pas tes informations personnelles (nom, adresse, école, réseaux…) ni celles de quelqu'un d'autre.</li>
          <li><strong>La confidentialité</strong> : ce qui est écrit ici reste ici. Pas de capture d'écran ni de copie diffusée ailleurs.</li>
          <li><strong>Des contenus adaptés</strong> : rien de sexuel, de violent, d'illégal, ni de publicité ou de spam.</li>
          <li><strong>La bienveillance</strong> : écris comme si la personne en face traversait une journée difficile. C'est peut-être le cas.</li>
        </ul>`,
    },
    {
      id: 'moderation',
      title: 'Modération et sanctions',
      html: `
        <p>Une petite équipe de bénévoles de l'association veille sur la plateforme. Certains contenus sont relus avant publication (questions des Échos, remèdes de l'Apothicairerie). Un filtre repère aussi les mots qui peuvent signaler une détresse : le contenu est alors mis de côté pour être relu par une personne, et des ressources d'aide te sont proposées. Ton carnet du ciel fait exception : il reste privé, rien n'est transmis à l'équipe, et seules les ressources d'aide te sont proposées.</p>
        <p>Tu peux à tout moment <strong>signaler</strong> un contenu (il est alors masqué pour toi), ou <strong>ne plus être mis·e en relation</strong> avec quelqu'un dans la Poste céleste.</p>
        <p>Selon la gravité, l'équipe peut masquer un contenu, t'adresser un avertissement, suspendre ton accès ou t'exclure de la plateforme. Si tu n'es pas d'accord avec une décision, tu peux en parler à l'équipe sur le serveur Discord de l'association.</p>`,
    },
    {
      id: 'anonymat',
      title: "L'anonymat, et ses limites",
      html: `
        <p>Les autres membres ne voient <strong>jamais</strong> ton pseudo ni ton avatar Discord. Pour que la modération reste possible, la plateforme conserve cependant le lien entre tes contenus et ton compte Discord. Ce lien n'est visible par personne au quotidien.</p>
        <p>Il peut être consulté (on parle de <strong>levée d'anonymat</strong>) uniquement dans ces cas :</p>
        <ul>
          <li>une personne semble en <strong>danger</strong> (toi ou quelqu'un d'autre), et l'équipe a besoin de pouvoir lui proposer de l'aide ;</li>
          <li>un <strong>manquement grave</strong> à cette charte doit être sanctionné (harcèlement, menaces, contenus illégaux…) ;</li>
          <li>une <strong>obligation légale</strong>, par exemple une demande d'une autorité judiciaire.</li>
        </ul>
        <p>Seul·es les <strong>administrateur·rices</strong> de l'association peuvent lever l'anonymat. Ils et elles doivent indiquer un motif à chaque fois, et chaque levée est inscrite dans un <strong>journal</strong> consultable par toute l'équipe de modération. La levée révèle ton pseudo et ton identifiant Discord, jamais plus. Tu en seras informé·e, sauf si cela compromet ta sécurité, celle d'autrui ou une procédure en cours.</p>`,
    },
    {
      id: 'aide',
      title: 'Si ça ne va pas',
      html: `
        <p>L'Observatoire n'est pas un service d'urgence et l'équipe n'est pas composée de professionnel·les de santé. Si tu traverses un moment très difficile, ces lignes sont gratuites, anonymes, et des personnes formées t'écoutent :</p>
        <ul>
          <li><strong>3114</strong> : numéro national de prévention du suicide, 24 h/24, 7 j/7 ;</li>
          <li><strong>Fil Santé Jeunes</strong> : 0 800 235 236, tous les jours de 9 h à 23 h ;</li>
          <li><strong>SOS Amitié</strong> : 09 72 39 40 50, 24 h/24 ;</li>
          <li>en cas d'urgence : <strong>15</strong> (SAMU) ou <strong>112</strong>.</li>
        </ul>`,
    },
    {
      id: 'donnees',
      title: 'Tes données personnelles (RGPD)',
      html: `
        <h3>Qui est responsable de tes données ?</h3>
        <p>L'association <strong>2gether</strong>, 18 allée des Sophoras, 34070 Montpellier, est responsable du traitement. Pour toute question ou demande : rgpd@2gether-asso.fr.</p>

        <h3>Ce que nous collectons</h3>
        <ul>
          <li><strong>Ton identité Discord</strong> : identifiant, pseudo et rôles sur le serveur de l'association, récupérés au moment de la connexion ;</li>
          <li><strong>Des informations techniques</strong> : date d'inscription et de dernière visite ;</li>
          <li><strong>Ce que tu publies</strong> : étoiles, lettres, questions, réponses, remèdes ;</li>
          <li><strong>Ton carnet du ciel</strong>, seulement si tu choisis de le tenir : l'humeur et le petit mot des étoiles que tu gardes et de tes notes du jour, jour après jour. Chaque 1er janvier, un <strong>récap de l'année écoulée</strong> est archivé (tes couleurs jour par jour et des totaux, jamais tes mots), pour que tu puisses suivre ton évolution d'une année sur l'autre. L'image du récap est dessinée sur ton appareil : rien n'est envoyé pour la créer ;</li>
          <li><strong>Tes réglages de protection</strong> : personnes bloquées, contenus masqués, signalements envoyés ;</li>
          <li><strong>Le suivi de la modération</strong> : statut des contenus, signalements reçus, suspensions, et journal des levées d'anonymat.</li>
        </ul>
        <p>Nous ne collectons <strong>pas</strong> ton adresse e-mail, ton mot de passe, ton avatar, ni tes messages Discord. Il n'y a ni publicité, ni traceur, ni revente de données, ni service tiers de mesure d'audience.</p>

        <h3>Pourquoi, et sur quelle base</h3>
        <ul>
          <li><strong>Faire fonctionner la plateforme</strong> pour les membres de l'association (connexion, publications, correspondances) : c'est la mise en œuvre du service que l'association offre à ses membres ;</li>
          <li><strong>Tenir ton carnet du ciel</strong> : uniquement avec ton <strong>accord explicite</strong>, que tu peux retirer à tout moment. Un historique d'humeurs peut toucher à ta santé : il n'est donc jamais tenu sans toi ;</li>
          <li><strong>Assurer la sécurité et la modération</strong> (filtrage, signalements, sanctions, levée d'anonymat) : c'est l'intérêt légitime de l'association à protéger ses membres ;</li>
          <li><strong>Protéger une personne en danger</strong> : c'est la sauvegarde de ses intérêts vitaux ;</li>
          <li><strong>Répondre à une obligation légale</strong>, par exemple une réquisition judiciaire.</li>
        </ul>

        <h3>Combien de temps nous les gardons</h3>
        <table class="charter-table">
          <thead><tr><th>Donnée</th><th>Durée de conservation</th></tr></thead>
          <tbody>
            <tr><td>Étoiles du Ciel</td><td>24 heures, puis suppression automatique</td></tr>
            <tr><td>Lettres de la Poste céleste</td><td>tant que le fil est ouvert, puis 6 mois après sa clôture</td></tr>
            <tr><td>Carnet du ciel (privé)</td><td>jusqu'à ce que tu effaces une entrée ou tout le carnet, ou que ton compte soit effacé</td></tr>
            <tr><td>Récaps annuels du carnet (privés)</td><td>sans limite de durée tant que ton compte existe, pour suivre ton évolution ; tu peux effacer un récap ou tous à tout moment (un récap effacé n'est jamais recréé sans ton accord), et ils disparaissent avec ton compte</td></tr>
            <tr><td>Questions, réponses, remèdes</td><td>tant que ton compte existe</td></tr>
            <tr><td>Signalements</td><td> 12 mois après leur traitement</td></tr>
            <tr><td>Journal de modération (levées d'anonymat, suspensions, effacements de compte)</td><td> 12 mois </td></tr>
            <tr><td>Compte</td><td>jusqu'à ta demande d'effacement, ou après 24 mois sans connexion</td></tr>
            <tr><td>Sauvegardes de sécurité</td><td> 30 jours glissants, chiffrées</td></tr>
          </tbody>
        </table>

        <h3>Qui peut y accéder</h3>
        <p>Les autres membres ne voient que tes contenus publiés, sous un nom d'astre éphémère. L'équipe de modération voit les contenus à relire et les signalements, sans ton identité. Seul·es les administrateur·rices peuvent lever l'anonymat, dans les conditions décrites plus haut. Tes données sont hébergées sur un serveur appartenant à l'association, situé en France et administré par ses bénévoles. Les pages du site, qui ne contiennent aucune donnée personnelle, sont servies par GitHub Pages (GitHub Inc., 88 Colin P Kelly Jr St, San Francisco, CA 94107, États-Unis) : comme tout hébergeur web, GitHub reçoit l'adresse IP des visiteurs lorsqu'il affiche le site. Discord intervient uniquement pour vérifier ton identité et ton rôle à la connexion.</p>

        <h3>Comment nous les protégeons</h3>
        <p>Tous les échanges sont chiffrés (HTTPS). L'accès aux serveurs et à la base de données est limité à quelques personnes de l'association. Les sauvegardes sont chiffrées. Ton carnet du ciel n'est visible que par toi : ni les autres membres, ni l'équipe de modération, ni les administrateur·rices n'y ont accès depuis la plateforme, même en cas de levée d'anonymat.</p>

        <h3>Cookies</h3>
        <p>La plateforme utilise un seul cookie, indispensable pour garder ta session ouverte. Il n'y a aucun cookie publicitaire ni de mesure d'audience : aucun consentement n'est donc demandé. Les polices de caractères sont hébergées sur nos propres serveurs, pour qu'aucune donnée ne parte vers un service tiers.</p>

        <h3>Tes droits</h3>
        <p>Tu peux demander à <strong>accéder</strong> à tes données, les <strong>rectifier</strong>, les <strong>effacer</strong>, en <strong>limiter</strong> l'utilisation, t'y <strong>opposer</strong>, ou les <strong>récupérer</strong> dans un format lisible. Le plus simple : depuis ton profil, le bouton « Télécharger mes données » te donne immédiatement une copie de tout ce que tu as écrit (format JSON), et le bouton « Demander l'effacement de mes données » transmet ta demande à l'équipe. Pour le reste, écris à l'adresse de contact ci-dessus. Nous répondons dans un délai d'<strong>un mois</strong> au plus.</p>
        <p>Si tu estimes que tes droits ne sont pas respectés, tu peux adresser une réclamation à la <strong>CNIL</strong> (<a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener noreferrer">cnil.fr/plaintes</a>).</p>`,
    },
    {
      id: 'evolution',
      title: 'Évolution de cette charte',
      html: `
        <p>Cette charte peut évoluer. Si un changement important est apporté, il te sera présenté à ta prochaine connexion et tu devras l'accepter à nouveau pour continuer.</p>`,
    },
  ],
};

window.CharterView = {
  // mode : 'read' (page normale) | 'accept' (écran d'acceptation après connexion) | 'public' (avant connexion)
  async mount(host, mode = 'read') {
    const { icon } = UI;
    const c = window.CHARTER;
    host.classList.add('charter-view');
    host.innerHTML = `
      ${mode === 'read' ? `<a href="#/profil" class="back">${icon('back')} Profil</a>` : ''}
      ${mode === 'public' ? `<a href="#/" class="back">${icon('back')} Retour</a>` : ''}
      <header class="page-head">
        <p class="eyebrow">${icon('shield')} Charte de la plateforme · version ${c.version} du ${c.date}</p>
        <h1>${mode === 'accept' ? 'Avant d\'entrer dans le ciel' : 'La charte de l\'Observatoire'}</h1>
        <p class="lede">${mode === 'accept'
          ? 'Prends quelques minutes pour lire ces règles. Elles protègent le calme du lieu, ton anonymat et tes données.'
          : 'Les règles de vie de la plateforme, et la façon dont nous prenons soin de tes données.'}</p>
      </header>
      <nav class="charter-toc glass" aria-label="Sommaire">
        <ol>${c.sections.map((s) => `<li><a href="#" data-goto="${s.id}">${s.title}</a></li>`).join('')}</ol>
      </nav>
      <article class="charter">
        ${c.sections.map((s, i) => `<section id="charte-${s.id}"><h2><span class="charter-n">${i + 1}</span>${s.title}</h2>${s.html}</section>`).join('')}
      </article>
      ${mode === 'accept' ? `
        <form class="charter-accept glass">
          <label class="choice"><input type="checkbox" name="ok"><span>J'ai lu la charte et je m'engage à la respecter.</span></label>
          <div class="row-actions">
            <button type="button" class="btn btn-ghost" data-action="decline">Me déconnecter</button>
            <button class="btn btn-gold" disabled>Entrer dans l'Observatoire</button>
          </div>
        </form>` : ''}`;

    host.addEventListener('click', (e) => {
      const g = e.target.closest('[data-goto]');
      if (g) {
        e.preventDefault();
        document.getElementById(`charte-${g.dataset.goto}`).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      }
    });

    if (mode === 'accept') {
      const form = host.querySelector('.charter-accept');
      const btn = form.querySelector('.btn-gold');
      form.addEventListener('change', () => { btn.disabled = !form.ok.checked; });
      form.querySelector('[data-action="decline"]').addEventListener('click', () => { Api.auth.logout(); App.route(); });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        btn.disabled = true;
        try { await Api.me.acceptCharter(c.version); UI.toast('Bienvenue sous le ciel.'); App.route(); }
        catch (err) { UI.toast(err.message); btn.disabled = false; }
      });
    }
  },
};
