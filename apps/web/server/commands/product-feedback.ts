import { z } from 'zod';
import { parseWith } from '@coachos/domain';
import { commandAs, type Tx } from '../db/client';
import { invalid, notVisible } from '../errors';
import { sendEmail } from '../email/send';
import { founderEmails } from '../founder';
import { overLimit, rateLimited } from '../rate-limit';
import { idempotent, type StoredResponse } from './idempotency';

/**
 * D-211 · « Une idée, un souci ? » : un coach ou un élève écrit à l’équipe CoachOS depuis l’application. Le message
 * garde la page d’où il part, l’espace, le rôle et le type d’appareil. Le rôle est vérifié dans l’espace, jamais cru
 * sur parole. Le fondateur lit la liste (page réservée) et reçoit un e-mail quand l’envoi d’e-mails est en place.
 * Ni le coach ni les élèves ne lisent les messages des autres.
 */

export type FeedbackKind = 'idea' | 'problem';
export type FeedbackStatus = 'new' | 'read' | 'done';
export type Device = 'phone' | 'tablet' | 'desktop';

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string; origin: string }

const parse = <T>(schema: Parameters<typeof parseWith>[0], body: unknown): T => {
  const p = parseWith(schema, body);
  if (!p.ok) throw invalid(p.fields);
  return p.value as T;
};

const sendSchema = z.object({
  space: z.enum(['coach', 'athlete']),
  kind: z.enum(['idea', 'problem']),
  message: z.string().trim().min(3, 'Écris au moins quelques mots').max(2000, '2 000 caractères au plus'),
  page: z.string().max(2000).optional(),
}).strict();

/** Le chemin seul (« /coach/…/planning ») : ni paramètres, ni fragment, ni autre site. */
export function cleanPage(page: string | undefined): string {
  const raw = (page ?? '').trim();
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/';
  const path = raw.split(/[?#]/)[0]!.replace(/[^\w\-./~%@:]/g, '');
  return (path || '/').slice(0, 300);
}

/** Téléphone, tablette ou ordinateur, d’après l’en-tête du navigateur (rien de plus n’est gardé). */
export function deviceOf(userAgent: string | null): Device | null {
  if (!userAgent) return null;
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(userAgent)) return 'tablet';
  if (/Mobi|iPhone|Android/i.test(userAgent)) return 'phone';
  return 'desktop';
}

async function roleIn(tx: Tx, wid: string, space: 'coach' | 'athlete'): Promise<boolean> {
  const r = await tx.query<{ ok: boolean }>(
    space === 'coach'
      ? 'select private.current_coach($1) as ok'
      : `select exists (select 1 from public.athletes where workspace_id = $1 and user_id = auth.uid()) as ok`,
    [wid],
  );
  return Boolean(r.rows[0]?.ok);
}

const KIND_LABEL: Record<FeedbackKind, string> = { idea: 'Idée', problem: 'Souci' };
const ROLE_LABEL = { coach: 'coach', athlete: 'élève' } as const;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** sendProductFeedback · CA : un message à l’équipe CoachOS, avec la page d’où il part. */
export async function sendProductFeedback(meta: Meta & { device: Device | null }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ space: 'coach' | 'athlete'; kind: FeedbackKind; message: string; page?: string }>(sendSchema, body);
  const wid = meta.workspaceId;
  const page = cleanPage(v.page);
  // Dix messages par heure et par compte ; compté avant la transaction (le compteur a sa propre connexion).
  const wait = await overLimit('idea.user', meta.actorId);
  if (wait) throw rateLimited(wait);
  const sent: { mail?: FounderMail } = {};
  const res = await commandAs(meta.actorId, async (tx) => {
    if (!(await roleIn(tx, wid, v.space))) throw notVisible();
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'product_feedback.send', key: meta.idempotencyKey, body: { ...v, page } }, async () => {
      const r = await tx.query<{ id: string; workspace: string; author: string }>(
        `insert into public.product_feedback (user_id, workspace_id, role, kind, message, page, device)
         values (auth.uid(), $1, $2, $3, $4, $5, $6)
         returning id, (select name from public.workspaces where id = $1) as workspace, (select display_name from public.users where id = auth.uid()) as author`,
        [wid, v.space, v.kind, v.message, page, meta.device],
      );
      const row = r.rows[0]!;
      sent.mail = { kind: v.kind, role: v.space, message: v.message, page, workspace: row.workspace, author: row.author };
      return { status: 201, body: { id: row.id, status: 'new' } };
    });
  });
  // Après l’enregistrement, sans retarder la réponse ni la faire échouer : un e-mail au fondateur, s’il est désigné.
  // Une réponse rejouée (double clic) ne renvoie pas d’e-mail.
  if (sent.mail) void notifyFounder(sent.mail, meta.origin).catch(() => undefined);
  return res;
}

