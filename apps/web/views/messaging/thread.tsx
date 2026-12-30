'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { formatVoiceDuration, MESSAGE_REACTIONS, VOICE_MAX_SECONDS, type ResultState } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';
import { useIntent } from '@/components/use-intent';
import type { UiAppointment, UiMessage } from '@/components/messaging';
import { useKeptText } from '@/components/use-kept-text';
import { noteGestureMethod } from '@/components/gesture-clock';
import { AnchorButton, Avatar, Badge, Button, Icon, IconButton, LinkButton, Text } from '@/design';
import { cx } from '@/design/cx';
import { QuickReply } from '@/views/coach/review-actions';
import s from './thread.module.css';

// Messagerie (CE-H-07, CE-E-02, CE-H-08, CE-H-09, D-033), refonte Chrono (D-135). Tout envoi est un geste explicite.

type Target = { kind: 'direct'; athleteId: string; conversationId: string | null } | { kind: 'team'; teamId: string };

const base = (wid: string) => `/api/v1/workspaces/${wid}`;
const GROUP_GAP = 5 * 60_000; // bulles regroupées si moins de 5 min entre deux messages du même auteur
const STAMP_GAP = 30 * 60_000; // heure affichée au-dessus après 30 min de silence
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

async function ensureConversation(wid: string, t: Target): Promise<string | null> {
  if (t.kind !== 'direct') return null;
  if (t.conversationId) return t.conversationId;
  const r = await mutate<{ id: string }>('POST', `${base(wid)}/athletes/${t.athleteId}/conversations`, {}, newKey());
  return r.ok ? r.data.id : null;
}

function sendUrl(wid: string, t: Target, cid: string | null, what: 'messages' | 'voice' | 'receipt') {
  return t.kind === 'team' ? `${base(wid)}/teams/${t.teamId}/${what}` : `${base(wid)}/conversations/${cid}/${what}`;
}

const KIND = { video: { icon: 'monitor', label: 'Appel vidéo' }, call: { icon: 'chat', label: 'Appel' }, in_person: { icon: 'users', label: 'Rendez-vous' } } as const;

