/**
 * D-115 · Politique de confidentialité de CoachOS, version unique pour tous les espaces (texte en code, versionné).
 * Décrit ce que le code fait réellement : rien de plus, rien de moins. À relire par le fondateur avant de vrais élèves.
 * Les tables privacy_notices et privacy_notice_views du contrat restent réservées à un texte propre à chaque espace.
 */

export const PRIVACY_VERSION = '9 · 12 décembre 2026'; // v2 (IA-0) : Anthropic sous-traitant de l’assistant IA ; v3 (D-211) : « Une idée, un souci ? » ; v4 (D-213) : « Mon cycle » sur le téléphone, jours « Pas de grosse séance » ; v5 (D-260) : Strava relié par l’élève ; v6 (D-264) : « Mon temps » du coach ; v7 (décision 2026-12-08-messages-a-traiter, accord du fondateur) : brouillon de réponse à un message ; v8 (décision 2026-12-08-point-de-la-semaine) : point de la semaine ; v9 (décision 2026-12-12-google-agenda) : Google Agenda relié ; v10 (décision 2026-12-30-bilan-approfondi) : « Pour aller plus loin ». À faire relire par un professionnel

export interface NoticeSection {
  id: string;
  title: string;
  paragraphs: string[];
  items?: string[];
}

/** Adresse de contact de l’opérateur (réglage du serveur), sinon le contact passe par le coach. */
export function privacyContact(): string | null {
  const v = (process.env.COACHOS_CONTACT_EMAIL ?? '').trim();
  return v.includes('@') ? v : null;
}

