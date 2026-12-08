'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  COACHOS_METHOD_LABELS, coachosMethodsOf, coachosOptions, LIBRARY_CATEGORY_LABELS, pushRecentTemplate, recentTemplates, searchTemplates, SPORT_LABELS,
  TEMPLATE_LEVEL_LABELS, TEMPLATE_LEVELS, templateSports, type CoachosMethod, type Modules, type Sport, type TemplateLevel, type TemplateOption, isHybrid
} from '@coachos/domain';
import { Icon, IconButton, Input, Text } from '@/design';
import { cx } from '@/design/cx';
import { FavoriteButton } from '@/views/coach/favorite-button';
import { prepareCoachos } from './coachos-prepare';
import s from './exercise-picker.module.css';

/**
 * D-201 · Partir d’une de ses séances types sans quitter la semaine de l’élève (ou la séance du groupe) : recherche,
 * sport de la séance en cours d’abord, dernières utilisées en tête ; un toucher remplit la séance, que le coach ajuste.
 * La séance type ne change pas. Les dernières utilisées sont retenues sur l’appareil, par espace.
 * D-214 : deux onglets, mes séances et les séances CoachOS (lecture seule), et un filtre par niveau réglé d’office sur
 * celui de l’élève ; les séances « tous niveaux » restent toujours proposées.
 * Bibliothèque, tranche 2 : séances CoachOS de tous les sports des modules allumés, rangées par sport puis par objectif.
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

export function TemplatePicker({ wid, options, coachos = null, level = null, sport, hasContent, hrefFor, onClose }: {
  wid: string;
  options: TemplateOption[];
  /** D-214 : proposer aussi les séances CoachOS, celles des modules allumés (musculation, endurance). */
  coachos?: Modules | null;
  /** D-214 : niveau de l’élève pour ce sport, filtre proposé d’office. */
  level?: TemplateLevel | null;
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
  const builtIn = useMemo(() => (coachos ? coachosOptions(coachos) : []), [coachos]);
  const [origin, setOrigin] = useState<'mine' | 'coachos'>(() => (options.length || !coachos ? 'mine' : 'coachos'));
  const [lvl, setLvl] = useState<TemplateLevel | null>(level);
  const [method, setMethod] = useState<CoachosMethod | null>(null);
  // Tranche 2 : le sport des séances CoachOS, celui de la séance en cours quand CoachOS en a.
  const [cosSport, setCosSport] = useState<Sport | null>(() => {
    const only = [...new Set(builtIn.map((o) => o.sport))];
    return builtIn.some((o) => o.sport === sport) ? sport : only.length === 1 ? only[0]! : null;
  });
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

  const mine = origin === 'mine';
  const pool = mine ? options : builtIn.filter((o) => !method || o.method === method);
  const sport_ = mine ? filter : cosSport;
  const sports = templateSports(mine ? options : builtIn, sport);
  const methods = !mine && cosSport ? coachosMethodsOf(cosSport) : [];
  const shown = searchTemplates(pool, q, sport_, lvl);
  // Une recherche trouve aussi dans les autres sports : le filtre range, il ne cache pas ce qu’on a nommé.
  const elsewhere = q.trim() && sport_ ? searchTemplates(pool, q, null, lvl).filter((o) => o.sport !== sport_) : [];
  // D-214 : et dans l’autre onglet.
  const otherSide = q.trim() ? searchTemplates(mine ? builtIn : options, q, null, lvl) : [];
  const firstHit = shown[0] ?? elsewhere[0] ?? otherSide[0];
  const inSport = sport_ ? pool.filter((o) => o.sport === sport_) : pool;
  const recent = q.trim() ? [] : recentTemplates(inSport, recents).filter((o) => searchTemplates([o], '', null, lvl).length);
  // D-203 : les favorites du sport en cours, en tête.
  const favorites = q.trim() || !mine ? [] : searchTemplates(inSport.filter((o) => o.favorite), '', null, lvl);
  // Ce que le niveau cache, là où l’on cherche : le sport choisi, ou tous les sports quand on tape une recherche.
  const scope = q.trim() ? null : sport_;
  const hiddenByLevel = lvl ? searchTemplates(pool, q, scope).length - searchTemplates(pool, q, scope, lvl).length : 0;

  function pick(o: TemplateOption) {
    if (picked) return;
    if (hasContent && !window.confirm(`Remplacer ce que tu as commencé par « ${o.title} » ?`)) return;
    try { localStorage.setItem(recentsKey(wid), JSON.stringify(pushRecentTemplate(recents, o.id))); } catch { /* stockage indisponible */ }
    setPicked(o.id);
    // D-214 : une séance CoachOS fait d’abord entrer ses exercices dans la bibliothèque du coach (dessins, conseils).
    start(async () => {
      if (o.origin === 'coachos') await prepareCoachos(wid, o.id);
      router.push(hrefFor(o.id));
    });
  }

  const row = (o: TemplateOption, scope: string) => (
    <li key={`${scope}:${o.id}`} className={s.row}>
      <button type="button" className={cx(s.ex, picked === o.id && s.exOn)} disabled={Boolean(picked)} onClick={() => pick(o)}>
        <span className={s.exText}>
          <span className={s.exName}>{o.title}</span>
          <span className={s.exMeta}>
            {o.origin === 'coachos' ? `CoachOS · ${o.sport === 'strength' ? '' : `${SPORT_LABELS[o.sport]} · `}${o.method ? COACHOS_METHOD_LABELS[o.method] : ''}` : `${SPORT_LABELS[o.sport]} · ${LIBRARY_CATEGORY_LABELS[o.category]}`}
            {o.levels.length ? ` · ${o.levels.map((l) => TEMPLATE_LEVEL_LABELS[l]).join(', ')}` : ''} · {o.summary}{o.tier ? ` · Foulée ${o.tier}` : ''}
          </span>
          {o.blocks ? <span className={s.exMeta}>{o.blocks}</span> : null}
        </span>
        <Icon name="chevronRight" size={16} />
      </button>
      {o.origin === 'mine' ? <FavoriteButton url={`/api/v1/workspaces/${wid}/templates/${o.id}/favorite`} on={o.favorite} name={o.title} /> : null}
    </li>
  );

  return (
    <dialog ref={ref} className={s.sheet} aria-labelledby="tp-title" onClose={onClose} onCancel={onClose}>
      <div className={s.head}>
        <h2 id="tp-title" className={s.title}>Partir d’une séance type</h2>
        <IconButton icon="close" label="Fermer" onClick={() => ref.current?.close()} />
      </div>
      <div className={s.tools}>
        {builtIn.length ? (
          <div className={s.chips} role="radiogroup" aria-label="Séances">
            <button type="button" role="radio" aria-checked={mine} className={cx(s.chip, mine && s.chipOn)} onClick={() => setOrigin('mine')}>Mes séances · {options.length}</button>
            <button type="button" role="radio" aria-checked={!mine} className={cx(s.chip, !mine && s.chipOn)} onClick={() => setOrigin('coachos')}>Séances CoachOS · {builtIn.length}</button>
          </div>
        ) : null}
        <label className="ds-visually-hidden" htmlFor="tp-q">Chercher une séance type</label>
        <Input id="tp-q" type="search" placeholder="Chercher : côtes, tempo, 10 × 400…" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            // Le panneau vit dans le formulaire de la séance : Entrée ne doit jamais l’enregistrer.
            e.preventDefault();
            if (q.trim() && firstHit) pick(firstHit);
          }} />
        <div className={s.chips} role="radiogroup" aria-label="Niveau">
          {([null, ...TEMPLATE_LEVELS] as (TemplateLevel | null)[]).map((x) => (
            <button key={x ?? 'all'} type="button" role="radio" aria-checked={lvl === x} className={cx(s.chip, lvl === x && s.chipOn)} onClick={() => setLvl(x)}>
              {x ? TEMPLATE_LEVEL_LABELS[x] : 'Tous niveaux'}
            </button>
          ))}
        </div>
        {sports.length > 1 ? (
          <div className={s.chips} role="radiogroup" aria-label="Sport">
            {([null, ...sports] as (Sport | null)[]).map((x) => (
              <button key={x ?? 'all'} type="button" role="radio" aria-checked={sport_ === x} className={cx(s.chip, sport_ === x && s.chipOn)}
                onClick={() => { if (mine) setFilter(x); else { setCosSport(x); setMethod(null); } }}>
                {x ? SPORT_LABELS[x] : 'Tous'}
              </button>
            ))}
          </div>
        ) : null}
        {methods.length > 1 ? (
          <div className={s.chips} role="radiogroup" aria-label={cosSport === 'strength' ? 'Méthode' : isHybrid(cosSport) ? 'Type de séance' : 'Objectif'}>
            {([null, ...methods] as (CoachosMethod | null)[]).map((x) => (
              <button key={x ?? 'all'} type="button" role="radio" aria-checked={method === x} className={cx(s.chip, method === x && s.chipOn)} onClick={() => setMethod(x)}>
                {x ? COACHOS_METHOD_LABELS[x] : 'Toutes'}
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
          <section aria-label={mine ? 'Mes séances types' : 'Séances CoachOS'}>
            <h3 className={s.kind}>{mine ? 'Mes séances types' : 'Séances CoachOS'} · {shown.length}</h3>
            <ul className={s.exercises}>{shown.slice(0, MAX_ROWS).map((o) => row(o, 'all'))}</ul>
            {shown.length > MAX_ROWS ? <Text size="sm" muted>Et {shown.length - MAX_ROWS} autres : précise ta recherche pour les voir.</Text> : null}
          </section>
        ) : !elsewhere.length && !otherSide.length ? (
          <Text muted>
            {mine && !options.length ? 'Tu n’as pas encore de séance type. Coche « Ajouter aussi à mes séances types » en enregistrant une séance.' : 'Aucune séance type ne correspond.'}
            {sport_ && !q.trim() ? ' Essaie « Tous ».' : ''}
          </Text>
        ) : null}
        {hiddenByLevel > 0 ? (
          <Text size="sm" muted>{hiddenByLevel} autre{hiddenByLevel > 1 ? 's' : ''} pour un autre niveau : <button type="button" className={s.linkish} onClick={() => setLvl(null)}>voir tous les niveaux</button>.</Text>
        ) : null}
        {elsewhere.length ? (
          <section aria-label="Dans les autres sports">
            <h3 className={s.kind}>Dans les autres sports · {elsewhere.length}</h3>
            <ul className={s.exercises}>{elsewhere.slice(0, MAX_ROWS).map((o) => row(o, 'other'))}</ul>
          </section>
        ) : null}
        {otherSide.length ? (
          <section aria-label={mine ? 'Dans les séances CoachOS' : 'Dans mes séances'}>
            <h3 className={s.kind}>{mine ? 'Dans les séances CoachOS' : 'Dans mes séances'} · {otherSide.length}</h3>
            <ul className={s.exercises}>{otherSide.slice(0, 12).map((o) => row(o, 'side'))}</ul>
          </section>
        ) : null}
      </div>
      <div className={s.foot}>
        <Text size="sm" muted role="status">{picked ? 'La séance se remplit…' : 'Un toucher remplit la séance ; tu l’ajustes ensuite. La séance type (la tienne ou celle de CoachOS), elle, ne change pas.'}</Text>
      </div>
    </dialog>
  );
}
