'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Mascot } from './mascot';
import { choosePlace, matchPath, placeName, TOURS, type TourId } from './tours';
import { Button, cx } from '@/design';
import c from './tour-host.module.css';

type State = { id: TourId; step: number } | null;

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(key: string) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key: string, v: string | null) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch { /* stockage indisponible */ } },
};

/** Texte qui s’écrit lettre par lettre (sauf mouvement réduit) ; un toucher le complète. */
function Typed({ text, onTyping, hiddenClass = 'visually-hidden' }: { text: string; onTyping?: (typing: boolean) => void; hiddenClass?: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (reducedMotion()) { setN(text.length); return; }
    setN(0);
    const t = setInterval(() => setN((c) => (c >= text.length ? (clearInterval(t), c) : c + 2)), 22);
    return () => clearInterval(t);
  }, [text]);
  const typing = n < text.length;
  useEffect(() => { onTyping?.(typing); }, [typing, onTyping]);
  return (
    <span onClick={() => setN(text.length)}>
      <span aria-hidden="true">{text.slice(0, n)}</span>
      <span className={hiddenClass}>{text}</span>
    </span>
  );
}

/**
 * Visite du guide CoachOS sur les vrais écrans (CE-C-01, D-028). Inspirée de Foulée :
 * personnage en pied qui montre l’élément, projecteur, barre « Passer · Voix · points · Suivant »,
 * progression par action.
 * L’état est gardé dans ce navigateur (commodité, pas de donnée métier).
 */