/** Fichier agenda (.ics) généré dans le navigateur : rien n’est envoyé à un service tiers. */
function icsHref(a: UiAppointment): string {
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const start = new Date(a.startsAt);
  const end = new Date(start.getTime() + a.durationMin * 60_000);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CoachOS//FR', 'BEGIN:VEVENT', `UID:${a.id}@coachos`, `DTSTAMP:${fmt(start)}`,
    `DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`, `SUMMARY:${a.title.replace(/[,;\\]/g, ' ')}`,
    ...(a.videoUrl ? [`URL:${a.videoUrl}`, `LOCATION:${a.videoUrl}`] : []), 'END:VEVENT', 'END:VCALENDAR',
  ];
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join('\r\n'))}`;
}

function AppointmentCard({ a }: { a: UiAppointment }) {
  const k = KIND[a.kind];
  const live = a.status === 'planned' && !a.past;
  return (
    <div className={cx(s.appt, a.status === 'canceled' && s.apptCanceled)}>
      <div className={s.apptTop}>
        <span className={s.apptIcon} aria-hidden="true"><Icon name={k.icon} size={20} /></span>
        <div>
          <p className={s.apptKind}>{k.label}{a.status === 'canceled' ? ' · annulé' : a.status === 'done' ? ' · fait' : a.past ? ' · passé' : ''}</p>
          <p className={s.apptTitle}>{a.title}</p>
        </div>
      </div>
      <p className={s.apptWhen}>{a.dateLabel}<br />{a.time} – {a.endTime} · {a.durationMin} min</p>
      {live ? (
        <div className={s.apptActions}>
          {a.kind === 'video' && a.videoUrl ? <AnchorButton href={a.videoUrl} target="_blank" rel="noopener noreferrer" variant="coach" size="sm" icon="monitor">Rejoindre l’appel</AnchorButton> : null}
          <AnchorButton href={icsHref(a)} download="rendez-vous-coachos.ics" size="sm" icon="calendar">Ajouter à mon agenda</AnchorButton>
        </div>
      ) : null}
    </div>
  );
}

/** Lecteur vocal intégré à la bulle : lecture, barre de progression, durée. */
function VoicePlayer({ src, seconds, label }: { src: string; seconds: number; label: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  // D-273 : un vocal que l’appareil ne sait pas lire le dit, au lieu d’un bouton « pause » qui ne joue rien.
  const [failed, setFailed] = useState(false);
  const total = seconds || 1;
  const fail = () => { setPlaying(false); setFailed(true); };
  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) { a.pause(); return; }
    setFailed(false);
    if (a.error) a.load(); // nouvel essai après un échec
    // Refusé ou illisible : l’élément le signale par « error » ; un simple arrêt (pause pendant le chargement) n’est pas un échec.
    a.play().catch((e: unknown) => { if ((e as { name?: string } | null)?.name !== 'AbortError') fail(); });
  };
  return (
    <div className={s.voiceWrap}>
      <div className={s.voice}>
        <button type="button" className={s.voiceBtn} onClick={toggle} aria-label={playing ? `Mettre en pause : ${label}` : `Écouter : ${label}`}>
          <Icon name={playing ? 'pause' : 'play'} size={18} />
        </button>
        <div className={s.voiceTrack} aria-hidden="true">
          {Array.from({ length: 28 }, (_, i) => (
            <span key={i} className={i / 28 < pos / total ? s.voiceOn : undefined} style={{ blockSize: `${30 + ((i * 37) % 60)}%` }} />
          ))}
        </div>
        <span className={s.voiceTime}>{formatVoiceDuration(Math.round(playing || pos ? Math.max(0, total - pos) : total))}</span>
        <audio ref={audio} src={src} preload="none" playsInline onPlaying={() => { setPlaying(true); setFailed(false); }} onPause={() => setPlaying(false)} onError={fail}
          onEnded={() => { setPlaying(false); setPos(0); }} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} />
      </div>
      {failed ? <span className={s.voiceError} role="alert">Lecture impossible sur cet appareil. Réessaie, ou écoute-le sur un autre appareil.</span> : null}
    </div>
  );
}

/** Texte de message avec adresses web cliquables (http et https seulement). */
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<>"]+)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (!/^https?:\/\//.test(p)) return p;
        const url = p.replace(/[.,;:!?)»]+$/, '');
        const rest = p.slice(url.length);
        const internal = /^https?:\/\/[^/]+\/(athlete|coach)\//.test(url);
        return <span key={i}><a className={s.link} href={url} {...(internal ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>{url}</a>{rest}</span>;
      })}
    </>
  );
}

/** Message ou retour auquel on répond : ce que montre la barre « Réponse à… » et ce que reçoit le serveur. */
interface ReplyDraft { id: string; feedback: boolean; workoutId: string | null; name: string; mine: boolean; excerpt: string; label: string | null;
  /** D-272 : répondre à un retour non traité le marque traité (côté coach). */
  treat?: { workoutId: string; revision: number } | null }

/** D-272 · Côté coach : traiter un retour depuis la conversation, et ouvrir son détail (prévu face au fait). */
/** D-273 : `first`, `ai` et `after` servent au panneau de réponse (phrases toutes faites, réponse proposée par l’IA) ouvert sous le retour. */
export interface ThreadReview { athleteId: string; detailBase: string; first: string; ai: boolean; after: string;
  /** Brouillon de l’IA pour un message : éteint tant que l’interrupteur `COACHOS_AI_MESSAGE_REPLY` l’est. */
  aiMessages?: boolean }
const reviewUrl = (wid: string, athleteId: string, workoutId: string) => `/api/v1/workspaces/${wid}/athletes/${athleteId}/workouts/${workoutId}/feedback/review`;

const LONG_PRESS_MS = 420;
const SWIPE_REPLY_PX = 56;

/** « Tu as répondu à Lucas », « Marine t’a répondu », « Lucas a répondu à Marie »… */
const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

function replyCaption(m: UiMessage, authorFull: string): string {
  const r = { ...m.replyTo!, name: firstName(m.replyTo!.name) };
  const author = firstName(authorFull);
  if (!r.anchor && !r.name) return m.mine ? 'Tu as répondu à un message plus ancien' : `${author} a répondu à un message plus ancien`;
  const what = r.label ? 'retour' : null;
  if (m.mine) {
    if (r.mine) return what ? 'Tu as répondu à ton retour' : 'Tu t’es répondu';
    return what ? `Tu as répondu au retour de ${r.name}` : `Tu as répondu à ${r.name}`;
  }
  if (r.mine) return what ? `${author} a répondu à ton retour` : `${author} t’a répondu`;
  if (r.name === author) return `${author} a répondu à son message`;
  return `${author} a répondu à ${r.name}`;
}

/** Réactions affichées : celles du serveur, avec la mienne déjà changée si l’envoi est en cours. */
function withMine(list: UiMessage['reactions'], mine: string | null | undefined) {
  const base = list ?? [];
  if (mine === undefined) return base;
  const out = base.map((r) => ({ ...r })).map((r) => (r.mine ? { ...r, count: r.count - 1, mine: false } : r)).filter((r) => r.count > 0);
  if (mine) {
    const g = out.find((r) => r.emoji === mine);
    if (g) { g.count += 1; g.mine = true; } else out.push({ emoji: mine, count: 1, mine: true });
  }
  return out;
}

/** Fil façon messagerie instantanée : bulles regroupées, avatar de l’autre, heure entre deux échanges espacés,
 * répondre à un message précis, réagir d’un emoji, « Vu » (D-249). */
export function Thread({ wid, target, messages, showNames, emptyText, otherName, about, review }: {
  wid: string; target: Target; messages: UiMessage[]; showNames: boolean; emptyText: string; otherName?: string;
  about?: { workoutId: string; label: string } | null;
  /** D-272 : le coach traite les retours ici ; absent pour l’élève et les groupes. */
  review?: ThreadReview | null;
}) {
  const router = useRouter();
  const end = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);
  // D-253 : le dernier message reçu, même si tu as répondu depuis : l’accusé de lecture marque aussi ses notifications lues.
  const lastReceived = messages.filter((m) => !m.event && !m.mine).at(-1);
  // Décision 2026-12-08-messages-a-traiter : le dernier message écrit vient de l’élève, le coach peut demander un brouillon à l’IA.
  const lastWritten = messages.filter((m) => !m.event && !m.appointment && m.body.trim()).at(-1);
  // Pendant qu’un panneau de réponse est ouvert sous un retour (il a son propre brouillon de l’IA), la barre d’écriture n’en propose pas un second.
  const aiReply = review?.aiMessages && target.kind === 'direct' && lastWritten && !lastWritten.mine && !lastWritten.fromCoach ? { athleteId: target.athleteId, first: review.first } : null;
  const [reply, setReply] = useState<ReplyDraft | null>(null);
  // D-273 : un seul panneau de réponse ouvert à la fois, sous le retour concerné.
  const [answering, setAnswering] = useState<string | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);
  const [picker, setPicker] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [mine, setMine] = useState<Record<string, string | null>>({});
  const [reactError, setReactError] = useState<string | null>(null);
  // Décision 2026-12-30-modifier-un-message : le message en cours de correction, et le nouveau texte montré dès l’enregistrement.
  const [editing, setEditing] = useState<UiMessage | null>(null);
  const [fixed, setFixed] = useState<Record<string, string>>({});
  const canEdit = (m: UiMessage) => m.mine && !m.event && !m.voiceId && !m.appointment;
  // Décision 2026-12-09-gestes-instantanes : le message envoyé s’affiche tout de suite (« Envoi… ») ; il s’efface quand
  // la page relue contient un message de toi de plus avec ce texte, ou quand l’envoi échoue (le texte revient dans le champ).
  const [outbox, setOutbox] = useState<{ key: string; body: string; before: number }[]>([]);
  const mineWith = (body: string) => messages.filter((m) => m.mine && !m.event && m.body.trim() === body).length;
  useEffect(() => {
    setOutbox((o) => (o.length ? o.filter((x) => mineWith(x.body) <= x.before) : o));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);
  // Filtré au rendu aussi : jamais la bulle « Envoi… » et le message reçu du serveur à l’écran en même temps.
  const pendingOut = outbox.filter((x) => mineWith(x.body) <= x.before);
  useEffect(() => { if (outbox.length) end.current?.scrollIntoView({ block: 'end' }); }, [outbox.length]);
  const sending = {
    start: (body: string) => { const key = newKey(); setOutbox((o) => [...o, { key, body, before: mineWith(body) }]); return key; },
    fail: (key: string) => setOutbox((o) => o.filter((x) => x.key !== key)),
  };

  // Amène le dernier message en vue et marque comme lu le dernier message reçu (avec ses notifications, D-253).
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
    if (!lastReceived) return;
    const cid = target.kind === 'direct' ? target.conversationId : null;
    if (target.kind === 'direct' && !cid) return;
    void mutate('PUT', sendUrl(wid, target, cid, 'receipt'), { messageId: lastReceived.id }, newKey()).then((r) => { if (r.ok) router.refresh(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last?.id, lastReceived?.id]);

  // Nouveaux messages : relecture discrète toutes les 15 s quand l’onglet est visible.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, 15000);
    return () => clearInterval(t);
  }, [router]);

  // Réactions reçues du serveur : l’affichage provisoire n’a plus lieu d’être.
  useEffect(() => { setMine({}); setFixed({}); }, [messages]);

  // Échap ferme le menu ou le choix d’emoji.
  useEffect(() => {
    if (!sheet && !picker) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSheet(null); setPicker(null); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheet, picker]);

  const authorOf = (m: UiMessage) => (m.mine ? 'Toi' : showNames ? m.senderName : otherName ?? m.senderName);
  const sameAuthor = (a?: UiMessage, b?: UiMessage) => Boolean(a && b && !a.event && !b.event && !b.workout && !b.replyTo && a.mine === b.mine && a.senderName === b.senderName && Math.abs(b.at - a.at) < GROUP_GAP && a.day === b.day);

  function startReply(m: UiMessage) {
    setSheet(null);
    setPicker(null);
    if (m.event) {
      const e = m.event;
      setReply({ id: e.feedbackId, feedback: true, workoutId: e.workoutId, name: authorOf(m), mine: m.mine, label: e.title, excerpt: e.comment ?? `${e.state}${e.rpe !== null ? ` · effort ${e.rpe}/10` : ''}`,
        treat: review && !e.reviewed && typeof e.revision === 'number' ? { workoutId: e.workoutId, revision: e.revision } : null });
    } else {
      setReply({ id: m.id, feedback: false, workoutId: null, name: authorOf(m), mine: m.mine, label: null, excerpt: m.voiceId ? '🎤 Message vocal' : m.body });
    }
  }

  function startEdit(m: UiMessage) { setSheet(null); setPicker(null); setReply(null); setEditing(fixed[m.id] ? { ...m, body: fixed[m.id]! } : m); }

  async function react(m: UiMessage, emoji: string) {
    setSheet(null);
    setPicker(null);
    setReactError(null);
    const current = withMine(m.reactions, mine[m.id]).find((r) => r.mine)?.emoji ?? null;
    const next = current === emoji ? null : emoji;
    const cid = target.kind === 'direct' ? target.conversationId : null;
    const url = target.kind === 'team' ? `${base(wid)}/teams/${target.teamId}/messages/${m.id}/reaction` : `${base(wid)}/conversations/${cid}/messages/${m.id}/reaction`;
    setMine((x) => ({ ...x, [m.id]: next }));
    const r = await mutate('PUT', url, { emoji: next }, newKey());
    if (r.ok) router.refresh();
    else { setMine((x) => { const y = { ...x }; delete y[m.id]; return y; }); setReactError('Réaction non envoyée. Réessaie.'); }
  }

  async function copy(m: UiMessage) {
    setSheet(null);
    try { await navigator.clipboard.writeText(m.event ? m.event.comment ?? m.event.title : m.body); setCopied(m.id); setTimeout(() => setCopied(null), 1500); } catch { /* presse-papiers refusé */ }
  }

  function jump(anchor: string | null) {
    if (!anchor) return;
    const el = document.getElementById(`msg-${anchor}`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setFlash(anchor);
    setTimeout(() => setFlash((f) => (f === anchor ? null : f)), 1400);
  }

  const sheetMsg = sheet ? messages.find((m) => m.id === sheet) ?? null : null;

  return (
    <div className={s.chat}>
      <div className={s.list} role="log" aria-live="polite" aria-label="Messages">
        {messages.length ? messages.map((m, i) => {
          const prev = messages[i - 1];
          const next = messages[i + 1];
          const stamp = !prev || prev.day !== m.day || m.at - prev.at > STAMP_GAP;
          const first = stamp || !sameAuthor(prev, m);
          const lastOfGroup = !next || !sameAuthor(m, next) || next.day !== m.day || next.at - m.at > STAMP_GAP;
          const reactions = m.event ? [] : withMine(m.reactions, mine[m.id]);
          const author = authorOf(m);
          return (
            <div key={m.id}>
              {stamp ? <p className={s.stamp}>{m.day} · {m.time}</p> : null}
              {first && showNames && !m.mine ? <p className={s.name}>{m.senderName}{m.fromCoach ? ' · coach' : ''}</p> : null}
              {m.replyTo ? (
                <div className={cx(s.quoteWrap, m.mine && s.quoteMine)}>
                  <p className={s.quoteCaption}><Icon name="reply" size={12} /> {replyCaption(m, author)}</p>
                  <button type="button" className={s.quote} onClick={() => jump(m.replyTo!.anchor)} disabled={!m.replyTo.anchor}
                    aria-label={m.replyTo.anchor ? `Voir le message cité : ${m.replyTo.label ?? ''} ${m.replyTo.excerpt}` : undefined}>
                    {m.replyTo.label ? <span className={s.quoteLabel}><Icon name="flag" size={12} /> {m.replyTo.label}</span> : null}
                    <span className={s.quoteText}>{m.replyTo.excerpt}</span>
                  </button>
                </div>
              ) : m.workout ? (
                <div className={cx(s.quoteWrap, m.mine && s.quoteMine)}>
                  <p className={s.quoteCaption}><Icon name="flag" size={12} /> À propos de la séance</p>
                  {m.workout.href ? <a className={s.quote} href={m.workout.href}><span className={s.quoteLabel}>{m.workout.label}</span></a>
                    : <span className={s.quote}><span className={s.quoteLabel}>{m.workout.label}</span></span>}
                </div>
              ) : null}
              <MessageRow m={m} first={first || Boolean(m.replyTo || m.workout)} lastOfGroup={lastOfGroup} flash={flash === m.id} pressed={sheet === m.id} wide={Boolean(m.event && answering === m.event.feedbackId)}
                avatar={!m.mine ? (lastOfGroup ? <Avatar name={author} coach={m.fromCoach} size={28} /> : null) : undefined}
                onReply={() => startReply(m)} onMenu={() => { setPicker(null); setSheet(m.id); }}
                toolbar={(
                  <div className={s.tools} role="group" aria-label="Actions sur le message">
                    {!m.event ? (
                      <span className={s.pickWrap}>
                        <button type="button" className={s.tool} aria-label="Réagir" aria-expanded={picker === m.id} title="Réagir" onClick={() => setPicker(picker === m.id ? null : m.id)}><Icon name="smile" size={16} /></button>
                        {picker === m.id ? <EmojiRow current={reactions.find((r) => r.mine)?.emoji ?? null} onPick={(e) => void react(m, e)} className={cx(s.picker, m.mine && s.pickerMine)} /> : null}
                      </span>
                    ) : null}
                    <button type="button" className={s.tool} aria-label="Répondre" title="Répondre" onClick={() => startReply(m)}><Icon name="reply" size={16} /></button>
                    {!m.voiceId && !m.appointment ? <button type="button" className={s.tool} aria-label="Copier le texte" title={copied === m.id ? 'Copié' : 'Copier'} onClick={() => void copy(m)}><Icon name={copied === m.id ? 'check' : 'copy'} size={16} /></button> : null}
                    {canEdit(m) ? <button type="button" className={s.tool} aria-label="Modifier" title="Modifier" onClick={() => startEdit(m)}><Icon name="edit" size={16} /></button> : null}
                  </div>
                )}>
                {m.event ? <div className={cx(s.fbWrap, answering === m.event.feedbackId && s.fbWrapOpen)}><FeedbackBubble m={m} />{review ? <FeedbackActions wid={wid} review={review} e={m.event} open={answering === m.event.feedbackId} onToggle={() => setAnswering((x) => (x === m.event!.feedbackId ? null : m.event!.feedbackId))} /> : null}</div> : (
                  <div className={cx(s.bubble, m.voiceId && s.bubbleVoice, m.appointment && s.bubbleCard)} title={`${m.day} · ${m.time}`}>
                    {m.appointment ? <AppointmentCard a={m.appointment} /> : m.voiceId ? (
                      <VoicePlayer src={`/media/workspaces/${wid}/voice/${m.voiceId}`} seconds={m.voiceDurationS ?? 0}
                        label={`message vocal de ${m.mine ? 'toi' : m.senderName}, ${formatVoiceDuration(m.voiceDurationS ?? 0)}`} />
                    ) : <Linkified text={fixed[m.id] ?? m.body} />}
                    {m.edited || fixed[m.id] ? <span className={s.edited}>Modifié</span> : null}
                    <span className="ds-visually-hidden"> · {m.mine ? 'envoyé' : `de ${m.senderName}`} à {m.time}</span>
                  </div>
                )}
              </MessageRow>
              {reactions.length ? (
                <div className={cx(s.reactions, m.mine && s.reactionsMine)}>
                  {reactions.map((r) => (
                    <button key={r.emoji} type="button" className={cx(s.reaction, r.mine && s.reactionOn)} onClick={() => void react(m, r.emoji)}
                      aria-label={`${r.emoji} ${r.count} ${r.mine ? '(dont toi, touche pour retirer)' : '(touche pour réagir pareil)'}`} aria-pressed={r.mine}>
                      <span aria-hidden="true">{r.emoji}</span>{r.count > 1 ? <span className={s.reactionCount}>{r.count}</span> : null}
                    </button>
                  ))}
                </div>
              ) : null}
              {m.seen !== undefined && m.seen !== null ? <p className={s.seen}>{m.seen ? <><Icon name="check" size={12} /> Vu</> : 'Envoyé'}</p> : null}
            </div>
          );
        }) : pendingOut.length ? null : <p className={s.empty}>{emptyText}</p>}
        {pendingOut.map((o) => (
          <div key={o.key} data-sending="">
            <div className={cx(s.row, s.mine, s.first, s.last, s.sending)}>
              <div className={s.slide}><div className={s.bubble}><Linkified text={o.body} /></div></div>
            </div>
            <p className={s.seen}>Envoi…</p>
          </div>
        ))}
        <div ref={end} className={s.end} />
      </div>
      {reactError ? <Text size="sm" tone="danger" role="alert">{reactError}</Text> : null}
      {sheetMsg ? (
        <div className={s.sheetBack} onClick={() => setSheet(null)}>
          <div className={s.sheet} role="dialog" aria-modal="true" aria-label="Actions sur le message" onClick={(e) => e.stopPropagation()}>
            {!sheetMsg.event ? <EmojiRow current={withMine(sheetMsg.reactions, mine[sheetMsg.id]).find((r) => r.mine)?.emoji ?? null} onPick={(e) => void react(sheetMsg, e)} className={s.sheetEmojis} autoFocus /> : null}
            <button type="button" className={s.sheetItem} onClick={() => startReply(sheetMsg)} autoFocus={Boolean(sheetMsg.event)}><Icon name="reply" size={20} /> Répondre</button>
            {!sheetMsg.voiceId && !sheetMsg.appointment ? <button type="button" className={s.sheetItem} onClick={() => void copy(sheetMsg)}><Icon name="copy" size={20} /> Copier le texte</button> : null}
            {canEdit(sheetMsg) ? <button type="button" className={s.sheetItem} onClick={() => startEdit(sheetMsg)}><Icon name="edit" size={20} /> Modifier</button> : null}
            <button type="button" className={cx(s.sheetItem, s.sheetCancel)} onClick={() => setSheet(null)}>Annuler</button>
          </div>
        </div>
      ) : null}
      {editing ? <EditComposer key={editing.id} m={editing} url={target.kind === 'team' ? `${base(wid)}/teams/${target.teamId}/messages/${editing.id}` : `${base(wid)}/conversations/${target.conversationId}/messages/${editing.id}`}
        onClose={() => setEditing(null)} onSaved={(body) => { setFixed((x) => ({ ...x, [editing.id]: body })); setEditing(null); router.refresh(); }} /> : null}
      <Composer wid={wid} target={target} away={Boolean(editing)} about={about ?? null} reply={reply} onCancelReply={() => setReply(null)} onSent={() => setReply(null)} ai={answering ? null : aiReply} sending={sending} answering={Boolean(answering)} />
    </div>
  );
}

/** Rangée de six emojis (D-249) : celui déjà choisi est marqué ; le toucher à nouveau retire la réaction. */
function EmojiRow({ current, onPick, className, autoFocus }: { current: string | null; onPick: (e: string) => void; className?: string; autoFocus?: boolean }) {
  return (
    <div className={cx(s.emojis, className)} role="group" aria-label="Réagir avec un emoji">
      {MESSAGE_REACTIONS.map((e, i) => (
        <button key={e} type="button" className={cx(s.emoji, current === e && s.emojiOn)} onClick={() => onPick(e)} aria-pressed={current === e}
          aria-label={current === e ? `Retirer ${e}` : `Réagir ${e}`} autoFocus={autoFocus && i === 0}>{e}</button>
      ))}
    </div>
  );
}

/**
 * Une bulle et ses gestes (D-249) : survol ou focus → barre d’actions ; appui long ou clic droit → menu ;
 * balayer vers le centre (téléphone) → répondre, comme dans les messageries instantanées.
 */
function MessageRow({ m, first, lastOfGroup, flash, pressed, avatar, toolbar, onReply, onMenu, children, wide = false }: {
  /** Réponse ouverte sous ce retour : la ligne prend toute la largeur du fil. */
  wide?: boolean;
  m: UiMessage; first: boolean; lastOfGroup: boolean; flash: boolean; pressed: boolean; avatar: ReactNode | undefined; toolbar: ReactNode;
  onReply: () => void; onMenu: () => void; children: ReactNode;
}) {
  const [dx, setDx] = useState(0);
  const g = useRef<{ x: number; y: number; id: number; timer: ReturnType<typeof setTimeout> | null; mode: 'idle' | 'swipe' | 'scroll'; fired: boolean } | null>(null);
  const dir = m.mine ? -1 : 1;

  function cancelTimer() { if (g.current?.timer) { clearTimeout(g.current.timer); g.current.timer = null; } }

  function down(e: React.PointerEvent) {
    if (e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('a, button, audio, input')) return;
    const timer = setTimeout(() => { if (g.current && g.current.mode === 'idle') { g.current.fired = true; navigator.vibrate?.(8); onMenu(); } }, LONG_PRESS_MS);
    g.current = { x: e.clientX, y: e.clientY, id: e.pointerId, timer, mode: 'idle', fired: false };
  }
  function move(e: React.PointerEvent) {
    const c = g.current;
    if (!c || c.id !== e.pointerId || c.fired) return;
    const mx = (e.clientX - c.x) * dir;
    const my = e.clientY - c.y;
    if (c.mode === 'idle') {
      if (Math.abs(my) > 10) { c.mode = 'scroll'; cancelTimer(); return; }
      if (mx > 10 && Math.abs(my) < 10) { c.mode = 'swipe'; cancelTimer(); }
      else if (Math.abs(mx) > 10) { c.mode = 'scroll'; cancelTimer(); return; }
    }
    if (c.mode === 'swipe') {
      const v = Math.max(0, Math.min(mx, SWIPE_REPLY_PX + 24));
      if (v >= SWIPE_REPLY_PX && dx < SWIPE_REPLY_PX) navigator.vibrate?.(8);
      setDx(v);
    }
  }
  function up() {
    const c = g.current;
    cancelTimer();
    if (c?.mode === 'swipe' && dx >= SWIPE_REPLY_PX) onReply();
    g.current = null;
    setDx(0);
  }

  return (
    <div id={`msg-${m.id}`} className={cx(s.row, m.mine && s.mine, first && s.first, lastOfGroup && s.last, flash && s.flash, pressed && s.pressed)}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onContextMenu={(e) => { if ((e.target as HTMLElement).closest('a')) return; e.preventDefault(); onMenu(); }}>
      {avatar !== undefined ? <span className={s.avatarSlot} aria-hidden="true">{avatar}</span> : null}
      <span className={s.swipeHint} style={{ opacity: Math.min(1, dx / SWIPE_REPLY_PX) }} aria-hidden="true"><Icon name="reply" size={16} /></span>
      <div className={cx(s.slide, wide && s.slideWide)} style={dx ? { transform: `translateX(${dx * dir}px)` } : undefined}>{children}</div>
      {wide ? null : toolbar}
    </div>
  );
}

/** Retour de séance dans le fil (D-249) : une bulle de l’élève, avec la séance en tête et son commentaire comme message. */
function FeedbackBubble({ m }: { m: UiMessage }) {
  const e = m.event!;
  return (
    <div className={cx(s.bubble, s.feedback)} title={`${m.day} · ${m.time}`}>
      <span className={s.fbCard}>
        <span className={s.fbHead}><Icon name="flag" size={12} /> {e.unplanned ? 'Séance hors programme, ajoutée par l’élève' : 'Retour de séance'}</span>
        <span className={s.fbTitle}>{e.href ? <a href={e.href}>{e.title}</a> : e.title}</span>
        <span className={s.fbMeta}>
          <span>{e.state}{e.rpe !== null ? ` · effort ${e.rpe}/10` : ''}</span>
          {e.reviewed ? <span className={s.fbDone}><Icon name="check" size={12} /> {m.mine ? 'Vu par ton coach' : 'Traité'}</span> : null}
        </span>
      </span>
      {e.comment ? <span className={s.fbComment}><Linkified text={e.comment} /></span> : null}
      <span className="ds-visually-hidden"> · {m.mine ? 'ton retour' : `retour de ${m.senderName}`} à {m.time}</span>
    </div>
  );
}

/**
 * D-272, D-273 · Sous un retour non traité, côté coach : « Répondre » ouvre sur place les réponses toutes faites, la réponse
 * proposée par l’IA et le texte libre (envoyer marque le retour traité) ; « Traité » le range sans message ; « Détail » montre le prévu face au fait.
 */
function FeedbackActions({ wid, review, e, open, onToggle }: { wid: string; review: ThreadReview; e: NonNullable<UiMessage['event']>; open: boolean; onToggle: () => void }) {
  const router = useRouter();
  const { run, pending, error } = useIntent<{ reviewedAt: string }>();
  // Décision 2026-12-09-gestes-instantanes : le bouton reste en attente jusqu’à la page relue.
  const [refreshing, startRefresh] = useTransition();
  const panel = useRef<HTMLDivElement>(null);
  // Le panneau s’ouvre sous le retour : l’amener à l’écran, au-dessus de la barre d’écriture.
  useEffect(() => { if (open) panel.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [open]);
  if (e.reviewed || typeof e.revision !== 'number') return null;
  const revision = e.revision;
  return (
    <div className={s.fbBlock}>
      <div className={s.fbActions}>
        <Button size="sm" variant="primary" icon="reply" aria-expanded={open} onClick={onToggle}>Répondre</Button>
        <Button size="sm" icon="check" loading={pending || refreshing} aria-label="Marquer comme traité" title="Marquer comme traité, sans message"
          onClick={async () => { if (await run('POST', reviewUrl(wid, review.athleteId, e.workoutId), { expectedRevision: revision })) startRefresh(() => router.refresh()); }}>Traité</Button>
        {e.reviewId ? <LinkButton size="sm" variant="ghost" href={`${review.detailBase}/${e.reviewId}?from=messages`}>Détail</LinkButton> : null}
        {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? 'Ce retour a changé : recharge la page.' : 'Connexion perdue : réessaie.'}</Text> : null}
      </div>
      {open ? (
        <div className={s.fbReply} ref={panel}>
          <QuickReply wid={wid} athleteId={review.athleteId} first={review.first} workoutId={e.workoutId} ai={review.ai}
            resultState={(e.stateKey as ResultState | undefined) ?? null} reasonGiven={e.reasonGiven ?? false}
            review={{ sid: e.workoutId, expectedRevision: revision, after: review.after }} />
        </div>
      ) : null}
    </div>
  );
}

/** Barre d’écriture : réponse citée, micro, champ en pastille, envoi. Entrée envoie, Maj + Entrée passe à la ligne. */
type AiDraft = { id: string; text: string; adjustment: string; caution: string; source: string };

/** Corriger un message envoyé : son texte prend la place du champ d’écriture, qui garde ce qui y était commencé. */
function EditComposer({ m, url, onClose, onSaved }: { m: UiMessage; url: string; onClose: () => void; onSaved: (body: string) => void }) {
  const { run, pending, error } = useIntent<{ id: string; body: string }>();
  const [text, setText] = useState(m.body);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = area.current; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); }, []);
  useEffect(() => { const el = area.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight + el.offsetHeight - el.clientHeight, 120)}px`; } }, [text]);
  async function save() {
    const next = text.trim();
    if (!next || pending) return;
    if (next === m.body.trim()) { onClose(); return; }
    const r = await run('PATCH', url, { body: next });
    if (r) onSaved(r.body);
  }
  return (
    <div className={s.composer}>
      {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? error.fields[0]?.rule ?? error.message : 'Connexion perdue. Ta correction est conservée : réessaie.'}</Text> : null}
      <div className={s.replyBar}>
        <span className={s.replyBody}>
          <span className={s.replyTo}><Icon name="edit" size={14} /> Modifier ton message</span>
          <span className={s.replyExcerpt}>{m.body}</span>
        </span>
        <IconButton icon="close" size="sm" label="Annuler la modification" onClick={onClose} />
      </div>
      <div className={s.bar}>
        <label className="ds-visually-hidden" htmlFor="msg-edit">Texte corrigé</label>
        <textarea id="msg-edit" ref={area} className={s.input} rows={1} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void save(); }
          }} />
        <button type="button" className={cx(s.round, s.send)} disabled={pending || !text.trim()} onClick={() => void save()} aria-label="Enregistrer la modification"><Icon name="check" size={20} /></button>
      </div>
    </div>
  );
}

