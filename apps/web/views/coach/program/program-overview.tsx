import Link from 'next/link';
import {
  addDays, dayOfMonth, describeBlock, formatDuration, formatShortDate, formatWeekday, formatWeekRange, INTENSITY_BAND_LABELS, OVERVIEW_BANDS, overviewMinutes, overviewShares,
  RESULT_STATE_LABELS, sessionView, SPORT_LABELS, WORKOUT_STATUS_LABELS, weekStart, type OverviewBand, type OverviewWeek, type ResultState,
} from '@coachos/domain';
import type { RaceCard } from '@/server/repo/coach';
import type { ProgramSession } from '@/server/repo/program-overview';
import { Badge, Icon, LinkButton, SessionStrip, Text, type Tone } from '@/design';
import { cx } from '@/design/cx';
import s from './overview.module.css';

/** Trois crans, du plus loin au plus près. */
export const DETAILS = ['semaines', 'seances', 'tout'] as const;
export type OverviewDetail = (typeof DETAILS)[number];

type Week = OverviewWeek<ProgramSession>;
const BAND_LABELS: Record<OverviewBand, string> = { ...INTENSITY_BAND_LABELS, unknown: 'Sans déroulé' };
const SHORT: Record<OverviewBand, string> = { easy: 'Endurance', specific: 'Spécifique', intense: 'Intense', strength: 'Renforcement', unknown: 'Sans déroulé' };
const RESULT_TONE: Record<ResultState, Tone> = { completed: 'success', partial: 'warning', postponed: 'info', missed: 'neutral' };
const STATUS_TONE: Record<ProgramSession['status'], Tone> = { draft: 'neutral', published: 'success', changed: 'warning' };

const hm = (min: number) => formatDuration(min * 60) ?? '0 min';
const pl = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const volume = (w: Week) => (w.minutes ? `${w.atLeast ? 'au moins ' : ''}${hm(w.minutes)}` : 'durée inconnue');
const shares = (w: Week) => overviewShares(w.mix).map((x) => `${SHORT[x.band]} ${x.pct} %`).join(' · ');
const inWeek = (races: RaceCard[], monday: string) => races.filter((r) => weekStart(r.localDate) === monday);

/** Le programme en un coup d’œil : une colonne par semaine, empilée par intensité ; chaque colonne ouvre sa semaine. */
export function OverviewChart({ weeks, races, today }: { weeks: Week[]; races: RaceCard[]; today: string }) {
  const max = Math.max(...weeks.map((w) => w.minutes), 1);
  const used = OVERVIEW_BANDS.filter((b) => weeks.some((w) => w.mix[b] > 0));
  const now = weekStart(today);
  // Une date sous chaque colonne tant qu’elles tiennent, sinon une sur deux, trois ou quatre.
  const step = Math.max(1, Math.ceil(weeks.length / 13));
  return (
    <figure className={s.chart} aria-label="Volume prévu par semaine et part de chaque intensité">
      <div className={s.scroll}>
        <div className={s.plot} style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(22px, 1fr))` }}>
          {weeks.map((w, i) => {
            const race = inWeek(races, w.monday);
            const text = `Semaine du ${formatShortDate(w.monday)} : ${w.sessions.length ? `${volume(w)}, ${pl(w.sessions.length, 'séance')}` : 'rien de prévu'}${race.length ? `, course : ${race.map((r) => r.title).join(', ')}` : ''}`;
            return (
              <a key={w.monday} href={`#semaine-${w.monday}`} className={cx(s.col, w.monday === now && s.now, w.monday < now && s.past)} title={[text, shares(w)].filter(Boolean).join(' · ')} aria-label={text}>
                <span className={s.track} aria-hidden="true">
                  {race.length ? <span className={s.flag}><Icon name="flag" size={14} /></span> : null}
                  <span className={s.bar} style={{ height: `${w.minutes ? Math.max(3, Math.round((w.minutes / max) * 88)) : 0}%` }}>
                    {OVERVIEW_BANDS.map((b) => (w.mix[b] > 0 ? <span key={b} className={s[b]} style={{ flexGrow: w.mix[b] }} /> : null))}
                  </span>
                </span>
                <span className={cx(s.tick, i % step !== 0 && s.tickOff, i % (step * 2) !== 0 && s.tickWide)} aria-hidden="true">{formatShortDate(w.monday)}</span>
              </a>
            );
          })}
        </div>
      </div>
      <figcaption className={s.legend}>
        {used.map((b) => <span key={b}><i className={cx(s.swatch, s[b])} aria-hidden="true" />{BAND_LABELS[b]}</span>)}
      </figcaption>
    </figure>
  );
}

