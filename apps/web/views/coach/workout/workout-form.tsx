'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  athleteFileHref, coachosCountFor, DAY_FLAG_LABEL, LIBRARY_CATEGORIES, LIBRARY_CATEGORY_LABELS, SPORT_LABELS, TEMPLATE_LEVEL_LABELS, TEMPLATE_LEVELS, type Block, type LibraryCategory, type References, type Sport,
  sportsFor, type Modules, type LastDone, SPORT_TITLE_EXAMPLES, writesInWords, type TemplateLevel, type TemplateOption, isStrength, structureTotals, weekStart
} from '@coachos/domain';
import { fromEditor, toEditor, WorkoutBuilder, type AthleteGearInfo, type EBlock, type ExerciseOption, type SavedBlock } from './builder';
import { mutate, newKey } from '@/components/api-client';
import { fieldError, useIntent } from '@/components/use-intent';
import { AnchorButton, Banner, Button, Checkbox, Cluster, Disclosure, Field, Grid, Input, Select, Stack, Text, Textarea } from '@/design';
import f from './workout-form.module.css';
import { ErrorSummary } from '@/views/error-summary';
import { TemplatePicker } from './template-picker';
import { useKeptDraft } from '@/components/use-kept-draft';
import { useGestureClock } from '@/components/gesture-clock';

export interface WorkoutFormValues {
  title: string;
  localDate: string;
  sport: Sport;
  minutes: string;
  instructions: string;
  intervals?: Block[];
}

interface Props {
  /** IA-1 (D-189) : IA allumée pour l’espace (« Dicter ou écrire avec l’IA »). */
  ai?: boolean;
  wid: string;
  aid: string;
  athleteName: string;
  timeZone: string;
  initial: WorkoutFormValues;
  /** Absent : création. Présent : nouvelle révision sur cette séance. */
  edit?: { sid: string; expectedRevision: number; published: boolean };
  cancelHref: string;
  /** Page où revenir après l’enregistrement (ex. séance de groupe, D-042). */
  returnTo?: string;
  /** Ouverte depuis la semaine de l’élève : on y revient après l’enregistrement, à la semaine de la séance. */
  toWeek?: boolean;
  /** Repères de l’athlète (VMA) : allures des zones et kilomètres estimés. */
  refs?: References;
  /** D-266 : repères pour estimer durée et distance (VMA déduite). */
  estimate?: References;
  /** D-074 : blocs réutilisables du coach. */
  savedBlocks?: SavedBlock[];
  /** D-096 : exercices de la bibliothèque (séances de musculation). */
  exercises?: ExerciseOption[];
  /** D-111 : matériel de l’élève, d’après son bilan. */
  gear?: AthleteGearInfo | null;
  /** D-112 : dernière fois de l’élève, par exercice. */
  lastDone?: Record<string, LastDone>;
  /** D-102 : sports proposés selon les modules de l’espace. */
  modules?: Modules;
  /** D-201 : séances types du coach, pour en partir sans quitter la semaine de l’élève (création seulement). */
  templates?: TemplateOption[];
  /** D-213 : jours « Pas de grosse séance » signalés par l’élève, sans raison. */
  flagged?: string[];
  /** D-214 : niveau de l’élève par sport (filtre des séances types, niveau proposé à l’enregistrement). */
  levels?: { bySport: Partial<Record<Sport, TemplateLevel>>; fallback: TemplateLevel | null };
  /** D-264 : façon dont la nouvelle séance commence, pour « Mon temps » (une séance modifiée n’est pas mesurée). */
  startedFrom?: 'hand' | 'template' | 'ai';
}

interface Kept { values: WorkoutFormValues; blocks: EBlock[] }
const isKept = (v: unknown): v is Kept => {
  const k = v as Partial<Kept> | null;
  return Boolean(k && typeof k === 'object' && Array.isArray(k.blocks) && k.values && typeof k.values.title === 'string' && typeof k.values.localDate === 'string' && typeof k.values.sport === 'string');
};