export function TourHost({ space, wid }: { space: 'athlete' | 'coach'; wid: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const startParam = searchParams.get('tour');
  const router = useRouter();
  const root = space === 'athlete' ? `/athlete/${wid}` : `/coach/${wid}`;
  const key = `coachos_tour:${wid}:${space}`;
  const [state, setState] = useState<State>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [status, setStatus] = useState<'searching' | 'shown' | 'elsewhere'>('searching');
  const [voice, setVoice] = useState(false);
  const target = useRef<Element | null>(null);
  // Sens du dernier déplacement : une étape facultative absente se saute dans ce sens.
  const dir = useRef<1 | -1>(1);
  const [found, setFound] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  // D-222 : la bulle change de bord seulement quand la page est immobile et qu’elle cacherait l’élément visé.
  const [place, setPlace] = useState<'top' | 'bottom'>('bottom');
  const panel = useRef<HTMLDivElement | null>(null);

  const save = useCallback((s: State) => {
    setState(s);
    store.set(key, s ? JSON.stringify(s) : null);
  }, [key]);

  const start = useCallback(() => {
    const id: TourId = space === 'athlete' ? 'athlete' : document.querySelector('[data-tour="add-athlete"], [data-tour="first-steps"]') ? 'coach-empty' : 'coach';
    dir.current = 1;
    save({ id, step: 0 });
    if (!matchPath(TOURS[id][0]!.path, window.location.pathname, root)) router.push(TOURS[id][0]!.href?.(wid) ?? root);
  }, [space, save, root, router, wid]);

  const finish = useCallback(() => {
    save(null);
    store.set(`${key}:seen`, '1');
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }, [save, key]);

  const go = useCallback((delta: number) => {
    dir.current = delta < 0 ? -1 : 1;
    setState((cur) => {
      if (!cur) return cur;
      const next = cur.step + delta;
      if (next >= TOURS[cur.id].length) { store.set(key, null); store.set(`${key}:seen`, '1'); return null; }
      const s = { id: cur.id, step: Math.max(0, next) };
      store.set(key, JSON.stringify(s));
      return s;
    });
  }, [key]);

  // Reprise et démarrage par l’adresse (?tour=start).
  useEffect(() => {
    setVoice(store.get('coachos_tour_voice') === '1');
    const url = new URL(window.location.href);
    if (url.searchParams.get('tour') === 'start') {
      url.searchParams.delete('tour');
      window.history.replaceState(null, '', url.pathname + (url.search ? url.search : ''));
      setTimeout(start, 300);
      return;
    }
    const raw = store.get(key);
    if (raw) { try { setState(JSON.parse(raw) as State); } catch { store.set(key, null); } }
    // Relancé à chaque navigation : la mise en page reste montée entre les pages de l’espace.
  }, [key, start, pathname, startParam]);

  const step = state ? TOURS[state.id][state.step] : null;

  // Résolution de l’élément visé sur la page courante.
  useEffect(() => {
    target.current = null;
    setRect(null);
    setFound(null);
    if (!step) return;
    if (!matchPath(step.path, pathname, root)) {
      // Une navigation peut être en cours (étape « action ») : attendre avant de conclure.
      setStatus('searching');
      const wait = setTimeout(() => (step.optional ? go(dir.current) : setStatus('elsewhere')), dir.current < 0 ? 0 : 1500);
      return () => clearTimeout(wait);
    }
    if (!step.targets?.length) { setStatus('shown'); return; }
    setStatus('searching');
    let tries = 0;
    const find = () => {
      const visible = (x: Element | null) => Boolean(x && x.getClientRects().length);
      const el = step.targets!.map((t) => [...document.querySelectorAll(`[data-tour="${t}"]`)].find(visible) ?? null).find(Boolean) ?? null;
      if (el) {
        target.current = el;
        setFound(el.getAttribute('data-tour'));
        el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
        setStatus('shown');
        return;
      }
      if (++tries < 15) { timer = setTimeout(find, 100); return; }
      if (step.optional) go(dir.current);
      else setStatus('shown');
    };
    let timer = setTimeout(find, 50);
    return () => clearTimeout(timer);
  }, [step, pathname, root, go]);

  // Suivi de la position (défilement, redimensionnement, contenu qui bouge).
  useEffect(() => {
    if (status !== 'shown' || !target.current) return;
    let frame = 0;
    let last = '';
    let still = 0;
    const loop = () => {
      const el = target.current;
      if (el && el.isConnected) {
        const r = el.getBoundingClientRect();
        setRect(r);
        const sig = `${Math.round(r.top)}:${Math.round(r.height)}`;
        still = sig === last ? still + 1 : 0;
        last = sig;
        // Pendant le défilement doux, l’élément traverse l’écran : attendre qu’il s’arrête (D-222).
        if (still === 6) setPlace((p) => choosePlace(p, r, panel.current?.offsetHeight ?? 220, window.innerHeight));
      }
      frame = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [status, step]);

  // Étape « action » : avancer quand l’élément visé est touché.
  useEffect(() => {
    const el = target.current;
    if (!step || step.action !== 'click' || !el || status !== 'shown') return;
    const onClick = () => go(1);
    el.addEventListener('click', onClick, { capture: true });
    return () => el.removeEventListener('click', onClick, { capture: true });
  }, [step, status, go]);

  // Voix française facultative.
  useEffect(() => {
    if (!step || !voice || typeof speechSynthesis === 'undefined') return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(step.text);
    u.lang = 'fr-FR';
    speechSynthesis.speak(u);
  }, [step, voice]);

  // D-169 : suivre une action des « Premiers pas » met fin à la visite ; sa bulle ne recouvre pas la page où l’on travaille.
  useEffect(() => {
    if (!state) return;
    const onClick = (e: MouseEvent) => { if ((e.target as Element | null)?.closest?.('[data-tour-end]')) finish(); };
    document.addEventListener('click', onClick, { capture: true });
    return () => document.removeEventListener('click', onClick, { capture: true });
  }, [state, finish]);

  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, finish]);

  const total = state ? TOURS[state.id].length : 0;
  const onTop = place === 'top';
  // Audit d’usage : pendant « Suivre » (chrono, séries), la visite se tait ; elle reprend là où elle en était en sortant.
  const suspended = space === 'athlete' && /\/suivre(\/|$)/.test(pathname);
  const pad = 6;

  const where = step && status === 'elsewhere' ? placeName(step.path) : null;
  // D-222 : entre deux étapes (recherche de l’élément suivant), la bulle reste en place avec l’étape précédente
  // au lieu de disparaître puis de réapparaître ; ses boutons sont inactifs le temps de la recherche.
  const live = step && state && status !== 'searching' ? { state, step, status, rect, where, found } : null;
  const lastView = useRef<NonNullable<typeof live> | null>(null);
  if (!state) lastView.current = null;
  else if (live) lastView.current = live;
  const view = live ?? (state ? lastView.current : null);
  const busy = !live;
  const pose = view && view.status === 'shown' && view.rect ? (onTop ? 'point-down' : 'point-up') : 'wave';
  const toggleVoice = () => { const v = !voice; setVoice(v); store.set('coachos_tour_voice', v ? '1' : '0'); if (!v && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); };

  // Refonte Chrono (D-141, D-143) : habillage du design system (clair et sombre), chez l’élève comme chez le coach.
  // Le personnage n’a plus de bouton permanent : il n’apparaît que pendant la visite, relancée depuis le Profil ou le menu du compte.
  return (
    <>
      {view && !suspended ? (
        <>
          {view.rect && view.status === 'shown' ? (
            <div className={c.spot} aria-hidden="true"
              style={{ top: view.rect.top - pad, left: view.rect.left - pad, width: view.rect.width + pad * 2, height: view.rect.height + pad * 2 }} />
          ) : <div className={c.dim} aria-hidden="true" />}
          <div ref={panel} className={cx(c.panel, onTop ? c.atTop : c.atBottom)} role="dialog" aria-modal="false" aria-label="Visite guidée CoachOS" aria-busy={busy || undefined}>
            <div className={c.talk}>
              <span className={c.mascot} key={`${view.state.id}-${view.state.step}`}>
                <Mascot full size={88} mood={view.step.mood} pose={pose} talking={typing && view.status === 'shown'} />
              </span>
              <p className={c.bubble} aria-live="polite">
                {view.where ? (
                  <>La suite de la visite se passe sur {view.where.startsWith('la ') || view.where.startsWith('une ') ? view.where : <>la page « {view.where} »</>}.
                    <span className={c.where}>{view.step.href ? 'Je t’y emmène ?' : 'Ouvre-la, je reprendrai là-bas. Tu peux aussi passer cette étape.'}</span></>
                ) : <Typed text={(view.found && view.step.textFor?.[view.found]) || view.step.text} onTyping={setTyping} hiddenClass="ds-visually-hidden" />}
              </p>
            </div>
            <div className={c.bar}>
              <Button variant="ghost" size="sm" onClick={finish}>{view.where ? 'Arrêter la visite' : 'Passer'}</Button>
              <Button variant="ghost" size="sm" icon={voice ? 'check' : undefined} aria-pressed={voice} onClick={toggleVoice}>Voix</Button>
              <span className={c.progress} role="img" aria-label={`Étape ${view.state.step + 1} sur ${total}`}>
                <span className={c.dots} aria-hidden="true">{Array.from({ length: total }, (_, k) => <span key={k} className={k === view.state.step ? c.on : undefined} />)}</span>
                <span className={c.count} aria-hidden="true">{view.state.step + 1} / {total}</span>
              </span>
              <span className={c.actions}>
                {view.state.step > 0 && !view.where ? <Button size="sm" disabled={busy} onClick={() => go(-1)}>Précédent</Button> : null}
                {view.where ? (
                  view.step.href
                    ? <Button variant="coach" size="sm" onClick={() => router.push(view.step.href!(wid))}>Y aller</Button>
                    : <Button variant="coach" size="sm" onClick={() => go(1)}>Passer cette étape</Button>
                ) : view.step.action === 'click' && target.current ? (
                  <span className={c.hint}>Touche l’élément en surbrillance</span>
                ) : (
                  <Button variant="coach" size="sm" disabled={busy} onClick={() => go(1)}>{view.state.step + 1 === total ? 'Terminer' : 'Suivant'}</Button>
                )}
              </span>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
