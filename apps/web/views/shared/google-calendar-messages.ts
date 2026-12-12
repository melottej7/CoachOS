/** décision 2026-12-12-google-agenda · Messages après le retour de Google (Calendrier du coach, Profil de l’élève). */
export type GoogleNotice = 'ok' | 'refuse' | 'expire' | 'portee' | 'erreur' | 'indisponible';

export const GOOGLE_NOTICES: Record<GoogleNotice, { tone: 'success' | 'warning' | 'danger'; title: string; body: string }> = {
  ok: { tone: 'success', title: 'Google Agenda est relié', body: 'Un agenda « CoachOS » est apparu dans ton Google Agenda. Il se met à jour tout seul.' },
  refuse: { tone: 'warning', title: 'Google Agenda n’a pas été relié', body: 'Tu as annulé chez Google. Tu peux recommencer quand tu veux.' },
  expire: { tone: 'warning', title: 'Le lien a expiré', body: 'Plus de dix minutes ont passé, ou le lien a déjà servi. Recommence.' },
  portee: { tone: 'warning', title: 'Une autorisation manque', body: 'Sur l’écran de Google, laisse cochées les deux cases (l’agenda CoachOS et tes disponibilités), puis recommence.' },
  erreur: { tone: 'danger', title: 'Google Agenda n’a pas pu être relié', body: 'Google n’a pas répondu comme prévu, ou un autre compte est connecté sur cet appareil. Réessaie dans un moment.' },
  indisponible: { tone: 'warning', title: 'Google Agenda n’est pas disponible', body: 'La liaison avec Google Agenda n’est pas encore ouverte sur CoachOS.' },
};

export const isGoogleNotice = (v: string | undefined | null): v is GoogleNotice => Boolean(v && v in GOOGLE_NOTICES);