function Composer({ wid, target, about, reply, onCancelReply, onSent, ai, sending, answering = false, away = false }: {
  /** Un message est en cours de correction : le champ d’écriture s’efface, son texte commencé reste. */
  away?: boolean;
  /** Un panneau de réponse est ouvert sous un retour : au téléphone, un seul champ à l’écran (13 déc. 2026). */
  answering?: boolean;
  wid: string; target: Target; about: { workoutId: string; label: string } | null;
  reply: ReplyDraft | null; onCancelReply: () => void; onSent: () => void;
  /** Décision 2026-12-09-gestes-instantanes : bulle « Envoi… » affichée par le fil dès le toucher. */
  sending?: { start: (body: string) => string; fail: (key: string) => void };
  /** Coach, IA allumée, dernier message écrit par l’élève : « Proposer une réponse (IA) ». Le brouillon arrive dans le champ, rien ne part seul. */
  ai?: { athleteId: string; first: string } | null;
}) {
  const router = useRouter();
  const { run, pending, error, setError } = useIntent<{ item: { id: string } }>();
  // Un message commencé attend au retour dans la conversation. L’adresse distingue l’espace, l’élève et le rôle.
  const path = usePathname();
  const [text, setText, forgetText] = useKeptText(`message:${path}`);
  const [context, setContext] = useState(about);
  const [opening, setOpening] = useState(false);
  const [recording, setRecording] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState<AiDraft | null>(null);
  const [aiState, setAiState] = useState<{ busy: boolean; note: string | null }>({ busy: false, note: null });
  // L’issue du brouillon (envoyé tel quel, corrigé, écarté) est notée, comme pour la réponse à un retour (D-206).
  const settle = (d: AiDraft, outcome: 'sent' | 'edited' | 'dismissed') => { void mutate('PUT', `${base(wid)}/ai-reply/${d.id}`, { outcome }, newKey()); };
  const dismiss = () => { if (draft) { settle(draft, 'dismissed'); setDraft(null); } };
  async function propose() {
    if (!ai || aiState.busy) return;
    setAiState({ busy: true, note: null });
    const r = await mutate<{ suggestionId: string; source: string; status: 'ready' | 'abstain'; reply: string; adjustment: string; caution: string; note: string }>(
      'POST', `${base(wid)}/athletes/${ai.athleteId}/conversations/ai-reply`, {}, newKey());
    if (!r.ok) { setAiState({ busy: false, note: r.kind === 'error' ? r.message : 'Connexion perdue. Réessaie, ou réponds à la main.' }); return; }
    if (r.data.status !== 'ready') { setAiState({ busy: false, note: r.data.note || 'Rien à proposer pour ce message.' }); return; }
    dismiss();
    setDraft({ id: r.data.suggestionId, text: r.data.reply, adjustment: r.data.adjustment, caution: r.data.caution, source: r.data.source });
    setText(r.data.reply, false);
    setAiState({ busy: false, note: null });
    area.current?.focus();
  }

  // Répondre amène le curseur dans le champ, comme dans une messagerie instantanée.
  useEffect(() => { if (reply) area.current?.focus(); }, [reply]);

  // Brouillon préparé ailleurs (ex. faisabilité de l’objectif, D-057) : repris une fois, jamais envoyé seul.
  useEffect(() => {
    if (target.kind !== 'direct') return;
    try {
      const key = `coachos:draft:${target.athleteId}`;
      const d = sessionStorage.getItem(key);
      if (d) { setText(d); sessionStorage.removeItem(key); area.current?.focus(); }
    } catch { /* stockage indisponible : rien à reprendre */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Le champ grandit avec le texte (5 lignes au plus).
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    // scrollHeight ne compte pas les bordures : sans elles, une barre de défilement apparaît dès la première ligne.
    el.style.height = `${Math.min(el.scrollHeight + el.offsetHeight - el.clientHeight, 120)}px`;
  }, [text]);

  async function send() {
    if (!text.trim() || pending || opening) return;
    // Décision 2026-12-09-gestes-instantanes : la bulle part tout de suite et le champ se vide ; en cas d’échec, le texte revient.
    const body = text;
    const outKey = sending?.start(body.trim()) ?? null;
    if (outKey) setText('', false);
    const failed = () => { if (outKey) { sending?.fail(outKey); if (!area.current?.value) setText(body); } };
    setOpening(true);
    const cid = await ensureConversation(wid, target);
    setOpening(false);
    if (target.kind === 'direct' && !cid) { failed(); setError({ ok: false, kind: 'network' }); return; }
    const ok = await run('POST', sendUrl(wid, target, cid, 'messages'), {
      body,
      workoutId: target.kind === 'direct' ? reply?.workoutId ?? context?.workoutId ?? null : null,
      replyToId: reply && !reply.feedback ? reply.id : null,
      replyToFeedbackId: reply?.feedback ? reply.id : null,
    });
    if (ok) {
      // D-272 : répondre à un retour non traité le marque traité, comme sur la page du retour.
      if (reply?.treat && target.kind === 'direct') await mutate('POST', reviewUrl(wid, target.athleteId, reply.treat.workoutId), { expectedRevision: reply.treat.revision }, newKey());
      if (draft) {
        settle(draft, body.trim() === draft.text.trim() ? 'sent' : 'edited');
        noteGestureMethod('ai'); // D-264 : réponse écrite avec l’IA (« Mon temps »)
        setDraft(null);
      }
      if (outKey) { if (!area.current?.value) forgetText(); } else setText('');
      setContext(null); onSent(); router.refresh(); area.current?.focus();
    } else failed();
  }

  return (
    <div className={cx(s.composer, answering && s.composerAside, away && s.composerAway)} data-tour="message-composer">
      {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? error.fields[0]?.rule ?? error.message : 'Connexion perdue. Ton message est conservé : réessaie.'}</Text> : null}
      {reply ? (
        <div className={s.replyBar}>
          <span className={s.replyBody}>
            <span className={s.replyTo}><Icon name="reply" size={14} /> {reply.feedback ? (reply.mine ? 'Réponse à ton retour' : `Réponse au retour de ${firstName(reply.name)}`) : reply.mine ? 'Réponse à toi-même' : `Réponse à ${firstName(reply.name)}`}</span>
            <span className={s.replyExcerpt}>{reply.label ? `${reply.label} · ` : ''}{reply.excerpt}</span>
            {reply.treat ? <span className={s.replyExcerpt}>Ta réponse marquera ce retour comme traité.</span> : null}
          </span>
          <IconButton icon="close" size="sm" label="Annuler la réponse" onClick={onCancelReply} />
        </div>
      ) : context ? (
        <p className={s.context}><Icon name="flag" size={14} /> <span>À propos de : <strong>{context.label}</strong></span>
          <IconButton icon="close" size="sm" label="Ne plus citer cette séance" onClick={() => setContext(null)} /></p>
      ) : null}
      {draft ? (
        <div className={s.aiDraft}>
          <p className={s.aiHead}>
            <Badge tone="coach">À relire</Badge>
            {draft.source === 'simulation' ? <Badge>IA simulée</Badge> : null}
            <span>Brouillon de l’IA : corrige-le, rien ne part sans toi.</span>
            <IconButton icon="close" size="sm" label="Écarter le brouillon" onClick={() => { dismiss(); setText(''); area.current?.focus(); }} />
          </p>
          {draft.caution ? <Text size="sm" tone="danger" role="note"><strong>À vérifier :</strong> {draft.caution}</Text> : null}
          {draft.adjustment ? <Text size="sm" muted><strong>Piste pour toi :</strong> {draft.adjustment} (jamais envoyée)</Text> : null}
        </div>
      ) : ai && !recording && !text.trim() ? (
        <div className={s.aiAsk}>
          <Button size="sm" icon="bolt" loading={aiState.busy} onClick={() => void propose()}>Proposer une réponse (IA)</Button>
          {aiState.note ? <Text as="span" size="sm" muted role="status">{aiState.note}</Text> : null}
        </div>
      ) : null}
      <div className={s.bar}>
        <VoiceRecorder wid={wid} target={target} onActive={setRecording} reply={reply} onSent={onSent} />
        {!recording ? (
          <>
            <label className="ds-visually-hidden" htmlFor="msg-text">Ton message</label>
            <textarea id="msg-text" ref={area} className={s.input} rows={1} maxLength={2000} placeholder={reply ? 'Ta réponse' : 'Écris ton message'} value={text} onChange={(e) => { setText(e.target.value); if (draft && !e.target.value.trim()) dismiss(); }}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && reply) { e.preventDefault(); onCancelReply(); return; }
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); }
              }} />
            <button type="button" className={cx(s.round, s.send)} disabled={pending || opening || !text.trim()} onClick={() => void send()} aria-label={reply ? 'Envoyer la réponse' : 'Envoyer le message'}>
              <Icon name="send" size={20} />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** Enregistreur : micro → barre d’enregistrement → réécoute → envoyer ou jeter. Arrêt automatique à 3 minutes. */
