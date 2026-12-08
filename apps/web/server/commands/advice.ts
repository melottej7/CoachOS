import { createHash } from 'node:crypto';
import type Anthropic from '@anthropic-ai/sdk';
import {
  ADVICE_CATALOG, AI_ADVICE_JSON_SCHEMA, AI_ADVICE_PROMPT_VERSION, AI_ADVICE_SYSTEM_PROMPT, AI_IMPORT_MAX_BYTES, AI_IMPORT_MAX_PARTS, AI_IMPORT_MAX_TEXT,
  adviceExtractSchema, adviceInputSchema, advicePublishSchema, parseWith, simulateAdviceExtract, sniffImportType,
  type AdviceCard, type AdviceExtract, type AdviceInput, type AdviceTheme,
} from '@coachos/domain';
import { AI_COULD_NOT, askStructured, evidenceHash, recordSuggestion } from '../ai/call';
import { commandAs, readAs, type Tx } from '../db/client';
import { invalid, notVisible } from '../errors';
import { audit, idempotent, type StoredResponse } from './idempotency';
import { requireAssigned, requireCoach } from './portfolio';

/**
 * Onglet « Conseils » (décision 2026-12-08-conseils) : fiches du coach, publiées à tous ses élèves, à un groupe ou à un
 * élève. Écrites par le coach auteur seulement ; lues par lui et par les élèves visés une fois publiées (droits en base).
 * Un PDF peut devenir des fiches proposées par l’IA : rien n’est enregistré avant que le coach les garde, et elles
 * restent en brouillon jusqu’à « Publier ». Le fichier n’est jamais conservé ; le journal garde son empreinte.
 */

interface Meta { actorId: string; idempotencyKey: string; requestId: string; workspaceId: string }

type Row = {
  id: string; theme: AdviceTheme; title: string; body: string; audience: AdviceCard['audience']; team_id: string | null; athlete_id: string | null;
  catalog_key: string | null; source: AdviceCard['source']; published_at: Date | string | null; updated_at: Date | string;
};
const COLS = 'id, theme, title, body, audience, team_id, athlete_id, catalog_key, source, published_at, updated_at';
const iso = (d: Date | string) => new Date(d).toISOString();
const toCard = (r: Row): AdviceCard => ({
  id: r.id, theme: r.theme, title: r.title, body: r.body, audience: r.audience, teamId: r.team_id, athleteId: r.athlete_id,
  catalogKey: r.catalog_key, source: r.source, publishedAt: r.published_at ? iso(r.published_at) : null, updatedAt: iso(r.updated_at),
});

function parse(body: unknown): AdviceInput {
  const p = parseWith(adviceInputSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as AdviceInput;
  if (v.catalogKey && !ADVICE_CATALOG.some((c) => c.key === v.catalogKey)) throw invalid([{ path: 'catalogKey', rule: 'Fiche CoachOS inconnue' }]);
  return { ...v, teamId: v.audience === 'team' ? v.teamId : null, athleteId: v.audience === 'athlete' ? v.athleteId : null };
}

/** Le destinataire appartient à l’espace : groupe actif, ou élève suivi par ce coach. */
async function checkAudience(tx: Tx, wid: string, v: AdviceInput) {
  if (v.audience === 'team') {
    const t = await tx.query('select 1 from public.teams where workspace_id = $1 and id = $2 and archived_at is null', [wid, v.teamId]);
    if (!t.rows.length) throw invalid([{ path: 'teamId', rule: 'Groupe introuvable' }]);
  }
  if (v.audience === 'athlete') await requireAssigned(tx, wid, v.athleteId!);
}

async function mine(tx: Tx, wid: string, id: string): Promise<Row> {
  const r = await tx.query<Row>(`select ${COLS} from public.advice_cards where workspace_id = $1 and id = $2 and coach_id = auth.uid()`, [wid, id]);
  if (!r.rows[0]) throw notVisible();
  return r.rows[0];
}

/** createAdvice · C : une fiche en brouillon (écrite, copiée d’une fiche CoachOS ou gardée d’un PDF). */
export async function createAdvice(meta: Meta, body: unknown): Promise<StoredResponse> {
  const v = parse(body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    await checkAudience(tx, wid, v);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'advice.create', key: meta.idempotencyKey, body: v }, async () => {
      const r = await tx.query<Row>(
        `insert into public.advice_cards (workspace_id, coach_id, theme, title, body, audience, team_id, athlete_id, catalog_key, source)
         values ($1, auth.uid(), $2, $3, $4, $5, $6, $7, $8, $9) returning ${COLS}`,
        [wid, v.theme, v.title, v.body, v.audience, v.teamId, v.athleteId, v.catalogKey, v.catalogKey ? 'coachos' : v.source],
      );
      const c = toCard(r.rows[0]!);
      await audit(tx, wid, meta.actorId, 'advice.create', c.id, meta.requestId);
      return { status: 201, body: { advice: c } };
    });
  });
}

