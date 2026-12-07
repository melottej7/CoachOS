'use client';

import { useEffect, useRef } from 'react';
import {
  clockHide, clockSeconds, clockShow, clockTouch, MIN_SAMPLE_SECONDS, startClock,
  type ActiveClock, type CoachGesture, type GestureMethod,
} from '@coachos/domain';
import { newKey } from './api-client';

/**
 * D-264 · Mon temps. Un chronomètre discret pour un geste du coach (écrire une séance, traiter un retour, créer un
 * programme) : il ne compte que le temps actif (onglet visible, pause après deux minutes sans toucher l’écran ni le
 * clavier) et envoie, quand le geste est terminé, sa durée et sa façon. Rien d’autre : ni élève, ni contenu.
 * Un envoi raté est perdu sans gêner le coach.
 */

const EVENT = 'coachos:gesture';
type Detail = { method?: GestureMethod; done?: boolean };
const ACTIVITY = ['pointerdown', 'pointermove', 'keydown', 'input', 'wheel', 'scroll', 'touchstart'] as const;

/** La façon du geste en cours change (l’IA a écrit la séance, la réponse proposée part). */
export function noteGestureMethod(method: GestureMethod) {
  window.dispatchEvent(new CustomEvent<Detail>(EVENT, { detail: { method } }));
}

/** Le geste en cours est terminé : sa mesure part (pour un chronomètre posé par la page, voir GestureClock). */
export function noteGestureDone() {
  window.dispatchEvent(new CustomEvent<Detail>(EVENT, { detail: { done: true } }));
}

function send(wid: string, gesture: CoachGesture, method: GestureMethod, seconds: number) {
  if (seconds < MIN_SAMPLE_SECONDS) return;
  void fetch(`/api/v1/workspaces/${wid}/coach-time`, {
    method: 'POST',
    keepalive: true, // la page change juste après : l’envoi continue
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'idempotency-key': newKey() },
    body: JSON.stringify({ gesture, method, seconds }),
  }).catch(() => undefined);
}

export function useGestureClock(wid: string, gesture: CoachGesture, initial: GestureMethod, enabled = true) {
  const clock = useRef<ActiveClock | null>(null);
  const method = useRef<GestureMethod>(initial);
  const done = useRef(() => {});
  done.current = () => {
    const c = clock.current;
    if (!c) return;
    const now = Date.now();
    send(wid, gesture, method.current, clockSeconds(c, now));
    clock.current = startClock(now); // un geste suivant sur la même page repart de zéro
    method.current = initial;
  };

  useEffect(() => {
    if (!enabled) return;
    const now = Date.now();
    clock.current = document.visibilityState === 'hidden' ? clockHide(startClock(now), now) : startClock(now);
    method.current = initial;
    const touch = () => {
      const c = clock.current;
      const t = Date.now();
      if (c && t - c.last >= 1000) clock.current = clockTouch(c, t);
    };
    const visibility = () => {
      const c = clock.current;
      if (c) clock.current = document.visibilityState === 'hidden' ? clockHide(c, Date.now()) : clockShow(c, Date.now());
    };
    const onGesture = (e: Event) => {
      const d = (e as CustomEvent<Detail>).detail;
      if (d?.method) method.current = d.method;
      if (d?.done) done.current();
    };
    const opts = { passive: true, capture: true } as const;
    for (const t of ACTIVITY) window.addEventListener(t, touch, opts);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener(EVENT, onGesture);
    return () => {
      for (const t of ACTIVITY) window.removeEventListener(t, touch, opts);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener(EVENT, onGesture);
      clock.current = null;
    };
  }, [wid, gesture, initial, enabled]);

  return {
    /** Le geste est terminé : envoie sa mesure. */
    done: () => done.current(),
    method: (m: GestureMethod) => { method.current = m; },
  };
}

/** Chronomètre posé par une page serveur ; ses actions disent « terminé » par noteGestureDone(). */
export function GestureClock({ wid, gesture, initial }: { wid: string; gesture: CoachGesture; initial: GestureMethod }) {
  useGestureClock(wid, gesture, initial);
  return null;
}
