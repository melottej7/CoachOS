'use client';

import { useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ADVICE_BODY_MAX, ADVICE_CATALOG, ADVICE_THEME_LABELS, ADVICE_THEMES, ADVICE_TITLE_MAX,
  type AdviceAudience, type AdviceCard, type AdviceCatalogCard, type AdviceTheme,
} from '@coachos/domain';
import { Badge, Banner, Button, Card, Cluster, Disclosure, Field, Heading, Input, PhoneFold, Select, Stack, Text, Textarea } from '@/design';
import { mutate, newKey } from '@/components/api-client';
import { fieldError } from '@/components/use-intent';
import { useAction } from '@/views/coach/use-action';
import { batchBody, batches, readFiles } from '@/views/coach/library/import-files';
import s from './advice.module.css';

/**
 * Onglet « Conseils » côté coach (décision 2026-12-08-conseils) : ses fiches (brouillon ou publiées, pour qui), les
 * fiches CoachOS à copier, et un PDF transformé en fiches par l’IA. Publier est toujours un geste à part.
 */

export interface Option { id: string; name: string }
type Draft = { theme: AdviceTheme; title: string; body: string; audience: AdviceAudience; teamId: string | null; athleteId: string | null };
const EMPTY: Draft = { theme: 'nutrition', title: '', body: '', audience: 'all', teamId: null, athleteId: null };

export function audienceLabel(c: Pick<AdviceCard, 'audience' | 'teamId' | 'athleteId'>, teams: Option[], athletes: Option[]): string {
  if (c.audience === 'team') return `Groupe ${teams.find((t) => t.id === c.teamId)?.name ?? ''}`.trim();
  if (c.audience === 'athlete') return athletes.find((a) => a.id === c.athleteId)?.name ?? 'Un élève';
  return 'Tous mes élèves';
}

/** Ligne courte sans ponctuation finale, après la première : un intertitre (« La veille »). */
const isSubhead = (l: string, i: number) => i > 0 && l.length <= 40 && !/[.:;!?…]$/.test(l.trim());

/** Lignes « • », intertitres et paragraphes, sans HTML. */
export function AdviceBody({ body }: { body: string }) {
  return (
    <div className={s.body}>
      {body.split('\n').filter((l) => l.trim()).map((l, i) => (l.startsWith('• ') ? <p key={i} className={s.bullet}>{l.slice(2)}</p>
        : isSubhead(l, i) ? <p key={i} className={s.subhead}>{l}</p> : <p key={i}>{l}</p>))}
    </div>
  );
}

