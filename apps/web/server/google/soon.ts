import { after } from 'next/server';
import { googleApi } from './client';
import { syncGoogleCalendar, syncGoogleForAthlete } from '../commands/google-calendar';

/**
 * décision 2026-12-12-google-agenda · Synchroniser Google Agenda après la réponse, sans la retarder ni la faire échouer. Hors requête (essais) ou
 * Google éteint : rien.
 */
function soon(fn: () => Promise<unknown>) {
  if (!googleApi()) return;
  try {
    after(() => fn().catch(() => undefined));
  } catch {
    // Hors d’une requête Next : rien à faire.
  }
}

/** La personne elle-même (à l’ouverture de ses pages : au plus une fois toutes les 30 secondes). */
export const syncMineSoon = (wid: string, userId: string) => soon(() => syncGoogleCalendar(wid, userId));
/** L’élève, après un geste de son coach sur son calendrier. */
export const syncAthleteSoon = (wid: string, athleteId: string) => soon(() => syncGoogleForAthlete(wid, athleteId));
/** Le coach, après un geste sur ses rendez-vous. */
export const syncCoachSoon = (wid: string, userId: string) => soon(() => syncGoogleCalendar(wid, userId, { force: true }));
