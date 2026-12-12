import { addDays, weekStart, type LocalDate } from './dates';
import type { ResultState } from './feedback';

/**
 * La semaine d’un élève en sept pastilles (analyse concurrentielle du 8 décembre 2026) : le coach voit d’un coup d’œil,
 * pour tout son effectif, ce qui est fait, manqué, sans nouvelle ou encore à venir. Mêmes règles que la régularité (D-043) :
 * seules comptent les séances publiées et non annulées.
 */
export type WeekDotState = 'none' | 'planned' | 'done' | 'partial' | 'missed' | 'silent';

export interface WeekDotSession { localDate: LocalDate; state: ResultState | null }
export interface WeekDot { date: LocalDate; state: WeekDotState; sessions: number }
export interface WeekDots { days: WeekDot[]; due: number; done: number; silent: number; upcoming: number; text: string;
  /** Pour qui la semaine est écrite : à l’élève, « sans nouvelle » se dit « retour à envoyer ». Absent : le coach. */
  viewer?: WeekDotsViewer; thisWeek?: boolean }
export type WeekDotsViewer = 'coach' | 'athlete';
/** `monday` : une autre semaine que celle d’aujourd’hui (la semaine affichée, côté élève ou dans son dossier). */
export interface WeekDotsOptions { monday?: LocalDate; viewer?: WeekDotsViewer }

export const WEEK_DOT_LABELS: Record<WeekDotState, string> = {
  none: 'rien de prévu', planned: 'à venir', done: 'faite', partial: 'faite en partie', missed: 'non faite', silent: 'sans nouvelle',
};

/** D’un jour à plusieurs séances, on montre ce qui demande le plus l’attention du coach. */
const ORDER: WeekDotState[] = ['silent', 'missed', 'partial', 'done', 'planned'];

export function sessionState(s: WeekDotSession, today: LocalDate): WeekDotState {
  if (s.state === 'completed') return 'done';
  if (s.state === 'partial') return 'partial';
  if (s.state === 'missed' || s.state === 'postponed') return 'missed';
  // Sans retour : la séance du jour n’est pas encore en retard.
  return s.localDate < today ? 'silent' : 'planned';
}

const DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/** Libellé d’un état selon le lecteur (décision 2026-12-08-pastilles-semaine-eleve). */
export const weekDotLabel = (state: WeekDotState, viewer: WeekDotsViewer = 'coach') => (viewer === 'athlete' && state === 'silent' ? 'retour à envoyer' : WEEK_DOT_LABELS[state]);

export function weekDots(today: LocalDate, sessions: WeekDotSession[], opts: WeekDotsOptions = {}): WeekDots {
  const viewer = opts.viewer ?? 'coach';
  const monday = opts.monday ? weekStart(opts.monday) : weekStart(today);
  const thisWeek = monday === weekStart(today);
  const sunday = addDays(monday, 6);
  const inWeek = sessions.filter((s) => s.localDate >= monday && s.localDate <= sunday);
  const states = inWeek.map((s) => ({ date: s.localDate, state: sessionState(s, today) }));
  const days: WeekDot[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const here = states.filter((x) => x.date === date);
    return { date, state: ORDER.find((o) => here.some((x) => x.state === o)) ?? 'none', sessions: here.length };
  });
  const count = (...k: WeekDotState[]) => states.filter((x) => k.includes(x.state)).length;
  const upcoming = count('planned');
  const due = states.length - upcoming;
  const done = count('done', 'partial');
  const silent = count('silent');
  const missed = count('missed');
  const parts: string[] = [];
  if (!states.length) parts.push(thisWeek ? 'aucune séance publiée cette semaine' : 'aucune séance publiée');
  else {
    if (due) parts.push(`${done} faite${done > 1 ? 's' : ''} sur ${due}`);
    if (silent) parts.push(viewer === 'athlete' ? `${silent} retour${silent > 1 ? 's' : ''} à envoyer` : `${silent} sans nouvelle`);
    if (missed) parts.push(`${missed} non faite${missed > 1 ? 's' : ''}`);
    if (upcoming) parts.push(`${upcoming} à venir`);
  }
  return { days, due, done, silent, upcoming, text: parts.join(' · '), viewer, thisWeek };
}

/** Phrase lue par un lecteur d’écran : la même information que les pastilles, jour par jour. */
export function weekDotsSentence(w: WeekDots): string {
  const named = w.days.map((d, i) => (d.state === 'none' ? null : `${DAY_NAMES[i]} ${weekDotLabel(d.state, w.viewer)}`)).filter(Boolean);
  const lead = w.thisWeek === false ? 'Semaine affichée' : 'Cette semaine';
  return named.length ? `${lead} : ${named.join(', ')}.` : `${lead} : aucune séance publiée.`;
}

/**
 * « Mon calendrier » recentré (décision 2026-12-08-mon-calendrier-resume) : à 20 élèves et plus, la journée se lit en une
 * ligne (« 38 séances · 31 faites · 4 à regarder ») ; seules les séances qui demandent le coach restent nommées.
 */
export interface DaySessionsSummary { total: number; done: number; partial: number; missed: number; silent: number; planned: number; attention: number; text: string }

/** À regarder d’abord : sans nouvelle, non faite, puis faite en partie. */
export const ATTENTION_ORDER: WeekDotState[] = ['silent', 'missed', 'partial'];
export const needsAttention = (s: WeekDotState) => ATTENTION_ORDER.includes(s);

export function daySessionsSummary(today: LocalDate, sessions: WeekDotSession[]): DaySessionsSummary {
  const st = sessions.map((s) => sessionState(s, today));
  const n = (k: WeekDotState) => st.filter((x) => x === k).length;
  const r = { total: st.length, done: n('done'), partial: n('partial'), missed: n('missed'), silent: n('silent'), planned: n('planned') };
  const attention = r.silent + r.missed + r.partial;
  const pl = (k: number, one: string, many: string) => `${k} ${k > 1 ? many : one}`;
  const parts: string[] = [];
  if (!r.total) return { ...r, attention, text: '' };
  parts.push(pl(r.total, 'séance', 'séances'));
  if (r.done) parts.push(pl(r.done, 'faite', 'faites'));
  if (attention) parts.push(`${attention} à regarder`);
  if (r.planned && r.planned < r.total) parts.push(`${r.planned} à venir`);
  else if (r.planned === r.total) parts[0] = `${pl(r.total, 'séance prévue', 'séances prévues')}`;
  return { ...r, attention, text: parts.join(' · ') };
}

/** Semaine d’un élève à regarder : au moins une séance sans nouvelle, non faite ou faite en partie (gestion par exception). */
export const weekNeedsLook = (w: WeekDots) => w.days.some((d) => needsAttention(d.state));
