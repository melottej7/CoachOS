/** D-260 · Messages après le retour de Strava (Profil de l’élève et page « Strava relié »). */
export type StravaNotice = 'ok' | 'refuse' | 'expire' | 'portee' | 'erreur' | 'indisponible' | 'pause' | 'limite';

export const STRAVA_NOTICES: Record<StravaNotice, { tone: 'success' | 'warning' | 'danger'; title: string; body: string }> = {
  ok: { tone: 'success', title: 'Strava est relié', body: 'Dans ton prochain retour, touche « Depuis Strava » et choisis ta sortie : durée, distance et dénivelé se remplissent seuls.' },
  refuse: { tone: 'warning', title: 'Strava n’a pas été relié', body: 'Tu as annulé sur Strava. Tu peux recommencer quand tu veux.' },
  expire: { tone: 'warning', title: 'Le lien a expiré', body: 'Plus de dix minutes ont passé, ou le lien a déjà servi. Recommence depuis ton Profil.' },
  portee: { tone: 'warning', title: 'CoachOS ne voit pas tes activités', body: 'Sur l’écran de Strava, laisse cochée la case qui donne accès aux données de tes activités, puis recommence.' },
  erreur: { tone: 'danger', title: 'Strava n’a pas pu être relié', body: 'Strava n’a pas répondu comme prévu, ou un autre compte est connecté sur cet appareil. Réessaie dans un moment depuis ton Profil.' },
  indisponible: { tone: 'warning', title: 'Strava n’est pas disponible', body: 'La liaison avec Strava n’est pas encore ouverte sur CoachOS. Tu peux importer le fichier de ta montre dans ton retour.' },
  pause: { tone: 'warning', title: 'Strava a mis en pause l’accès de CoachOS', body: 'Rien à changer de ton côté : préviens ton coach, puis recommence quand il te le dit. En attendant, importe le fichier de ta montre ou saisis ta séance à la main.' },
  limite: { tone: 'warning', title: 'Plus de place pour relier Strava', body: 'CoachOS a atteint le nombre d’élèves que Strava autorise. Préviens ton coach. En attendant, importe le fichier de ta montre ou saisis ta séance à la main.' },
};

export const isStravaNotice = (v: string | undefined | null): v is StravaNotice => Boolean(v && v in STRAVA_NOTICES);
