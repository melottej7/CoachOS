// Visites du guide CoachOS (CE-C-01, D-028) sur les vrais écrans.
// Chaque étape vise un élément marqué data-tour="…" sur une page donnée.

export type TourId = 'athlete' | 'coach' | 'coach-empty';

export interface TourStep {
  /** Page attendue : motif avec :wid et :id (segments), ou « any » pour toute page de l’espace. */
  path: string;
  /** Éléments visés, le premier présent l’emporte. Sans cible : bulle seule. */
  targets?: string[];
  text: string;
  /** Texte propre à une cible de repli (ex. séance sans blocs). */
  textFor?: Record<string, string>;
  mood?: 'happy' | 'wink' | 'cheer';
  /** L’étape avance quand l’élève ou le coach touche l’élément visé. */
  action?: 'click';
  /** Passer l’étape si la page ou l’élément ne s’y prête pas (ex. pas de séance aujourd’hui). */
  optional?: boolean;
  /** Page où reprendre si la visite se trouve ailleurs. */
  href?: (wid: string) => string;
}

const A = '/athlete/:wid';
const C = '/coach/:wid';

export const TOURS: Record<TourId, TourStep[]> = {
  // Décision 2026-12-08-visite-a-jour : textes courts, alignés sur les écrans d’aujourd’hui.
  // Décision 2026-12-08-visite-eleve-complete : la visite passe dans chaque page, pour que l’élève se débrouille seul ensuite.
  athlete: [
    { path: `${A}/today`, text: 'Salut ! Je suis ton guide CoachOS. Deux minutes, et tu sauras tout faire ici sans aide.', mood: 'cheer', href: (w) => `/athlete/${w}/today` },
    { path: `${A}/today`, targets: ['install'], optional: true, text: 'D’abord, installe CoachOS sur ton téléphone : il s’ouvrira d’un toucher, comme une appli. Cette carte te guide, après la visite.', href: (w) => `/athlete/${w}/today` },
    { path: `${A}/today`, targets: ['today-card', 'today-empty'], text: 'Ta séance du jour est ici. Après l’effort, un toucher suffit : Faite, En partie ou Pas faite.', textFor: { 'today-empty': 'Ta séance du jour s’affiche ici. Aujourd’hui, c’est repos.' }, href: (w) => `/athlete/${w}/today` },
    { path: `${A}/today`, targets: ['today-open'], action: 'click', optional: true, text: 'Touche « Voir la séance » pour l’ouvrir. Je te suis.' },
    { path: `${A}/workouts/:id`, targets: ['structure', 'workout-details'], optional: true, text: 'Le déroulé, bloc par bloc : quoi faire, combien de temps, et dans quelle zone (Z1 facile, Z5 très dur).', textFor: { 'workout-details': 'La durée prévue, puis les consignes de ton coach juste en dessous.' } },
    { path: `${A}/workouts/:id`, targets: ['watch'], optional: true, text: 'Tu as une montre ? Ce bouton y envoie la séance.' },
    { path: `${A}/workouts/:id`, targets: ['feedback-cta'], optional: true, text: 'Pour en dire plus (durée, ressenti, un mot), ou poser une question à ton coach, c’est ici.', mood: 'wink' },
    { path: 'any', targets: ['tab-schedule'], action: 'click', text: 'Touche « Programme ». Je te suis.' },
    { path: `${A}/schedule`, targets: ['schedule-nav'], text: 'Ta semaine, jour par jour. Les flèches montrent les suivantes ; « Mois » donne la vue d’ensemble.', href: (w) => `/athlete/${w}/schedule` },
    { path: `${A}/schedule`, targets: ['schedule-week'], optional: true, text: 'Un autre jour t’arrange ? Déplace la séance toi-même : ton coach est prévenu.' },
    { path: `${A}/schedule`, targets: ['schedule-add'], optional: true, text: 'Tu as fait du sport en plus ? Ajoute-le ici, ton coach le verra.' },
    { path: 'any', targets: ['tab-progress'], action: 'click', text: 'Touche « Progression ». Je te suis.' },
    { path: `${A}/progress`, targets: ['progress-volume'], text: 'Ton volume, semaine après semaine : ce que tu as vraiment fait.', href: (w) => `/athlete/${w}/progress` },
    { path: `${A}/progress`, targets: ['progress-zones'], text: '« Mes zones » : tes allures et tes puissances pour chaque zone. C’est là que tu regardes quand une séance dit Z2 ou Z4.', mood: 'wink' },
    { path: 'any', targets: ['tab-messages'], action: 'click', text: 'Touche « Échanges ». Je te suis.' },
    // « Échanges » ouvre la liste, ou directement la conversation avec le coach quand il n’y en a qu’une.
    { path: 'any', targets: ['message-composer', 'messages-list'], text: 'Écris à ton coach ici, ou envoie-lui un vocal avec le micro.', textFor: { 'messages-list': 'Tes conversations : ton coach, et tes groupes. Touche-en une pour écrire ou envoyer un vocal.' } },
    // Décision 2026-12-08-conseils : l’onglet des fiches conseils, montré sans quitter la page.
    { path: 'any', targets: ['tab-advice'], optional: true, text: '« Conseils » : les fiches de ton coach sur la nutrition, la récupération, le sommeil et l’avant course.' },
    // D-129, D-141 : chez l’élève, le personnage n’a plus de bouton permanent ; la visite se relance depuis le Profil.
    { path: 'any', targets: ['tab-profile'], text: 'Profil : ton bilan, tes réglages, ton coach, et de quoi revoir cette visite. Tu sais tout. Bonne séance !', mood: 'cheer' },
  ],
  coach: [
    { path: `${C}/planning`, text: 'Bonjour ! Je suis ton guide CoachOS. Deux minutes pour te montrer comment préparer tes séances et suivre tes élèves.', mood: 'cheer', href: (w) => `/coach/${w}/planning` },
    { path: `${C}/planning`, targets: ['planning-todo'], text: 'Qui a besoin de toi : une ligne par élève, le plus pressé en haut. Le bouton répond ; touche la ligne pour le détail.', href: (w) => `/coach/${w}/planning` },
    { path: `${C}/planning`, targets: ['planning-agenda'], optional: true, text: 'Ta semaine : rendez-vous, échéances et séances publiées.' },
    { path: `${C}/planning`, targets: ['nav-calendar'], action: 'click', text: 'Touche « Calendrier » pour préparer la semaine d’un élève. Je te suis.', href: (w) => `/coach/${w}/planning` },
    { path: `${C}/calendar`, targets: ['week-copy'], optional: true, text: '« Outils » : copie la semaine sur la suivante, applique une semaine type, ajoute une course.' },
    { path: `${C}/calendar`, targets: ['week-card'], optional: true, text: 'Chaque séance dit où elle en est : brouillon, vue par l’élève, puis ce qu’il a réalisé.' },
    { path: `${C}/calendar`, targets: ['day-add'], action: 'click', text: 'Touche « + » pour créer une séance ce jour-là. Je te suis.', href: (w) => `/coach/${w}/calendar` },
    { path: `${C}/athletes/:id/workouts/new`, targets: ['builder'], text: 'Construis la séance bloc par bloc : échauffement, efforts, répétitions, retour au calme.' },
    { path: `${C}/athletes/:id/workouts/new`, targets: ['presets'], text: 'Plus vite : pars d’un bloc tout prêt ou d’une de tes séances, puis ajuste.', mood: 'wink' },
    { path: `${C}/athletes/:id/workouts/new`, targets: ['save-draft'], text: 'Enregistre : l’élève ne voit rien tant que tu n’as pas publié.' },
    // Décision 2026-12-08-visite-coach-complete : comme chez l’élève, la visite entre dans chaque page.
    { path: 'any', targets: ['nav-athletes'], action: 'click', text: 'Touche « Élèves ». Je te suis.' },
    { path: `${C}/athletes`, targets: ['roster-list'], text: 'Chaque élève avec sa semaine en sept pastilles : faite, en partie, manquée, à venir. Touche un nom pour sa fiche, ses zones et son tableau d’allures.', href: (w) => `/coach/${w}/athletes` },
    { path: `${C}/athletes`, targets: ['roster-group'], optional: true, text: 'Range la liste par groupe, par niveau ou par urgence.' },
    { path: 'any', targets: ['nav-review'], action: 'click', text: 'Touche « Messages ». Je te suis.' },
    { path: 'any', targets: ['messages-filter'], text: 'Une conversation par élève, retours de séance compris. « À traiter » ne garde que ce qui attend ta réponse.' },
    { path: 'any', targets: ['nav-library'], action: 'click', text: 'Touche « Bibliothèque ». Je te suis.' },
    { path: `${C}/library`, targets: ['library-coachos'], text: 'Tes séances types en haut, et ici les séances CoachOS prêtes à l’emploi : utilise-les telles quelles ou copie-les pour les adapter.', mood: 'wink', href: (w) => `/coach/${w}/library` },
    // Au téléphone, « Paramètres » n’est pas dans la barre du bas : l’étape saute, le menu du compte en parle.
    { path: 'any', targets: ['nav-settings'], optional: true, text: 'Paramètres : ta présentation, tes spécialités, ton logo et ta couleur.' },
    // D-143 : plus de bouton permanent ; la visite se relance depuis le menu du compte.
    { path: 'any', targets: ['account-menu'], text: 'Ton menu : ton compte, les paramètres de l’espace, l’aide, et de quoi revoir cette visite. Bon coaching !', mood: 'cheer' },
  ],
  'coach-empty': [
    { path: `${C}/planning`, text: 'Bonjour ! Je suis ton guide CoachOS. En quatre pas, tu passes de ta liste d’élèves à leur premier retour.', mood: 'cheer', href: (w) => `/coach/${w}/planning` },
    // D-169 : les premiers pas remplacent le seul bouton « Ajouter un élève » ; la liste se colle d’un coup.
    { path: `${C}/planning`, targets: ['first-steps'], text: 'Tes premiers pas, dans l’ordre : ajoute tes élèves (colle ta liste), publie une séance, envoie les invitations, traite un premier retour.', href: (w) => `/coach/${w}/planning` },
    { path: 'any', targets: ['nav-planning'], text: 'Ensuite, ton Accueil te dit chaque jour quoi faire : retours à lire, séances à préparer, appels prévus.' },
    { path: 'any', targets: ['nav-calendar'], text: 'Calendrier : tu prépares les séances, tu copies une semaine, tu publies.' },
    { path: 'any', targets: ['nav-athletes'], text: 'Élèves : la semaine de chacun d’un coup d’œil, et sa fiche.' },
    { path: 'any', targets: ['account-menu'], text: 'Ton menu : ton compte, les paramètres de l’espace, l’aide, et de quoi revoir cette visite. Bon coaching !', mood: 'cheer' },
  ],
};