interface FounderMail { kind: FeedbackKind; role: 'coach' | 'athlete'; message: string; page: string; workspace: string; author: string }

async function notifyFounder(m: FounderMail, origin: string) {
  const to = founderEmails();
  if (!to.length) return;
  const head = `${KIND_LABEL[m.kind]} de ${m.author} (${ROLE_LABEL[m.role]}, ${m.workspace})`;
  const link = `${origin}/fondateur`;
  const text = `${head}\n\n${m.message}\n\nPage : ${m.page}\n\nTous les messages : ${link}`;
  const html = `<p><strong>${esc(head)}</strong></p><p style="white-space:pre-wrap">${esc(m.message)}</p><p>Page : ${esc(m.page)}</p><p><a href="${esc(link)}">Tous les messages</a></p>`;
  for (const address of to) await sendEmail({ to: address, subject: `CoachOS · ${head}`, text, html });
}

// ---------- Lecture et suivi par le fondateur ----------

export interface FounderFeedback {
  id: string; kind: FeedbackKind; status: FeedbackStatus; role: 'coach' | 'athlete'; message: string; page: string; device: Device | null;
  createdAt: string; workspace: string; author: string;
}

/** Les messages reçus, du plus récent au plus ancien (200 au plus). Réservé au fondateur : la page vérifie avant d’appeler. */
export async function founderInbox(actorId: string, filter: 'new' | 'all' = 'new'): Promise<{ items: FounderFeedback[]; unread: number }> {
  return commandAs(actorId, async (tx) => {
    const r = await tx.query<{ id: string; kind: FeedbackKind; status: FeedbackStatus; role: 'coach' | 'athlete'; message: string; page: string; device: Device | null; created_at: string | Date; workspace: string; author: string }>(
      `select f.id, f.kind, f.status, f.role, f.message, f.page, f.device, f.created_at, w.name as workspace, u.display_name as author
       from public.product_feedback f join public.workspaces w on w.id = f.workspace_id join public.users u on u.id = f.user_id
       where ($1 = 'all' or f.status = 'new') order by f.created_at desc limit 200`,
      [filter],
    );
    const n = await tx.query<{ n: number }>(`select count(*)::int as n from public.product_feedback where status = 'new'`);
    return {
      items: r.rows.map((x) => ({ id: x.id, kind: x.kind, status: x.status, role: x.role, message: x.message, page: x.page, device: x.device, createdAt: new Date(x.created_at).toISOString(), workspace: x.workspace, author: x.author })),
      unread: n.rows[0]?.n ?? 0,
    };
  });
}

/** Nombre de messages à lire, pour le menu du fondateur. */
export async function founderUnread(actorId: string): Promise<number> {
  return commandAs(actorId, async (tx) => (await tx.query<{ n: number }>(`select count(*)::int as n from public.product_feedback where status = 'new'`)).rows[0]?.n ?? 0);
}

const statusSchema = z.object({ status: z.enum(['new', 'read', 'done']) }).strict();

/** setProductFeedbackStatus · U (fondateur) : lu, traité, ou à relire. Les autres comptes ne voient pas le message. */
export async function setProductFeedbackStatus(meta: { actorId: string; feedbackId: string; founder: boolean }, body: unknown): Promise<StoredResponse> {
  const v = parse<{ status: FeedbackStatus }>(statusSchema, body);
  if (!meta.founder) throw notVisible();
  return commandAs(meta.actorId, async (tx) => {
    const r = await tx.query<{ id: string; status: FeedbackStatus }>('update public.product_feedback set status = $2 where id = $1 returning id, status', [meta.feedbackId, v.status]);
    if (!r.rows[0]) throw notVisible();
    return { status: 200, body: r.rows[0] };
  });
}