function VoiceRecorder({ wid, target, onActive, reply, onSent }: { wid: string; target: Target; onActive: (on: boolean) => void; reply: ReplyDraft | null; onSent: () => void }) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'recording' | 'ready' | 'sending'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<{ blob: Blob; url: string; s: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const started = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => { onActive(state !== 'idle'); }, [state, onActive]);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); rec.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  async function start() {
    setError(null);
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) { setError('Ton navigateur ne permet pas d’enregistrer un vocal.'); return; }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch {
      setError('Micro refusé. Autorise le micro pour ce site dans ton navigateur, puis réessaie.');
      return;
    }
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
    const chunks: BlobPart[] = [];
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const sec = Math.max(1, Math.min(VOICE_MAX_SECONDS, Math.round((Date.now() - started.current) / 1000)));
      const blob = new Blob(chunks, { type: r.mimeType || 'audio/webm' });
      setClip({ blob, url: URL.createObjectURL(blob), s: sec });
      setState('ready');
    };
    rec.current = r;
    started.current = Date.now();
    setSeconds(0);
    r.start();
    setState('recording');
    timer.current = setInterval(() => {
      const sec = Math.round((Date.now() - started.current) / 1000);
      setSeconds(sec);
      if (sec >= VOICE_MAX_SECONDS) stop();
    }, 250);
  }

  function stop() {
    if (timer.current) { clearInterval(timer.current); timer.current = null; }
    if (rec.current?.state === 'recording') rec.current.stop();
  }

  function discard() {
    if (state === 'recording') { if (rec.current) rec.current.onstop = () => rec.current?.stream.getTracks().forEach((t) => t.stop()); stop(); }
    if (clip) URL.revokeObjectURL(clip.url);
    setClip(null);
    setState('idle');
  }

  async function send() {
    if (!clip) return;
    setState('sending');
    setError(null);
    const cid = await ensureConversation(wid, target);
    if (target.kind === 'direct' && !cid) { setError('Connexion perdue. Réessaie.'); setState('ready'); return; }
    try {
      const q = new URLSearchParams({ seconds: String(clip.s) });
      if (reply) q.set(reply.feedback && target.kind === 'direct' ? 'replyToFeedbackId' : 'replyToId', reply.id);
      const res = await fetch(`${sendUrl(wid, target, cid, 'voice')}?${q}`, {
        method: 'POST', body: clip.blob, credentials: 'same-origin', headers: { 'content-type': clip.blob.type.split(';')[0] || 'application/octet-stream' },
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => null)) as { error?: { message?: string; fields?: { rule: string }[] } } | null;
        setError(p?.error?.fields?.[0]?.rule ?? p?.error?.message ?? 'Envoi impossible. Réessaie.');
        setState('ready');
        return;
      }
    } catch {
      setError('Connexion perdue. Ton vocal est conservé : réessaie.');
      setState('ready');
      return;
    }
    if (clip) URL.revokeObjectURL(clip.url);
    setClip(null);
    setState('idle');
    onSent();
    router.refresh();
  }

  if (state === 'idle') {
    return (
      <>
        <button type="button" className={s.round} onClick={() => void start()} aria-label="Enregistrer un message vocal" title="Message vocal"><Icon name="mic" size={20} /></button>
        {error ? <Text size="sm" tone="danger" role="alert" className={s.recError}>{error}</Text> : null}
      </>
    );
  }
  return (
    <div className={s.rec}>
      <button type="button" className={s.round} onClick={discard} aria-label="Jeter le vocal" disabled={state === 'sending'}><Icon name="trash" size={20} /></button>
      {state === 'recording' ? (
        <div className={s.recPill}>
          <span className={s.recDot} aria-hidden="true" />
          <span role="status" className={s.recTime}>{formatVoiceDuration(seconds)} / 3:00</span>
          <button type="button" className={s.recStop} onClick={stop} aria-label="Arrêter l’enregistrement"><span aria-hidden="true" /></button>
        </div>
      ) : clip ? (
        <div className={s.recPill}><VoicePlayer src={clip.url} seconds={clip.s} label="ton vocal" /></div>
      ) : null}
      <button type="button" className={cx(s.round, s.send)} onClick={() => void send()} disabled={state !== 'ready'} aria-label="Envoyer le vocal"><Icon name="send" size={20} /></button>
      {error ? <Text size="sm" tone="danger" role="alert" className={s.recError}>{error}</Text> : null}
    </div>
  );
}