/** Nom de la page attendue, pour dire où la visite continue. */
export function placeName(path: string): string {
  if (path.endsWith('/today')) return 'Aujourd’hui';
  if (path.endsWith('/planning')) return 'Accueil';
  if (path.endsWith('/calendar')) return 'Calendrier';
  if (path.endsWith('/athletes')) return 'Élèves';
  if (path.endsWith('/library')) return 'Bibliothèque';
  if (path.endsWith('/schedule')) return 'Programme';
  if (path.endsWith('/progress')) return 'Progression';
  if (path.endsWith('/messages')) return 'Échanges';
  if (path.endsWith('/workouts/new')) return 'Nouvelle séance';
  if (path.endsWith('/athletes/new')) return 'Ajouter un élève';
  if (path.endsWith('/workouts/:id')) return 'la page d’une séance';
  return 'une autre page';
}

/** /athlete/:wid/workouts/:id correspond à /athlete/123/workouts/456. */
export function matchPath(pattern: string, pathname: string, root: string): boolean {
  if (pattern === 'any') return pathname.startsWith(root);
  const re = new RegExp('^' + pattern.replace(/:[a-z]+/g, '[^/]+') + '/?$');
  return re.test(pathname);
}

/**
 * Bord de la bulle (D-222) : on garde le bord actuel tant qu’il ne cache pas l’élément visé ;
 * sinon on passe à l’autre bord s’il est libre. Si les deux cachent l’élément, on ne bouge pas.
 */
export function choosePlace(cur: 'top' | 'bottom', r: { top: number; bottom: number }, panelH: number, vh: number): 'top' | 'bottom' {
  const gap = 12;
  const coversBottom = r.bottom > vh - panelH - gap;
  const coversTop = r.top < panelH + gap;
  if (cur === 'bottom') return coversBottom && !coversTop ? 'top' : 'bottom';
  return coversTop && !coversBottom ? 'bottom' : 'top';
}