/** D-214 : catégorie proposée pour une séance enregistrée comme séance type. */
const categoryFor = (sport: Sport): LibraryCategory => (isStrength(sport) ? 'strength' : 'endurance');

export function WorkoutForm({ wid, aid, athleteName, timeZone, initial, edit, cancelHref, refs, estimate, returnTo: returnHref, toWeek, savedBlocks, exercises, modules, gear, lastDone, ai, templates, flagged = [], levels, startedFrom = 'hand' }: Props) {
  const router = useRouter();
  // D-264 : temps actif pour écrire une nouvelle séance (« Mon temps »), sans élève ni contenu.
  const clock = useGestureClock(wid, 'session', startedFrom, !edit);
  const [values, setValues] = useState(initial);
  const [blocks, setBlocks] = useState<EBlock[]>(() => toEditor(initial.intervals ?? [], 'i'));
  const { run, pending, error } = useIntent<{ id: string; workingRevision: number }>();
  // 30 décembre 2026 : un retour en arrière ne perd plus la saisie ; elle est proposée à la réouverture.
  const kept = useKeptDraft<Kept>(`${wid}:${aid}:${edit ? `${edit.sid}:${edit.expectedRevision}` : `${initial.localDate}:${initial.title}`}`, { values, blocks }, isKept);
  const [fromLibrary, setFromLibrary] = useState(false);
  const returnTo = toWeek ? `/coach/${wid}/calendar?athlete=${aid}&week=${weekStart(values.localDate)}` : returnHref;
  const set = (k: keyof WorkoutFormValues) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value }));
  const athleteLevel = levels ? levels.bySport[values.sport] ?? levels.fallback : null;
  // D-214, bibliothèque tranche 2 : les séances CoachOS des modules allumés (musculation, endurance).
  const coachosMods = modules ?? { endurance: true, strength: true };
  const coachosCount = coachosCountFor(coachosMods);
  const coachosOn = !edit && coachosCount > 0;
  // D-214 : enregistrer aussi comme séance type, en un geste, avec son niveau (celui de l’élève par défaut).
  const [asTemplate, setAsTemplate] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [tLevel, setTLevel] = useState<TemplateLevel | '' | null>(null);
  const [tCategory, setTCategory] = useState<LibraryCategory | null>(null);
  const templateLevel = tLevel === null ? athleteLevel ?? '' : tLevel;
  const templateCategory = tCategory ?? categoryFor(values.sport);

  // Audit d’usage (T4) : publier depuis l’éditeur, en un geste, sans passer par la page de la séance.
  const [publishing, setPublishing] = useState(false);
  async function submit(e?: FormEvent, publish = false) {
    e?.preventDefault();
    if (finishing) return;
    setPublishing(publish);
    const minutes = values.minutes.trim() === '' ? null : Number(values.minutes);
    const data = {
      localDate: values.localDate,
      timeZone,
      sortOrder: 0,
      sport: values.sport,
      title: values.title,
      instructions: values.instructions,
      // Avec des blocs, le serveur calcule durée et distance à partir de la structure.
      durationSeconds: blocks.length || minutes === null || Number.isNaN(minutes) ? null : Math.round(minutes * 60),
      intervals: fromEditor(blocks),
    };
    const base = `/api/v1/workspaces/${wid}/athletes/${aid}/workouts`;
    const result = edit
      ? await run('PATCH', `${base}/${edit.sid}`, { expectedRevision: edit.expectedRevision, data })
      : await run('POST', base, { data });
    if (!result) { setPublishing(false); return; }
    if (!edit) clock.done();
    let notice = 'saved';
    if (publish) {
      setFinishing(true);
      // La séance est enregistrée ; si la publication échoue, la page de la séance la propose encore.
      const p = await mutate('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/publications`, { changes: [{ id: result.id, revision: result.workingRevision }] }, newKey());
      notice = p.ok ? 'published' : 'saved-not-published';
    }
    if (asTemplate) {
      setFinishing(true);
      // La séance est enregistrée : l’ajout aux séances types vient ensuite ; s’il échoue, la page de la séance le propose encore.
      const t = await mutate('POST', `${base}/${result.id}/template`, { category: templateCategory, level: templateLevel || null }, newKey());
      notice = t.ok ? 'saved-template' : 'saved-no-template';
    }
    kept.done();
    // Une publication ou un ajout qui a échoué se termine sur la page de la séance, qui les propose encore.
    const failed = notice === 'saved-not-published' || notice === 'saved-no-template';
    if (returnTo && !failed) { router.push(`${returnTo}${returnTo.includes('?') ? '&' : '?'}notice=${notice}`); router.refresh(); }
    else router.push(`/coach/${wid}/athletes/${aid}/workouts/${result.id}?notice=${notice}`);
  }

  const err = (path: string) => fieldError(error, path);
  const first = athleteName.split(' ')[0] ?? athleteName;
  // La durée du bouton suit chaque modification : blocs, sinon la durée saisie.
  const totalMin = (() => {
    try {
      const sec = blocks.length ? structureTotals(fromEditor(blocks), { sport: values.sport as Sport, refs }).seconds : (Number(values.minutes) || 0) * 60;
      return sec > 0 ? Math.round(sec / 60) : null;
    } catch { return null; }
  })();
  const conflict = error?.kind === 'error' && error.code === 'CONFLICT_OR_QUOTA';

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap={5}>
        {kept.found ? (
          <Banner tone="info" title="Reprendre ta saisie ?" action={(
            <Cluster gap={2}>
              <Button size="sm" variant="primary" onClick={() => { setValues(kept.found!.values); setBlocks(kept.found!.blocks); kept.clear(); }}>Reprendre</Button>
              <Button size="sm" variant="ghost" onClick={kept.clear}>Effacer</Button>
            </Cluster>
          )}>« {kept.found.values.title.trim() || 'Sans titre'} »{kept.found.blocks.length ? ` · ${kept.found.blocks.length} bloc${kept.found.blocks.length > 1 ? 's' : ''}` : ''}, pas encore enregistrée.</Banner>
        ) : null}
        {edit?.published ? <Text size="sm" muted>{first} lit l’ancienne version jusqu’à « Republier ».</Text> : null}
        <ErrorSummary error={error} onRetry={() => void submit()} />
        {conflict ? (
          <Banner tone="warning" title="La séance a changé entre-temps">Ta saisie est conservée ici. <a href={cancelHref}>Voir la version actuelle</a> puis reprends ta modification.</Banner>
        ) : null}
        {!edit && (templates?.length || coachosOn) ? (
          <Cluster gap={3} align="center">
            <Button icon="library" onClick={() => setFromLibrary(true)}>Partir d’une séance type</Button>
            <Text as="span" size="sm" muted>{(templates?.length ?? 0) + (coachosOn ? coachosCount : 0)} prêtes</Text>
          </Cluster>
        ) : null}
        {fromLibrary ? (
          <TemplatePicker wid={wid} options={templates ?? []} coachos={coachosOn ? coachosMods : null} level={athleteLevel} sport={values.sport} hasContent={blocks.length > 0} onClose={() => setFromLibrary(false)}
            hrefFor={(id) => `/coach/${wid}/athletes/${aid}/workouts/new?date=${values.localDate}&template=${id}${toWeek ? '&from=semaine' : ''}`} />
        ) : null}
        <div className={f.top}>
        <Field id="title" label="Titre" error={err('data.title')}>
          <Input id="title" name="title" required maxLength={120} autoFocus={!edit} value={values.title} onChange={set('title')} placeholder={SPORT_TITLE_EXAMPLES[values.sport as Sport] ?? 'Footing facile'}
            invalid={!!err('data.title')} />
        </Field>
          <Field id="localDate" label="Date" error={err('data.localDate')}
            hint={flagged.includes(values.localDate) ? <strong data-flagged-day>{athleteName.split(' ')[0]} a signalé ce jour : {DAY_FLAG_LABEL.toLowerCase()}.</strong> : undefined}>
            <Input id="localDate" type="date" required value={values.localDate} onChange={set('localDate')} invalid={!!err('data.localDate')} hasHint={flagged.includes(values.localDate)} />
          </Field>
          <Field id="sport" label="Sport">
            <Select id="sport" value={values.sport} onChange={set('sport')}>
              {sportsFor(modules ?? { endurance: true, strength: true }, values.sport).map((x) => (
                <option key={x} value={x}>{SPORT_LABELS[x]}</option>
              ))}
            </Select>
          </Field>
        </div>
        <WorkoutBuilder wid={wid} strengthOn={modules?.strength ?? true} sport={values.sport} value={blocks} onChange={setBlocks} refs={refs} estimate={estimate} athleteFirst={athleteName.split(' ')[0] ?? athleteName} vmaHref={athleteFileHref(wid, aid, 'refs-title')}
          library={savedBlocks ? { wid, blocks: savedBlocks } : undefined} exercises={exercises} gear={gear} lastDone={lastDone} words={writesInWords(athleteLevel)} dictation={ai ? { athleteId: aid } : undefined} />
        {blocks.length ? null : (
          <Field id="duration" label="Durée en minutes" error={err('data.durationSeconds')}>
            <Input id="duration" type="number" inputMode="numeric" min={1} max={1440} value={values.minutes} onChange={set('minutes')} invalid={!!err('data.durationSeconds')} />
          </Field>
        )}
        <Field id="instructions" label="Consignes générales">
          <Textarea id="instructions" rows={2} maxLength={5000} value={values.instructions} onChange={set('instructions')} placeholder="Facultatif" />
        </Field>
        {/* Audit UX du 13 décembre : ce qui sert moins se range sous « Autres options ». */}
        <Disclosure summary="Autres options" open={asTemplate}>
        <Stack gap={3}>
          <Checkbox id="as-template" checked={asTemplate} onChange={setAsTemplate} label="Ajouter aussi à mes séances types"
            />
          {asTemplate ? (
            <Grid min={180} gap={3}>
              <Field id="as-template-level" label="Niveau">
                <Select id="as-template-level" value={templateLevel} onChange={(e) => setTLevel(e.target.value as TemplateLevel | '')}>
                  <option value="">Tous niveaux</option>
                  {TEMPLATE_LEVELS.map((l) => <option key={l} value={l}>{TEMPLATE_LEVEL_LABELS[l]}</option>)}
                </Select>
              </Field>
              <Field id="as-template-category" label="Catégorie">
                <Select id="as-template-category" value={templateCategory} onChange={(e) => setTCategory(e.target.value as LibraryCategory)}>
                  {LIBRARY_CATEGORIES.map((c) => <option key={c} value={c}>{LIBRARY_CATEGORY_LABELS[c]}</option>)}
                </Select>
              </Field>
            </Grid>
          ) : null}
        </Stack>
        </Disclosure>
        {/* Audit UX du 13 décembre : publier, l’action principale, collée en bas au-dessus de la navigation, avec la durée totale. */}
        <div className={f.bar}>
          {/* Un prénom long passe « Brouillon » à la ligne plutôt que de déborder de l’écran. */}
          <Cluster gap={2}>
            <Button type="button" variant="primary" icon="send" loading={(pending || finishing) && publishing} disabled={(pending || finishing) && !publishing} onClick={() => void submit(undefined, true)}>
              {`${edit?.published ? 'Republier' : 'Publier'} pour ${first}${totalMin ? ` · ${totalMin} min` : ''}`}
            </Button>
            <Button type="submit" variant="ghost" loading={(pending || finishing) && !publishing} disabled={publishing} data-tour="save-draft" aria-label="Enregistrer le brouillon" title="Enregistrer le brouillon" icon="edit">
              {/* Au téléphone, le crayon seul : « Publier pour Camille · 45 min » garde sa ligne. */}
              <span className="ds-hide-narrow">Enregistrer le brouillon</span>
            </Button>
            <span className="ds-hide-narrow"><AnchorButton href={cancelHref} variant="ghost" onClick={kept.done}>Annuler</AnchorButton></span>
          </Cluster>
        </div>
      </Stack>
    </form>
  );
}
