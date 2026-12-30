import { addDays, formatLongDate, todayIn, utcToLocal } from '@coachos/domain';
import { RESULT_STATE_LABELS, excerpt, formatShortDate, type ResultState } from '@coachos/domain';
import type { UiMessage } from '@/components/messaging';
import type { FeedbackEvent, ThreadMessage } from './messages';

/** Libellés de jour et d’heure dans le fuseau du lecteur, calculés côté serveur. */
export interface UiOptions {
  /** Lien vers une séance selon le lecteur (page coach ou page élève). */
  workoutHref?: (workoutId: string) => string;
  /** Lien d’un retour de séance (côté coach : le retour réalisé plutôt que le prévu). À défaut, la séance. */
  feedbackHref?: (f: FeedbackEvent) => string | null;
  /** Retours de séance à intercaler dans la conversation. */
  feedbacks?: FeedbackEvent[];
  /** D-249 : auteur des retours (l’élève) : son nom, et s’il est le lecteur. */
  feedbackAuthor?: { name: string; mine: boolean };
  /** D-249 : nom du coach vu par l’élève (ses messages portent « Coach »), pour les citations. */
  coachName?: string;
  /** D-249 : l’autre personne du fil privé a lu jusqu’à cet instant (« Vu »). */
  seenThroughAt?: string | null;
}

export function toUi(messages: ThreadMessage[], tz: string, opts: UiOptions = {}): UiMessage[] {
  const today = todayIn(tz);
  const dayOf = (iso: string) => {
    const l = utcToLocal(new Date(iso), tz);
    return { day: l.date === today ? 'Aujourd’hui' : l.date === addDays(today, -1) ? 'Hier' : formatLongDate(l.date), time: l.time };
  };
  const workoutLabel = (w: { title: string; localDate: string }) => `${w.title} · ${formatShortDate(w.localDate).replace(/\.$/, '')}`;
  const events = (opts.feedbacks ?? []).map((f) => {
    const d = dayOf(f.createdAt);
    return {
      id: `fb-${f.id}`, body: '', mine: opts.feedbackAuthor?.mine ?? false, senderName: opts.feedbackAuthor?.name ?? '', fromCoach: false, voiceId: null, voiceDurationS: null,
      ...d, at: Date.parse(f.createdAt), appointment: null, workout: null, workoutId: f.workout.id,
      event: {
        feedbackId: f.id, workoutId: f.workout.id, title: workoutLabel(f.workout), href: opts.feedbackHref?.(f) ?? (opts.workoutHref ? opts.workoutHref(f.workout.id) : null),
        state: RESULT_STATE_LABELS[f.state as ResultState] ?? f.state, rpe: f.rpe, comment: f.comment, reviewed: f.reviewed, revision: f.revision ?? null, reviewId: f.reviewId ?? null, stateKey: f.state, reasonGiven: f.reasonGiven ?? false, unplanned: f.unplanned ?? false,
      },
    };
  });
  const items = messages.map((m) => {
    const l = utcToLocal(new Date(m.createdAt), tz);
    const day = l.date === today ? 'Aujourd’hui' : l.date === addDays(today, -1) ? 'Hier' : formatLongDate(l.date);
    const a = m.appointment ?? null;
    let appointment = null;
    if (a) {
      // Heure affichée dans le fuseau du lecteur, avec le fuseau du rendez-vous s’il diffère.
      const start = new Date(a.startsAt);
      const ls = utcToLocal(start, tz);
      const le = utcToLocal(new Date(start.getTime() + a.durationMin * 60_000), tz);
      appointment = {
        id: a.id, title: a.title, kind: a.kind, status: a.status, videoUrl: a.videoUrl, durationMin: a.durationMin,
        dateLabel: formatLongDate(ls.date), time: ls.time, endTime: le.time, startsAt: a.startsAt,
        past: start.getTime() + a.durationMin * 60_000 < Date.now(),
      };
    }
    return {
      id: m.id, body: m.body, mine: m.mine, senderName: m.senderName, fromCoach: m.fromCoach, voiceId: m.voiceId, voiceDurationS: m.voiceDurationS,
      day, time: l.time, at: Date.parse(m.createdAt), appointment, event: null,
      workout: m.workout ? { label: workoutLabel(m.workout), href: opts.workoutHref ? opts.workoutHref(m.workout.id) : null } : null,
      workoutId: m.workoutId ?? null, replyToId: m.replyToId ?? null, replyToFeedbackId: m.replyToFeedbackId ?? null,
      reactions: m.reactions ?? [], edited: m.edited ?? false,
    };
  });
  const all = [...items, ...events].sort((a, b) => a.at - b.at);
  return all.map((m, i) => {
    const { workoutId, replyToId, replyToFeedbackId, ...ui } = m as typeof m & { replyToId?: string | null; replyToFeedbackId?: string | null };
    if (m.event) return { ...ui, replyTo: null, reactions: [] };
    // Cible de la réponse : le message cité, le retour cité, ou (messages d’avant D-249) le dernier retour de la séance citée.
    let target: (typeof all)[number] | undefined;
    let missing = false;
    if (replyToId) { target = all.find((x) => x.id === replyToId); missing = !target; }
    else if (replyToFeedbackId) { target = all.find((x) => x.id === `fb-${replyToFeedbackId}`); missing = !target; }
    else if (workoutId) target = all.slice(0, i).reverse().find((x) => x.event && x.workoutId === workoutId);
    const replyTo = target ? refOf(target) : missing ? { anchor: null, name: '', mine: false, label: null, excerpt: 'Message plus ancien' } : null;
    // Une réponse à un retour dit déjà de quelle séance il s’agit : pas de « À propos de » en plus.
    return { ...ui, replyTo, workout: target?.event ? null : ui.workout };
  }).map((m, i, list) => {
    // « Vu » ou « Envoyé » sous le dernier message envoyé d’un fil privé.
    if (opts.seenThroughAt === undefined || !m.mine || m.event) return m;
    const lastMine = [...list].reverse().find((x) => x.mine && !x.event);
    if (lastMine !== m) return m;
    // L’autre a écrit depuis : il a vu, inutile de le dire (comme dans les messageries instantanées).
    if (list.some((x) => !x.mine && !x.event && x.at > m.at)) return m;
    return { ...m, seen: opts.seenThroughAt !== null && Date.parse(opts.seenThroughAt) >= m.at };
  });

  function refOf(x: (typeof all)[number]) {
    const name = x.mine ? 'Toi' : x.fromCoach && opts.coachName ? opts.coachName : x.senderName;
    if (x.event) {
      const e = x.event;
      const what = `${e.state}${e.rpe !== null ? ` · effort ${e.rpe}/10` : ''}`;
      return { anchor: x.id, name, mine: x.mine, label: e.title, excerpt: e.comment ? excerpt(e.comment, 120) : what };
    }
    const text = x.voiceId ? '🎤 Message vocal' : excerpt(x.body, 120);
    return { anchor: x.id, name, mine: x.mine, label: null, excerpt: text };
  }
}

/** « 18:30 », « hier », « 12 nov. » pour une liste de fils. */
export function whenShort(iso: string, tz: string): string {
  const l = utcToLocal(new Date(iso), tz);
  const today = todayIn(tz);
  if (l.date === today) return l.time;
  if (l.date === addDays(today, -1)) return 'hier';
  return new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${l.date}T12:00:00Z`));
}