function SessionLine({ x, base, open }: { x: ProgramSession; base: string; open: boolean }) {
  const min = overviewMinutes(x);
  const view = x.blocks.length ? sessionView(x.blocks, x.sport, undefined, x.durationSeconds) : null;
  return (
    <li>
      <details className={s.session} open={open} data-testid="programme-seance">
        <summary className={s.sessionHead}>
          <span className={s.day}>{formatWeekday(x.localDate).slice(0, 3)}. {dayOfMonth(x.localDate)}</span>
          <span className={s.sessionText}>
            <span className={s.sessionTitle}>{x.title}</span>
            <span className={s.meta}>{[SPORT_LABELS[x.sport], min ? hm(min) : null].filter(Boolean).join(' · ')}</span>
          </span>
          {x.result ? <Badge tone={RESULT_TONE[x.result]}>{RESULT_STATE_LABELS[x.result]}</Badge> : <Badge tone={STATUS_TONE[x.status]}>{WORKOUT_STATUS_LABELS[x.status]}</Badge>}
          <Icon name="chevronDown" size={16} className={s.chevron} />
        </summary>
        <div className={s.sessionBody}>
          {view ? <SessionStrip view={view} height={10} /> : null}
          {x.blocks.length ? <ul className={s.blocks}>{x.blocks.map((b, i) => <li key={i}>{describeBlock(b, x.sport)}</li>)}</ul> : null}
          {x.instructions ? <Text size="sm" prose>{x.instructions}</Text> : null}
          {!x.blocks.length && !x.instructions ? <Text size="sm" muted>Séance sans déroulé : seulement un titre{min ? ' et une durée' : ''}.</Text> : null}
          <div className={s.links}>
            <LinkButton href={`${base}/workouts/${x.id}`} size="sm">Ouvrir la séance</LinkButton>
            <LinkButton href={`${base}/workouts/${x.id}/edit`} size="sm" variant="ghost" icon="edit">Modifier</LinkButton>
          </div>
        </div>
      </details>
    </li>
  );
}

/** Les semaines, à ouvrir une par une ou toutes d’un coup selon le cran choisi. */
export function OverviewWeeks({ weeks, races, today, detail, wid, aid }: { weeks: Week[]; races: RaceCard[]; today: string; detail: OverviewDetail; wid: string; aid: string }) {
  const now = weekStart(today);
  const base = `/coach/${wid}/athletes/${aid}`;
  const calendar = (m: string) => `/coach/${wid}/calendar?athlete=${aid}&week=${m}`;
  return (
    // Changer de cran repart de l’état du cran, même après avoir ouvert ou fermé des semaines à la main.
    <ol key={detail} className={s.weeks}>
      {weeks.map((w) => {
        const race = inWeek(races, w.monday);
        const past = addDays(w.monday, 6) < today;
        const badges = (
          <>
            {w.monday === now ? <Badge tone="coach">Cette semaine</Badge> : null}
            {race.map((r) => <Badge key={r.id} tone="signal">Course : {r.title}</Badge>)}
            {w.light ? <Badge tone="info">Allégée</Badge> : null}
            {w.toPublish ? <Badge>{w.toPublish} à publier</Badge> : null}
          </>
        );
        if (!w.sessions.length) {
          return (
            <li key={w.monday} id={`semaine-${w.monday}`} className={cx(s.week, s.empty)}>
              <span className={s.weekName}>{formatWeekRange(w.monday)}</span>{badges}
              <span className={s.meta}>Rien de prévu</span>
              {past ? null : <Link href={calendar(w.monday)} className={s.fill}>Préparer</Link>}
            </li>
          );
        }
        return (
          <li key={w.monday}>
            <details id={`semaine-${w.monday}`} className={cx(s.week, w.monday === now && s.weekNow)} open={detail !== 'semaines'} data-testid="programme-semaine">
              <summary className={s.weekHead}>
                <Icon name="chevronRight" size={18} className={s.chevron} />
                <span className={s.weekText}>
                  <span className={s.weekLine}><span className={s.weekName}>{formatWeekRange(w.monday)}</span>{badges}</span>
                  <span className={s.mix} aria-hidden="true">{OVERVIEW_BANDS.map((b) => (w.mix[b] > 0 ? <span key={b} className={s[b]} style={{ flexGrow: w.mix[b] }} /> : null))}</span>
                  <span className={s.meta}>{shares(w)}</span>
                </span>
                <span className={s.weekFacts}>
                  <strong>{volume(w)}</strong>
                  <span className={s.meta}>{past || w.done ? `${pl(w.done, 'faite')} sur ${w.sessions.length}` : pl(w.sessions.length, 'séance')}{w.delta ? ` · ${w.delta > 0 ? '+' : '−'}${Math.abs(w.delta)} %` : ''}</span>
                </span>
              </summary>
              <ul className={s.sessions}>{w.sessions.map((x) => <SessionLine key={x.id} x={x} base={base} open={detail === 'tout'} />)}</ul>
              <Link href={calendar(w.monday)} className={s.fill}>Ouvrir cette semaine dans le calendrier</Link>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