/** updateAdvice · C : le coach auteur corrige une fiche ; publiée, elle le reste avec le nouveau texte. */
export async function updateAdvice(meta: Meta & { adviceId: string }, body: unknown): Promise<StoredResponse> {
  const v = parse(body);
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    const before = await mine(tx, wid, meta.adviceId);
    await checkAudience(tx, wid, v);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'advice.update', key: meta.idempotencyKey, body: { id: meta.adviceId, ...v } }, async () => {
      const r = await tx.query<Row>(
        `update public.advice_cards set theme = $3, title = $4, body = $5, audience = $6, team_id = $7, athlete_id = $8, updated_at = now()
         where workspace_id = $1 and id = $2 returning ${COLS}`,
        [wid, before.id, v.theme, v.title, v.body, v.audience, v.teamId, v.athleteId],
      );
      await audit(tx, wid, meta.actorId, 'advice.update', before.id, meta.requestId);
      return { status: 200, body: { advice: toCard(r.rows[0]!) } };
    });
  });
}

/** publishAdvice · C : publier (visible des élèves visés) ou retirer une fiche. Geste explicite du coach. */
export async function publishAdvice(meta: Meta & { adviceId: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(advicePublishSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const { published } = p.value as { published: boolean };
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    const before = await mine(tx, wid, meta.adviceId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'advice.publish', key: meta.idempotencyKey, body: { id: meta.adviceId, published } }, async () => {
      const r = await tx.query<Row>(
        `update public.advice_cards set published_at = case when $3 then coalesce(published_at, now()) else null end, updated_at = now()
         where workspace_id = $1 and id = $2 returning ${COLS}`, [wid, before.id, published],
      );
      await audit(tx, wid, meta.actorId, published ? 'advice.publish' : 'advice.unpublish', before.id, meta.requestId);
      return { status: 200, body: { advice: toCard(r.rows[0]!) } };
    });
  });
}

/** deleteAdvice · C : le coach auteur supprime une fiche (elle disparaît aussi chez les élèves). */
export async function deleteAdvice(meta: Meta & { adviceId: string }): Promise<StoredResponse> {
  const wid = meta.workspaceId;
  return commandAs(meta.actorId, async (tx) => {
    await requireCoach(tx, wid);
    const before = await mine(tx, wid, meta.adviceId);
    return idempotent(tx, { workspaceId: wid, actorId: meta.actorId, action: 'advice.delete', key: meta.idempotencyKey, body: { id: meta.adviceId } }, async () => {
      await tx.query('delete from public.advice_cards where workspace_id = $1 and id = $2', [wid, before.id]);
      await audit(tx, wid, meta.actorId, 'advice.delete', before.id, meta.requestId);
      return { status: 200, body: { deleted: true } };
    });
  });
}

/** Côté coach : ses fiches, les plus récentes d’abord (droits en base). */
export async function myAdvice(userId: string, wid: string): Promise<AdviceCard[]> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<Row>(`select ${COLS} from public.advice_cards where workspace_id = $1 and coach_id = auth.uid() order by updated_at desc`, [wid]);
    return r.rows.map(toCard);
  });
}

/** Côté élève : les fiches publiées qui le visent, les plus récemment publiées d’abord (droits en base). */
export async function athleteAdvice(userId: string, wid: string): Promise<AdviceCard[]> {
  return readAs(userId, async (tx) => {
    const r = await tx.query<Row>(`select ${COLS} from public.advice_cards where workspace_id = $1 and published_at is not null order by published_at desc`, [wid]);
    return r.rows.map(toCard);
  });
}

// ---------- PDF → fiches (IA) ----------

const MANUAL = 'Tu peux écrire tes fiches à la main avec « Nouvelle fiche »';
const untag = (t: string) => t.replace(/<\/?\s*(demande|document)\b[^>]*>/gi, ' ');
export type AdvicePart = Uint8Array | string;

