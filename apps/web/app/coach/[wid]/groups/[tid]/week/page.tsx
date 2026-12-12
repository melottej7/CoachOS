import Link from 'next/link';
import { notFound } from 'next/navigation';
import { addDays, daySessionsSummary, formatShortDate, formatWeekday, isLocalDate, needsAttention, RESULT_STATE_LABELS, sessionState, todayIn, weekStart, type LocalDate, type ResultState } from '@coachos/domain';
import { requireActor } from '@/server/auth/session';
import { coachContext, isUuid } from '@/server/repo/context';
import { teamWeek, type TeamWeekItem } from '@/server/repo/group-sessions';
import { aiEnabled } from '@/server/ai/settings';
import { Cluster, EmptyState, Eyebrow, Heading, Icon, LinkButton, SegmentedLinks, Stack, Text } from '@/design';
import { cx } from '@/design/cx';
import s from '@/views/coach/calendar/calendar.module.css';
import { WeekNav } from '@/views/coach/calendar/week-nav';
import { CalendarChooser } from '@/views/coach/calendar/calendar-chooser';
import { listAssignedAthletes } from '@/server/repo/coach';
import { listTeamRefs } from '@/server/repo/portfolio';

export const metadata = { title: 'Semaine du groupe' };

const day = (d: string) => formatShortDate(d).replace(/\.$/, '');

/** Décision 2026-12-08-semaine-du-groupe : une séance publiée, passée et sans retour est « sans nouvelle », à regarder. */
const live = (it: TeamWeekItem) => it.status === 'published' && !it.canceled;
const stateOf = (it: TeamWeekItem, today: LocalDate) => sessionState({ localDate: it.localDate as LocalDate, state: (it.result as ResultState | null) ?? null }, today);

function Cell({ it, href, today }: { it: TeamWeekItem; href: string; today: LocalDate }) {
  const silent = live(it) && stateOf(it, today) === 'silent';
  const tag = it.canceled ? 'Annulée'
    : it.result ? RESULT_STATE_LABELS[it.result as ResultState]
    : it.status === 'draft' ? 'Brouillon' : it.status === 'changed' ? 'Modifiée, non republiée' : silent ? 'Sans nouvelle' : 'Publiée';
  const tone = it.canceled || it.status !== 'published' ? s.cellPending : it.result === 'completed' ? s.cellDone : it.result === 'missed' || silent ? s.cellMissed : undefined;
  return (
    <Link href={href} className={cx(s.cell, tone)}>
      <span className={s.cellTitle}>{it.groupSessionId ? <Icon name="users" size={14} /> : null}{it.title}</span>
      <span className={s.cellTag}>{tag}</span>
    </Link>
  );
}

