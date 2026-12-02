import { createHash } from 'node:crypto';
import type Anthropic from '@anthropic-ai/sdk';
import {
  AI_EXERCISE_JSON_SCHEMA, AI_EXERCISE_PROMPT_VERSION, AI_EXERCISE_SYSTEM_PROMPT, AI_IMPORT_BEFORE_MAX, AI_IMPORT_JSON_SCHEMA, AI_IMPORT_MAX_BYTES, AI_IMPORT_MAX_PARTS,
  AI_IMPORT_MAX_TEXT, AI_IMPORT_PROMPT_VERSION,
  AI_IMPORT_SYSTEM_PROMPT, exerciseCuesRequestSchema, exerciseCuesSchema, exerciseCuesText, importOutputSchema, parseWith, simulateExerciseCues, simulateImport,
  sniffImportType, type ExerciseCues, type ImportOutput,
} from '@coachos/domain';
import { AI_COULD_NOT, askStructured, evidenceHash, recordSuggestion } from '../ai/call';
import { commandAs } from '../db/client';
import { invalid } from '../errors';
import { audit, type StoredResponse } from './idempotency';
import { requireCoach } from './portfolio';
import { readCoachMethod } from './coach-method';

/**
 * IA-5 (D-193) · Aides de la bibliothèque : recopier un programme depuis une photo ou un PDF, et proposer les consignes
 * d’un exercice. Rien n’est enregistré : le texte va dans l’aperçu d’import, les consignes dans le formulaire de
 * l’exercice, « À relire ». Le fichier n’est jamais conservé ; le journal garde son empreinte, pas son contenu.
 */

type Meta = { actorId: string; requestId: string; workspaceId: string };
const IMPORT_MANUAL = 'Tu peux recopier le programme à la main dans le champ texte';

/** Une pièce : fichier (type lu dans les octets) ou texte déjà extrait par le navigateur (Word, Excel…). */
export type ImportPart = Uint8Array | string;
const untag = (t: string) => t.replace(/<\/?\s*(demande|document|deja_lu|contexte)\b[^>]*>/gi, ' ');

/** transcribeProgramDocument · C : photos, PDF et textes → texte au format de l’import (rien n’est importé). D-232 : plusieurs pièces. */
export async function transcribeProgramDocument(meta: Meta, input: Uint8Array | ImportPart[], before = ''): Promise<StoredResponse> {
  const wid = meta.workspaceId;
  await commandAs(meta.actorId, (tx) => requireCoach(tx, wid));
  const parts = Array.isArray(input) ? input : [input];
  if (!parts.length || parts.some((x) => !x.length)) throw invalid([{ path: 'file', rule: 'Fichier vide' }]);
  if (parts.length > AI_IMPORT_MAX_PARTS) throw invalid([{ path: 'file', rule: `${AI_IMPORT_MAX_PARTS} pièces au plus par envoi` }]);
  const sizes = parts.map((x) => (typeof x === 'string' ? Buffer.byteLength(x) : x.length));
  if (sizes.reduce((n, x) => n + x, 0) > AI_IMPORT_MAX_BYTES) throw invalid([{ path: 'file', rule: 'Fichier trop lourd (4 Mo au plus) : photographie une page à la fois' }]);
  if (parts.reduce((n, x) => n + (typeof x === 'string' ? x.length : 0), 0) > AI_IMPORT_MAX_TEXT) throw invalid([{ path: 'file', rule: 'Texte trop long : coupe-le en deux' }]);
  const types = parts.map((x) => (typeof x === 'string' ? 'text/plain' as const : sniffImportType(x)));
  if (types.some((t) => !t)) throw invalid([{ path: 'file', rule: 'Photo (JPEG, PNG, WebP) ou PDF seulement' }]);
  const blocks = parts.map((x, i): Anthropic.Beta.BetaContentBlockParam => {
    if (typeof x === 'string') return { type: 'text', text: `<document>${untag(x)}</document>` };
    const data = Buffer.from(x).toString('base64'), type = types[i]!;
    return type === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
      : { type: 'image', source: { type: 'base64', media_type: type as 'image/jpeg' | 'image/png' | 'image/webp', data } };
  });
  const tail = untag(before).slice(-AI_IMPORT_BEFORE_MAX).trim();
  const method = (await readCoachMethod(meta.actorId, wid)).method;
  const answer = await askStructured<ImportOutput>({
    actorId: meta.actorId, workspaceId: wid, manual: IMPORT_MANUAL, effort: 'low', maxTokens: 12_000, long: true,
    system: AI_IMPORT_SYSTEM_PROMPT, method,
    user: [...blocks, { type: 'text', text: `${tail ? `<deja_lu>${tail}</deja_lu>\n` : ''}<demande>Recopie ce programme au format de l’import.</demande>` }],
    extraInputTokens: types.reduce((n, t, i) => n + (t === 'application/pdf' ? Math.max(3000, Math.ceil(sizes[i]! / 30)) : t === 'text/plain' ? 0 : 5000), 0),
    jsonSchema: AI_IMPORT_JSON_SCHEMA as unknown as Record<string, unknown>, schema: importOutputSchema,
    simulate: () => simulateImport(),
  });
  const out: ImportOutput = answer.output ?? { status: 'abstain', texte: '', remarque: `${AI_COULD_NOT} ${IMPORT_MANUAL}.` };
  const files = parts.map((x, i) => ({ type: types[i], bytes: sizes[i], sha256: createHash('sha256').update(x).digest('hex') }));
  const id = await commandAs(meta.actorId, async (tx) => {
    // Journal : empreinte et type de chaque pièce, jamais son contenu.
    const sid = await recordSuggestion(tx, {
      workspaceId: wid, athleteId: null, module: 'import', model: answer.model, promptVersion: AI_IMPORT_PROMPT_VERSION, hash: evidenceHash({ files: files.map((f) => f.sha256), v: AI_IMPORT_PROMPT_VERSION }),
      output: { file: files[0], files, source: answer.source, output: out, usage: answer.usage, declined: answer.declined },
    });
    await audit(tx, wid, meta.actorId, 'ai.import', sid, meta.requestId);
    return sid;
  });
  return { status: 200, body: { suggestionId: id, source: answer.source, status: out.status === 'ready' && out.texte.trim() ? 'ready' : 'abstain', text: out.status === 'ready' ? out.texte : '', note: out.remarque } };
}