/** extractAdviceFromDocument · C : PDF, photos ou texte → fiches proposées « À relire » ; rien n’est enregistré. */
export async function extractAdviceFromDocument(meta: Omit<Meta, 'idempotencyKey'>, input: AdvicePart[]): Promise<StoredResponse> {
  const wid = meta.workspaceId;
  await commandAs(meta.actorId, (tx) => requireCoach(tx, wid));
  const parts = input.filter((x) => x.length);
  if (!parts.length) throw invalid([{ path: 'file', rule: 'Fichier vide' }]);
  if (parts.length > AI_IMPORT_MAX_PARTS) throw invalid([{ path: 'file', rule: `${AI_IMPORT_MAX_PARTS} pièces au plus par envoi` }]);
  const sizes = parts.map((x) => (typeof x === 'string' ? Buffer.byteLength(x) : x.length));
  if (sizes.reduce((n, x) => n + x, 0) > AI_IMPORT_MAX_BYTES) throw invalid([{ path: 'file', rule: 'Fichier trop lourd (4 Mo au plus) : envoie quelques pages à la fois' }]);
  if (parts.reduce((n, x) => n + (typeof x === 'string' ? x.length : 0), 0) > AI_IMPORT_MAX_TEXT) throw invalid([{ path: 'file', rule: 'Texte trop long : coupe-le en deux' }]);
  const types = parts.map((x) => (typeof x === 'string' ? 'text/plain' as const : sniffImportType(x)));
  if (types.some((t) => !t)) throw invalid([{ path: 'file', rule: 'PDF ou photo (JPEG, PNG, WebP) seulement' }]);
  const blocks = parts.map((x, i): Anthropic.Beta.BetaContentBlockParam => {
    if (typeof x === 'string') return { type: 'text', text: `<document>${untag(x)}</document>` };
    const data = Buffer.from(x).toString('base64'), type = types[i]!;
    return type === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
      : { type: 'image', source: { type: 'base64', media_type: type as 'image/jpeg' | 'image/png' | 'image/webp', data } };
  });
  const answer = await askStructured<AdviceExtract>({
    actorId: meta.actorId, workspaceId: wid, manual: MANUAL, effort: 'low', maxTokens: 8_000, long: true,
    system: AI_ADVICE_SYSTEM_PROMPT,
    user: [...blocks, { type: 'text', text: '<demande>Transforme ce document en fiches conseils pour mes élèves.</demande>' }],
    extraInputTokens: types.reduce((n, t, i) => n + (t === 'application/pdf' ? Math.max(3000, Math.ceil(sizes[i]! / 30)) : t === 'text/plain' ? 0 : 5000), 0),
    jsonSchema: AI_ADVICE_JSON_SCHEMA as unknown as Record<string, unknown>, schema: adviceExtractSchema,
    simulate: () => simulateAdviceExtract(),
  });
  const out: AdviceExtract = answer.output ?? { status: 'abstain', fiches: [], remarque: `${AI_COULD_NOT} ${MANUAL}.` };
  const cards = out.status === 'ready' ? out.fiches.filter((f) => f.titre.length >= 2 && f.texte.length >= 2) : [];
  const files = parts.map((x, i) => ({ type: types[i], bytes: sizes[i], sha256: createHash('sha256').update(x).digest('hex') }));
  const id = await commandAs(meta.actorId, async (tx) => {
    // Journal : empreinte et type de chaque pièce, jamais son contenu.
    const sid = await recordSuggestion(tx, {
      workspaceId: wid, athleteId: null, module: 'advice', model: answer.model, promptVersion: AI_ADVICE_PROMPT_VERSION,
      hash: evidenceHash({ files: files.map((f) => f.sha256), v: AI_ADVICE_PROMPT_VERSION }),
      output: { files, source: answer.source, output: out, usage: answer.usage, declined: answer.declined },
    });
    await audit(tx, wid, meta.actorId, 'ai.advice', sid, meta.requestId);
    return sid;
  });
  return {
    status: 200,
    body: { suggestionId: id, source: answer.source, status: cards.length ? 'ready' : 'abstain', cards: cards.map((f) => ({ theme: f.theme, title: f.titre, body: f.texte })), note: out.remarque },
  };
}