function Editor({ wid, start, id, teams, athletes, onDone }: { wid: string; start: Draft; id?: string; teams: Option[]; athletes: Option[]; onDone: () => void }) {
  const { act, pending, error } = useAction();
  const [d, setD] = useState<Draft>(start);
  const f = useId();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const save = async () => {
    const body = { ...d, teamId: d.audience === 'team' ? d.teamId : null, athleteId: d.audience === 'athlete' ? d.athleteId : null };
    if (await act(id ? 'PATCH' : 'POST', id ? `/api/v1/workspaces/${wid}/advice/${id}` : `/api/v1/workspaces/${wid}/advice`, body)) onDone();
  };
  return (
    <Card pad={4} className={s.editor}>
      <Stack gap={3}>
        <Cluster gap={3} className={s.row}>
          <Field id={`${f}-t`} label="Thème">
            <Select id={`${f}-t`} value={d.theme} onChange={(e) => set('theme', e.target.value as AdviceTheme)}>
              {ADVICE_THEMES.map((t) => <option key={t} value={t}>{ADVICE_THEME_LABELS[t]}</option>)}
            </Select>
          </Field>
          <Field id={`${f}-a`} label="Pour qui">
            <Select id={`${f}-a`} value={d.audience} onChange={(e) => set('audience', e.target.value as AdviceAudience)}>
              <option value="all">Tous mes élèves</option>
              {teams.length ? <option value="team">Un groupe</option> : null}
              {athletes.length ? <option value="athlete">Un élève</option> : null}
            </Select>
          </Field>
          {d.audience === 'team' ? (
            <Field id={`${f}-g`} label="Groupe" error={fieldError(error, 'teamId')}>
              <Select id={`${f}-g`} value={d.teamId ?? ''} onChange={(e) => set('teamId', e.target.value || null)}>
                <option value="">Choisir…</option>
                {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
          ) : null}
          {d.audience === 'athlete' ? (
            <Field id={`${f}-e`} label="Élève" error={fieldError(error, 'athleteId')}>
              <Select id={`${f}-e`} value={d.athleteId ?? ''} onChange={(e) => set('athleteId', e.target.value || null)}>
                <option value="">Choisir…</option>
                {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </Field>
          ) : null}
        </Cluster>
        <Field id={`${f}-ti`} label="Titre" error={fieldError(error, 'title')}>
          <Input id={`${f}-ti`} value={d.title} maxLength={ADVICE_TITLE_MAX} onChange={(e) => set('title', e.target.value)} />
        </Field>
        <Field id={`${f}-b`} label="Conseil" hint="Une ligne par idée ; commence une ligne par « • » pour une puce." error={fieldError(error, 'body')}>
          <Textarea id={`${f}-b`} hasHint rows={8} value={d.body} maxLength={ADVICE_BODY_MAX} onChange={(e) => set('body', e.target.value)} />
        </Field>
        {error && error.kind !== 'error' ? <Text size="sm" tone="danger" role="alert">Connexion perdue. Réessaie.</Text> : null}
        {error && error.kind === 'error' && !error.fields.length ? <Text size="sm" tone="danger" role="alert">{error.message}</Text> : null}
        <Cluster gap={2}>
          <Button variant="primary" loading={pending} onClick={() => void save()}>Enregistrer</Button>
          <Button variant="ghost" onClick={onDone}>Annuler</Button>
        </Cluster>
        <Text size="sm" muted>Enregistrée, une fiche reste en brouillon tant que tu ne la publies pas.</Text>
      </Stack>
    </Card>
  );
}

function MyCard({ wid, c, teams, athletes }: { wid: string; c: AdviceCard; teams: Option[]; athletes: Option[] }) {
  const { act, pending } = useAction();
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState(false);
  if (editing) return <Editor wid={wid} id={c.id} start={c} teams={teams} athletes={athletes} onDone={() => setEditing(false)} />;
  return (
    <li className={s.item} data-testid="advice-mine">
      <Disclosure summary={<span className={s.summary}><span>{c.title}</span><span className={s.meta}>
        {c.publishedAt ? <Badge tone="success">Publiée</Badge> : <Badge>Brouillon</Badge>}
        <span>{ADVICE_THEME_LABELS[c.theme]} · {audienceLabel(c, teams, athletes)}</span>
      </span></span>}>
        <Stack gap={3}>
          <AdviceBody body={c.body} />
          <Cluster gap={2}>
            {c.publishedAt
              ? <Button size="sm" variant="ghost" loading={pending} onClick={() => void act('PUT', `/api/v1/workspaces/${wid}/advice/${c.id}/publish`, { published: false })}>Retirer</Button>
              : <Button size="sm" variant="primary" icon="send" loading={pending} onClick={() => void act('PUT', `/api/v1/workspaces/${wid}/advice/${c.id}/publish`, { published: true })}>Publier · {audienceLabel(c, teams, athletes)}</Button>}
            <Button size="sm" variant="ghost" icon="edit" onClick={() => setEditing(true)}>Modifier</Button>
            {sure
              ? <Button size="sm" variant="danger" loading={pending} onClick={() => void act('DELETE', `/api/v1/workspaces/${wid}/advice/${c.id}`)}>Supprimer pour de bon</Button>
              : <Button size="sm" variant="ghost" icon="trash" onClick={() => setSure(true)}>Supprimer</Button>}
          </Cluster>
        </Stack>
      </Disclosure>
    </li>
  );
}

function CatalogCard({ wid, c, copied }: { wid: string; c: AdviceCatalogCard; copied: boolean }) {
  const { act, pending, error } = useAction();
  return (
    <li className={s.item} data-testid="advice-catalog">
      <Disclosure summary={<span className={s.summary}><span>{c.title}</span>{copied ? <span className={s.meta}><Badge tone="coach">Dans mes fiches</Badge></span> : null}</span>}>
        <Stack gap={3}>
          <AdviceBody body={c.body} />
          {error ? <Text size="sm" tone="danger" role="alert">{error.kind === 'error' ? error.message : 'Connexion perdue. Réessaie.'}</Text> : null}
          {!copied ? (
            <div><Button size="sm" icon="copy" loading={pending} onClick={() => void act('POST', `/api/v1/workspaces/${wid}/advice`, { theme: c.theme, title: c.title, body: c.body, catalogKey: c.key })}>Ajouter à mes fiches</Button></div>
          ) : null}
        </Stack>
      </Disclosure>
    </li>
  );
}

type Proposed = { theme: AdviceTheme; title: string; body: string; keep: boolean };

function PdfToCards({ wid, ai }: { wid: string; ai: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'read' | 'save' | null>(null);
  const [cards, setCards] = useState<Proposed[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const read = async (files: File[]) => {
    if (!files.length) return;
    setBusy('read'); setProblem(null); setNote(null); setCards([]);
    try {
      const got = await readFiles(files);
      const found: Proposed[] = [];
      let last = '';
      for (const send of batches(got.pieces)) {
        const r = await fetch(`/api/v1/workspaces/${wid}/ai-advice`, { method: 'POST', body: batchBody(send, ''), credentials: 'same-origin' });
        const j = await r.json().catch(() => null) as { cards?: { theme: AdviceTheme; title: string; body: string }[]; note?: string; message?: string; fields?: { rule: string }[] } | null;
        if (!r.ok) { setProblem(j?.fields?.[0]?.rule ?? j?.message ?? 'Lecture impossible. Réessaie.'); break; }
        found.push(...(j?.cards ?? []).map((c) => ({ ...c, keep: true })));
        last = j?.note ?? '';
      }
      if (got.problems.length) setProblem(got.problems.join(' '));
      setCards(found);
      setNote(found.length ? null : last || 'Aucune fiche trouvée dans ce document.');
    } catch {
      setProblem('Connexion perdue. Réessaie.');
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  };
  const keep = async () => {
    setBusy('save'); setProblem(null);
    for (const c of cards.filter((x) => x.keep)) {
      const r = await mutate('POST', `/api/v1/workspaces/${wid}/advice`, { theme: c.theme, title: c.title, body: c.body, source: 'pdf' }, newKey());
      if (!r.ok) { setProblem(r.kind === 'error' ? `« ${c.title} » : ${r.fields[0]?.rule ?? r.message}` : 'Connexion perdue. Réessaie.'); setBusy(null); router.refresh(); return; }
    }
    setBusy(null); setCards([]); router.refresh();
  };
  if (!ai) return <Text size="sm" muted>Allume l’IA dans les Paramètres de l’espace pour transformer un PDF en fiches.</Text>;
  const kept = cards.filter((c) => c.keep).length;
  return (
    <Stack gap={3}>
      <Text size="sm" muted>Un document d’information (diététicien, fédération, ton propre support) : l’IA en tire des fiches courtes que tu relis. Le fichier n’est pas conservé.</Text>
      <div>
        <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => void read(Array.from(e.target.files ?? []))} data-testid="advice-pdf" />
        <Button icon="upload" loading={busy === 'read'} onClick={() => input.current?.click()}>{busy === 'read' ? 'Lecture du document…' : 'Choisir un PDF'}</Button>
      </div>
      {problem ? <Text size="sm" tone="danger" role="alert">{problem}</Text> : null}
      {note ? <Banner tone="info">{note}</Banner> : null}
      {cards.length ? (
        <Stack gap={2}>
          <Text size="sm" strong>{cards.length} fiche{cards.length > 1 ? 's' : ''} proposée{cards.length > 1 ? 's' : ''}, à relire</Text>
          <ul className={s.list}>
            {cards.map((c, i) => (
              <li key={i} className={s.item}>
                <label className={s.pick}>
                  <input type="checkbox" checked={c.keep} onChange={(e) => setCards((xs) => xs.map((x, k) => (k === i ? { ...x, keep: e.target.checked } : x)))} />
                  <span><strong>{c.title}</strong> <span className={s.metaText}>· {ADVICE_THEME_LABELS[c.theme]}</span></span>
                </label>
                <AdviceBody body={c.body} />
              </li>
            ))}
          </ul>
          <Cluster gap={2}>
            <Button variant="primary" disabled={!kept} loading={busy === 'save'} onClick={() => void keep()}>Garder {kept} fiche{kept > 1 ? 's' : ''} en brouillon</Button>
            <Button variant="ghost" onClick={() => setCards([])}>Tout écarter</Button>
          </Cluster>
        </Stack>
      ) : null}
    </Stack>
  );
}

export function AdviceManager({ wid, mine, teams, athletes, ai }: { wid: string; mine: AdviceCard[]; teams: Option[]; athletes: Option[]; ai: boolean }) {
  const [creating, setCreating] = useState(false);
  const copied = new Set(mine.flatMap((c) => (c.catalogKey ? [c.catalogKey] : [])));
  const published = mine.filter((c) => c.publishedAt).length;
  return (
    <Stack gap={8}>
      <Stack as="section" gap={3} aria-labelledby="advice-mine-title">
        <Cluster between gap={3} align="end">
          <Stack gap={1}>
            <Heading level={2} size={3} id="advice-mine-title">Mes fiches</Heading>
            <Text size="sm" muted>{mine.length ? `${mine.length} fiche${mine.length > 1 ? 's' : ''}, dont ${published} publiée${published > 1 ? 's' : ''}.` : 'Ajoute une fiche CoachOS, écris la tienne ou pars d’un PDF.'}</Text>
          </Stack>
          {!creating ? <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Nouvelle fiche</Button> : null}
        </Cluster>
        {creating ? <Editor wid={wid} start={EMPTY} teams={teams} athletes={athletes} onDone={() => setCreating(false)} /> : null}
        {mine.length ? <ul className={s.list}>{mine.map((c) => <MyCard key={c.id} wid={wid} c={c} teams={teams} athletes={athletes} />)}</ul> : null}
      </Stack>

      <Stack as="section" gap={3} aria-labelledby="advice-pdf-title">
        <Heading level={2} size={3} id="advice-pdf-title" className="ds-hide-narrow">Depuis un PDF</Heading>
        {/* L’essentiel d’abord (9 déc. 2026) : au téléphone, repliés en une ligne ; ouverts sur ordinateur. */}
        <PhoneFold summary="Depuis un PDF"><PdfToCards wid={wid} ai={ai} /></PhoneFold>
      </Stack>

      <Stack as="section" gap={3} aria-labelledby="advice-catalog-title">
        <Stack gap={1}>
          <Heading level={2} size={3} id="advice-catalog-title">Fiches CoachOS · {ADVICE_CATALOG.length}</Heading>
          <Text size="sm" muted className="ds-hide-narrow">Des conseils généraux prêts à l’emploi. Ajoute-les à tes fiches, modifie-les si tu veux, puis publie.</Text>
        </Stack>
        {ADVICE_THEMES.filter((t) => ADVICE_CATALOG.some((c) => c.theme === t)).map((t) => (
          <PhoneFold key={t} summary={`${ADVICE_THEME_LABELS[t]} · ${ADVICE_CATALOG.filter((c) => c.theme === t).length}`}>
            <Stack gap={2}>
              <Heading level={3} size={4} className="ds-hide-narrow">{ADVICE_THEME_LABELS[t]}</Heading>
              <ul className={s.list}>{ADVICE_CATALOG.filter((c) => c.theme === t).map((c) => <CatalogCard key={c.key} wid={wid} c={c} copied={copied.has(c.key)} />)}</ul>
            </Stack>
          </PhoneFold>
        ))}
      </Stack>
    </Stack>
  );
}
