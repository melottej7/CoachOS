'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import {
  LIBRARY_CATEGORY_LABELS, pushRecentTemplate, recentTemplates, searchTemplates, SPORT_LABELS, templateSports, type Sport, type TemplateOption,
} from '@coachos/domain';
import { Icon, IconButton, Input, Text } from '@/design';
import { cx } from '@/design/cx';
import { FavoriteButton } from '@/views/coach/favorite-button';
import s from './exercise-picker.module.css';

/**
 * D-201 · Partir d’une de ses séances types sans quitter la semaine de l’élève (ou la séance du groupe) : recherche,
 * sport de la séance en cours d’abord, dernières utilisées en tête ; un toucher remplit la séance, que le coach ajuste.
 * La séance type ne change pas. Les dernières utilisées sont retenues sur l’appareil, par espace.
 */
const recentsKey = (wid: string) => `coachos:seances-recentes:${wid}`;
function readRecents(wid: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(recentsKey(wid)) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 8) : [];
  } catch { return []; }
}
/** Au-delà, la recherche fait mieux que le défilement (bibliothèque Foulée : 324 séances). */
const MAX_ROWS = 60;

export function TemplatePicker({ wid, options, sport, hasContent, hrefFor, onClose }: {
  wid: string;
  options: TemplateOption[];
  /** Sport de la séance en cours : proposé d’abord. */
  sport: Sport;
  /** La séance a déjà un déroulé : on demande avant de le remplacer. */
  hasContent: boolean;
  hrefFor: (templateId: string) => string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Sport | null>(() => (options.some((o) => o.sport === sport) ? sport : null));
  const [recents, setRecents] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    ref.current?.showModal();
    setRecents(readRecents(wid));
    if (window.matchMedia('(pointer: fine)').matches) ref.current?.querySelector<HTMLInputElement>('#tp-q')?.focus();
  }, [wid]);
  // La page a rendu la séance choisie (ou c’était déjà elle) : le panneau se ferme.
  useEffect(() => { if (picked && !pending) onClose(); }, [picked, pending, onClose]);

  const sports = templateSports(options, sport);
  const shown = searchTemplates(options, q, filter);
  // Une recherche trouve aussi dans les autres sports : le filtre range, il ne cache pas ce qu’on a nommé.
  const elsewhere = q.trim() && filter ? searchTemplates(options, q).filter((o) => o.sport !== filter) : [];
  const firstHit = shown[0] ?? elsewhere[0];
  const inSport = filter ? options.filter((o) => o.sport === filter) : options;
  const recent = q.trim() ? [] : recentTemplates(inSport, recents);
  // D-203 : les favorites du sport en cours, en tête.
  const favorites = q.trim() ? [] : inSport.filter((o) => o.favorite);

  function pick(o: TemplateOption) {
    if (picked) return;
    if (hasContent && !window.confirm(`Remplacer ce que tu as commencé par « ${o.title} » ?`)) return;
    try { localStorage.setItem(recentsKey(wid), JSON.stringify(pushRecentTemplate(recents, o.id))); } catch { /* stockage indisponible */ }
    setPicked(o.id);
    start(() => router.push(hrefFor(o.id)));
  }

  const row = (o: TemplateOption, scope: string) => (
    <li key={`${scope}:${o.id}`} className={s.row}>
      <button type="button" className={cx(s.ex, picked === o.id && s.exOn)} disabled={Boolean(picked)} onClick={() => pick(o)}>
        <span className={s.exText}>
          <span className={s.exName}>{o.title}</span>
          <span className={s.exMeta}>{SPORT_LABELS[o.sport]} · {LIBRARY_CATEGORY_LABELS[o.category]} · {o.summary}{o.tier ? ` · Foulée ${o.tier}` : ''}</span>
          {o.blocks ? <span className={s.exMeta}>{o.blocks}</span> : null}
        </span>
        <Icon name="chevronRight" size={16} />
      </button>
      <FavoriteButton url={`/api/v1/workspaces/${wid}/templates/${o.id}/favorite`} on={o.favorite} name={o.title} />
    </li>
  );

  return (
    <dialog ref={ref} className={s.sheet} aria-labelledby="tp-title" onClose={onClose} onCancel={onClose}>
      <div className={s.head}>
        <h2 id="tp-title" className={s.title}>Partir d’une de mes séances</h2>
        <IconButton icon="close" label="Fermer" onClick={() => ref.current?.close()} />
      </div>
      <div className={s.tools}>
        <label className="ds-visually-hidden" htmlFor="tp-q">Chercher une séance type</label>
        <Input id="tp-q" type="search" placeholder="Chercher : côtes, tempo, 10 × 400…" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            // Le panneau vit dans le formulaire de la séance : Entrée ne doit jamais l’enregistrer.
            e.preventDefault();
            if (q.trim() && firstHit) pick(firstHit);
          }} />
        {sports.length > 1 ? (
          <div className={s.chips} role="radiogroup" aria-label="Sport">
            {([null, ...sports] as (Sport | null)[]).map((x) => (
              <button key={x ?? 'all'} type="button" role="radio" aria-checked={filter === x} className={cx(s.chip, filter === x && s.chipOn)} onClick={() => setFilter(x)}>
                {x ? SPORT_LABELS[x] : 'Tous'}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className={s.list}>
        {favorites.length ? (
          <section aria-label="Favorites">
            <h3 className={s.kind}>Favorites</h3>
            <ul className={s.exercises}>{favorites.map((o) => row(o, 'fav'))}</ul>
          </section>
        ) : null}
        {recent.length ? (
          <section aria-label="Récentes">
            <h3 className={s.kind}>Récentes</h3>
            <ul className={s.exercises}>{recent.map((o) => row(o, 'recent'))}</ul>
          </section>
        ) : null}
        {shown.length ? (
          <section aria-label="Mes séances types">
            <h3 className={s.kind}>Mes séances types · {shown.length}</h3>
            <ul className={s.exercises}>{shown.slice(0, MAX_ROWS).map((o) => row(o, 'all'))}</ul>
            {shown.length > MAX_ROWS ? <Text size="sm" muted>Et {shown.length - MAX_ROWS} autres : précise ta recherche pour les voir.</Text> : null}
          </section>
        ) : !elsewhere.length ? <Text muted>Aucune séance type ne correspond.{filter && !q.trim() ? ' Essaie « Tous ».' : ''}</Text> : null}
        {elsewhere.length ? (
          <section aria-label="Dans les autres sports">
            <h3 className={s.kind}>Dans les autres sports · {elsewhere.length}</h3>
            <ul className={s.exercises}>{elsewhere.slice(0, MAX_ROWS).map((o) => row(o, 'other'))}</ul>
          </section>
        ) : null}
      </div>
      <div className={s.foot}>
        <Text size="sm" muted role="status">{picked ? 'La séance se remplit…' : 'Un toucher remplit la séance ; tu l’ajustes ensuite. La séance type, elle, ne change pas.'}</Text>
      </div>
    </dialog>
  );
}