export const PRIVACY_SECTIONS: NoticeSection[] = [
  {
    id: 'qui',
    title: 'Qui traite tes données',
    paragraphs: [
      'CoachOS est un outil utilisé par ton coach pour préparer tes séances, lire tes retours et échanger avec toi. Ton coach est responsable des données de son espace : c’est lui qui décide de ce qu’il te demande et qui répond à tes questions sur tes données.',
      'CoachOS héberge et fait fonctionner l’outil pour le compte de ton coach. L’équipe technique n’ouvre tes données que pour résoudre un problème ou à la demande de ton coach, jamais pour autre chose.',
    ],
  },
  {
    id: 'donnees',
    title: 'Les données que CoachOS garde',
    paragraphs: ['Uniquement ce qui sert à ton suivi sportif :'],
    items: [
      'Ton compte : nom, adresse e-mail, mot de passe (chiffré, jamais lisible), langue, fuseau horaire.',
      'Ton profil sportif et ton bilan : sport, niveau, expérience, disponibilités, matériel, objectifs, contraintes pratiques, et les réponses que tu donnes à ton coach.',
      '« Pour aller plus loin », la suite facultative de ton bilan : tranche d’âge, courses faites ou en vue, sports pratiqués, plus grosse période d’entraînement, encadrement, raison d’un arrêt (jamais ta santé), ce que ton objectif représente pour toi, tes habitudes. Vue par ton coach et toi ; chaque réponse se passe ou s’efface.',
      'Tes séances et tes retours : ce que ton coach prévoit, ce que tu as réalisé, durée, distance, effort perçu, ressenti, commentaires, séries et charges en musculation.',
      'Les fichiers de montre que tu importes toi-même : durée, distance et allure sont lus ; la fréquence cardiaque est ignorée.',
      'Strava, si tu relies ton compte : CoachOS garde un accès chiffré à ton compte Strava, lit tes sorties seulement quand tu ouvres « Depuis Strava » dans un retour, et ne garde que celle que tu choisis (sport, heure, durée, distance, dénivelé). Ton coach voit ces activités choisies, jamais les autres. Rien de Strava n’est envoyé à l’IA. « Délier Strava » dans ton Profil retire l’accès ; tu peux aussi le retirer depuis Strava.',
      'Google Agenda, si tu le relies (coach ou élève) : CoachOS garde un accès chiffré à ton compte Google, crée dans ton Google Agenda un agenda « CoachOS » où il écrit tes séances, tes courses (et, pour un coach, ses rendez-vous), et y lit seulement les déplacements que tu fais. De tes autres agendas, il ne lit que les heures occupées des quatre semaines à venir, sans titre ni détail ; celles d’un élève sont montrées à son coach. Rien de Google n’est envoyé à l’IA. « Délier » retire l’accès ; tu peux aussi le retirer depuis ton compte Google.',
      'Tes échanges avec ton coach et ton groupe : messages écrits et vocaux (3 minutes au plus), rendez-vous, notifications.',
      'Ton « point de la semaine », si ton coach l’a activé : quatre réponses de 1 à 5 (énergie pour t’entraîner, envie, programme tenable, temps disponible), une fois par semaine. Aucune question de santé, aucun texte. Vues par ton coach et toi ; jamais envoyées à l’IA.',
      'Les jours « Pas de grosse séance » que tu signales à ton coach : la date seule, sans raison. Ils sont effacés 30 jours après.',
      'Les messages que tu envoies à l’équipe CoachOS par « Une idée, un souci ? » : ton texte, la page d’où il part, le type d’appareil. Lus par l’équipe CoachOS seulement, ni par ton coach ni par les autres élèves.',
      'Un journal technique : qui a fait quelle action et quand, sans le contenu.',
      'Si tu es coach, « Mon temps » : la durée active de tes gestes (écrire une séance, traiter un retour, créer un programme) et leur façon (à la main, séance type, IA, import), et le temps qu’ils te prenaient sans CoachOS si tu le donnes. Aucun élève ni contenu n’y figure. Tu es seul à voir tes chiffres ; l’équipe CoachOS voit seulement des chiffres de tous les coachs réunis, sans nom.',
    ],
  },
  {
    id: 'sante',
    title: 'Aucune donnée de santé chez CoachOS',
    paragraphs: [
      'CoachOS ne te pose aucune question sur ta santé (douleur, blessure, aptitude, fréquence cardiaque maximale) et n’enregistre pas ces informations. Si tu en parles dans un message, elles restent dans l’échange avec ton coach et ne sont pas exploitées par l’outil ; seule exception, si ton coach demande à l’IA un brouillon de réponse à ce message, son texte est lu pour ce brouillon (voir « Qui voit tes données »).',
      '« Mon cycle », si tu choisis de l’utiliser : ton carnet (règles, ressenti, réglages) est enregistré uniquement dans le navigateur de ton téléphone. Il n’est jamais envoyé à CoachOS, ni à ton coach, ni à l’IA. Tu l’exportes, l’importes ou l’effaces toi-même depuis « Mon cycle ». Supprimer ton compte ne l’efface pas de ton téléphone : efface-le depuis « Mon cycle ».',
      'Si tu le décides, ton coach voit seulement « Pas de grosse séance » sur tes jours difficiles : la date, jamais la raison, comme pour un déplacement ou un examen. Tu peux retirer ces jours ou couper ce partage à tout moment.',
    ],
  },
  {
    id: 'pourquoi',
    title: 'Pourquoi',
    paragraphs: [
      'Pour que ton coach puisse te suivre : c’est la seule finalité. Pas de publicité, pas de revente, pas de profil commercial, pas de mesure d’audience. CoachOS n’utilise aucun traceur : seuls les cookies de session, nécessaires pour te reconnaître, sont posés.',
    ],
  },
  {
    id: 'acces',
    title: 'Qui voit tes données',
    paragraphs: ['Ton coach et les coachs qu’il affecte à ton suivi, et toi. Pour faire fonctionner l’outil, CoachOS s’appuie sur des prestataires qui n’utilisent ces données que pour ce service :'],
    items: [
      'Supabase (Irlande, Union européenne) : base de données et comptes.',
      'Vercel (serveurs à Dublin, Union européenne ; réseau mondial pour la diffusion des pages) : hébergement de l’application.',
      'Resend : envoi des e-mails (invitation, mot de passe oublié, notifications sans le contenu des messages).',
      'Google (Google Agenda), seulement si tu le relies toi-même : l’agenda « CoachOS » et ses événements sont dans ton compte Google, sous ses propres conditions.',
      'Anthropic (États-Unis), sous-traitant pour l’assistant IA (Claude) : uniquement si l’IA est allumée dans l’espace de ton coach et qu’il lui demande un brouillon. Il reçoit des faits d’entraînement utiles à cette demande (sport, distance visée, niveau, repères comme la VMA ou la FTP, jours disponibles, date de l’objectif, séries et charges réalisées en musculation, et, si tu as rempli « Pour aller plus loin », tes choix et tes chiffres comme la tranche d’âge ou les courses faites, jamais tes phrases ni le nom des courses), où tu es désigné par une référence anonyme. Le commentaire d’un de tes retours ne part que si ton coach demande un brouillon de réponse à ce retour, ton nom remplacé par la référence. Si ton coach lui confie la photo ou le PDF d’un ancien programme, le fichier sert à la recopie et n’est pas conservé par CoachOS. Il ne reçoit ni ton nom, ni ton adresse, ni tes messages, ni tes notes, ni aucune donnée Strava ou de santé. Ton coach relit chaque proposition : rien n’est publié ni envoyé sans lui.',
    ],
  },
  {
    id: 'duree',
    title: 'Combien de temps',
    paragraphs: [
      'Tant que ton compte est lié à l’espace de ton coach. Quand ton coach efface tes données, ou à ta demande, elles disparaissent de l’application ; les copies de sauvegarde sont renouvelées sous 30 jours.',
    ],
  },
  {
    id: 'droits',
    title: 'Tes droits',
    paragraphs: ['Depuis ton Profil dans l’espace de ton coach, section « Mes données » :'],
    items: [
      'Télécharger tes données (accès et portabilité) : un fichier lisible, immédiat.',
      'Corriger ton nom, ta langue, ton fuseau et ton bilan toi-même, à tout moment.',
      'Demander l’effacement : ton coach reçoit la demande et dispose de 30 jours pour effacer tes données. Si ton compte n’est lié à aucun autre espace, il est supprimé.',
      'T’opposer à un traitement ou le limiter : écris à ton coach ou à l’adresse de contact ci-dessous.',
    ],
  },
  {
    id: 'securite',
    title: 'Sécurité',
    paragraphs: [
      'Connexion chiffrée (https), mots de passe jamais stockés en clair, droits vérifiés dans la base pour chaque lecture, liens d’invitation signés et à usage unique, journal des actions sans contenu.',
    ],
  },
  {
    id: 'reclamation',
    title: 'Réclamation',
    paragraphs: [
      'Si tu estimes que tes données ne sont pas traitées correctement, parle-en d’abord à ton coach. Tu peux aussi saisir l’autorité de protection des données de ton pays (en Belgique, l’Autorité de protection des données ; en France, la CNIL).',
    ],
  },
];

/** Résumé court pour l’API (readNotice du contrat : body de 2000 caractères au plus). */
export function privacySummary(): string {
  const lines = [
    'CoachOS garde uniquement ce qui sert à ton suivi sportif : compte, profil et bilan, séances et retours, fichiers de montre importés, échanges avec ton coach, journal technique sans contenu.',
    'Aucune donnée de santé n’est demandée ni enregistrée : le carnet « Mon cycle » reste sur ton téléphone ; ton coach ne voit que des jours « Pas de grosse séance », sans raison. Aucune publicité, aucune revente, aucun traceur.',
    'Tes données sont vues par ton coach, les coachs qu’il affecte et toi. Prestataires : Supabase et Vercel (Union européenne), Resend (e-mails), Anthropic (assistant IA) seulement si l’IA est allumée dans l’espace, sans ton nom ; tes derniers messages écrits seulement quand ton coach demande un brouillon de réponse.',
    'Tu peux télécharger tes données, corriger ton profil et demander l’effacement depuis Profil › Mes données. Texte complet : /confidentialite.',
  ];
  const body = lines.join('\n');
  return body.length > 2000 ? body.slice(0, 2000) : body;
}