/** proposeExerciseCues · C : consignes proposées pour un exercice, « À relire » ; rien n’est enregistré. */
export async function proposeExerciseCues(meta: Meta & { idempotencyKey: string }, body: unknown): Promise<StoredResponse> {
  const p = parseWith(exerciseCuesRequestSchema, body);
  if (!p.ok) throw invalid(p.fields);
  const v = p.value as { name: string; muscle: string; equipment: string[] };
  const wid = meta.workspaceId;
  await commandAs(meta.actorId, (tx) => requireCoach(tx, wid));
  const name = v.name.replace(/<\/?\s*(demande|contexte)\s*>/gi, ' ');
  const answer = await askStructured<ExerciseCues>({
    actorId: meta.actorId, workspaceId: wid, manual: 'Tu peux écrire les consignes toi-même', effort: 'low', maxTokens: 2000,
    system: AI_EXERCISE_SYSTEM_PROMPT, user: `<contexte>${JSON.stringify({ muscle: v.muscle, materiel: v.equipment })}</contexte>\n<demande>${name}</demande>`,
    jsonSchema: AI_EXERCISE_JSON_SCHEMA as unknown as Record<string, unknown>, schema: exerciseCuesSchema,
    simulate: () => simulateExerciseCues(v.name, v.muscle),
  });
  const out: ExerciseCues = answer.output ?? { status: 'abstain', consignes: [], erreur: '', plusFacile: '', remarque: `${AI_COULD_NOT} Tu peux écrire les consignes toi-même.` };
  const id = await commandAs(meta.actorId, async (tx) => {
    const sid = await recordSuggestion(tx, {
      workspaceId: wid, athleteId: null, module: 'exercise', model: answer.model, promptVersion: AI_EXERCISE_PROMPT_VERSION, hash: evidenceHash({ v, p: AI_EXERCISE_PROMPT_VERSION }),
      output: { request: v, source: answer.source, output: out, usage: answer.usage, declined: answer.declined },
    });
    await audit(tx, wid, meta.actorId, 'ai.exercise', sid, meta.requestId);
    return sid;
  });
  const ready = out.status === 'ready' && out.consignes.length > 0;
  return { status: 200, body: { suggestionId: id, source: answer.source, status: ready ? 'ready' : 'abstain', text: ready ? exerciseCuesText(out) : '', note: out.remarque } };
}