/** CE-G2-03, refonte Chrono (D-148) : la semaine d’un groupe avec l’état de chaque élève. */
export default async function TeamWeek({ params, searchParams }: { params: Promise<{ wid: string; tid: string }>; searchParams: Promise<{ semaine?: string; vue?: string }> }) {
  const { wid, tid } = await params;
  const { semaine, vue } = await searchParams;
  const actor = await requireActor();
  const ctx = await coachContext(actor.userId, wid);
  if (!ctx || !isUuid(tid)) notFound();
  const today = todayIn(ctx.workspace.timeZone);
  const monday = weekStart(semaine && isLocalDate(semaine) ? semaine : today);
  const days = Array.from({ length: 7 }, (_, k) => addDays(monday, k));
  const [w, roster, teams] = await Promise.all([teamWeek(actor.userId, wid, tid, monday, days[6]!), listAssignedAthletes(actor.userId, wid), listTeamRefs(actor.userId, wid)]);
  if (!w) notFound();
  const base = `/coach/${wid}`;
  const aiOn = await aiEnabled(actor.userId, wid);
  const here = `${base}/groups/${tid}/week`;
  const published = w.items.filter((i) => i.status === 'published' && !i.canceled).length;
  const drafts = w.items.filter((i) => i.status !== 'published').length;
  const without = w.members.filter((m) => !w.items.some((i) => i.athleteId === m.id && !i.canceled));
  // Décision 2026-12-08-semaine-du-groupe : qui regarder dans le groupe (séance sans nouvelle, non faite, faite en partie).
  const look = new Set(w.items.filter((i) => live(i) && needsAttention(stateOf(i, today))).map((i) => i.athleteId));
  const onlyLook = vue === 'regarder';
  const members = onlyLook ? w.members.filter((m) => look.has(m.id)) : w.members;
  const weekHref = (m: string, v?: string) => { const q = new URLSearchParams(); if (m !== weekStart(today)) q.set('semaine', m); if (v) q.set('vue', v); return q.size ? `${here}?${q}` : here; };
  return (
    <Stack gap={6}>
      <Cluster><LinkButton href={`${base}/group-sessions`} variant="ghost" size="sm" icon="chevronLeft">Séances de groupe</LinkButton></Cluster>
      {/* D-274 : le calendrier de qui ? Moi (coach), un élève ou un groupe. */}
      <CalendarChooser wid={wid} week={monday} selected={`t:${tid}`} teams={teams.some((t) => t.id === tid) ? teams : [...teams, { id: tid, name: w.name }]}
        athletes={roster.filter((a) => a.state !== 'archived').map((a) => ({ id: a.id, name: a.displayName + (a.state === 'invited' ? ' (invité·e)' : '') }))} />
      <Cluster between gap={3} align="end">
        <Stack gap={1}>
          <Eyebrow tone="coach">Groupe · {w.name}</Eyebrow>
          <Heading level={1} size={1}>Semaine du {day(monday)}</Heading>
          <Text muted>{published} séance{published > 1 ? 's' : ''} publiée{published > 1 ? 's' : ''} · {drafts} brouillon{drafts > 1 ? 's' : ''} ou modification{drafts > 1 ? 's' : ''} à publier{without.length ? ` · sans séance : ${without.map((m) => m.name.split(' ')[0]).join(', ')}` : ''}</Text>
        </Stack>
        <Cluster gap={2}>
          <LinkButton href={`${base}/groups/${tid}/sessions/new?date=${days.find((d) => d >= today) ?? monday}`} variant="primary" icon="plus">Séance pour le groupe</LinkButton>
          {aiOn ? <LinkButton href={`${base}/groups/${tid}/programme-ia`} icon="bolt">Programme avec l’IA</LinkButton> : null}
        </Cluster>
      </Cluster>
      <Cluster gap={2}>
        {/* D-269 : la semaine affichée entre les flèches ; « Revenir à cette semaine » à part. */}
        <WeekNav monday={monday} today={today} href={(m) => weekHref(m, onlyLook ? 'regarder' : undefined)} />
        {w.members.length ? <SegmentedLinks label="Quels élèves ?" items={[{ href: weekHref(monday), label: `Tous (${w.members.length})`, current: !onlyLook }, { href: weekHref(monday, 'regarder'), label: `À regarder (${look.size})`, current: onlyLook }]} /> : null}
      </Cluster>
      {w.members.length ? (
        <div className={s.tableFrame} tabIndex={0} role="region" aria-label={`Séances du groupe ${w.name}`}>
          <table className={s.teamWeek}>
            <caption className="ds-visually-hidden">Séances du groupe {w.name}, semaine du {day(monday)}, par élève et par jour</caption>
            <thead>
              <tr><th scope="col">Élève</th>{days.map((d) => <th key={d} scope="col" className={d === today ? s.todayCol : undefined}>{formatWeekday(d).slice(0, 3)} {day(d)}</th>)}</tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <th scope="row"><Link href={`${base}/athletes/${m.id}`}>{m.name}</Link>{m.state === 'invited' ? <Text as="span" size="sm" muted> · invité·e</Text> : null}</th>
                  {days.map((d) => {
                    const list = w.items.filter((i) => i.athleteId === m.id && i.localDate === d);
                    return (
                      <td key={d} className={d === today ? s.todayCol : undefined}>
                        {list.map((it) => <Cell key={it.id} it={it} today={today} href={it.groupSessionId && it.status !== 'published' ? `${base}/groups/${tid}/sessions/${it.groupSessionId}` : `${base}/athletes/${m.id}/workouts/${it.id}`} />)}
                        {!list.length ? <span className={s.none} aria-label="Aucune séance">·</span> : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Le groupe</th>
                {days.map((d) => {
                  const sum = daySessionsSummary(today, w.items.filter((i) => i.localDate === d && live(i) && w.members.some((m) => m.id === i.athleteId)).map((i) => ({ localDate: d, state: (i.result as ResultState | null) ?? null })));
                  return <td key={d} className={cx(s.sumCell, d === today && s.todayCol)}>{sum.total ? <>{sum.done}/{sum.total} faite{sum.done > 1 ? 's' : ''}{sum.attention ? <span className={s.sumLook}> · {sum.attention} à regarder</span> : null}</> : <span className={s.none}>·</span>}</td>;
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      ) : <EmptyState icon="users" title="Aucun élève suivi dans ce groupe" action={<LinkButton href={`${base}/athletes?team=${tid}`} variant="primary">Ajouter des élèves</LinkButton>} />}
      <Text size="sm" muted>L’icône de groupe marque une séance créée pour le groupe. Un brouillon de groupe ouvre la séance de groupe pour l’adapter ou la publier.</Text>
    </Stack>
  );
}
