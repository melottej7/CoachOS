'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { addDays, formatShortDate, formatWeekRange, templateDayLabel, WEEK_TEMPLATE_MAX_WEEKS, type Sport, type WeekProposal } from '@coachos/domain';
import { useIntent, type IntentError } from '@/components/use-intent';
import { Banner, Button, Card, Cluster, Field, Heading, IconButton, Input, MenuItem, MenuLink, Popover, Select, Stack, Text } from '@/design';
import { RaceForm } from './add-race';
import { WeekAdapt } from './week-adapt';
import s from './calendar.module.css';

export interface WeekTemplateOption { id: string; title: string; weeks: number; days: { offset: number; title: string }[] }

const errText = (e: IntentError | null) => (e ? (e.kind === 'error' ? (e.fields[0]?.rule ?? e.message) : 'Connexion perdue. Réessaie.') : null);
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;
type Panel = 'apply' | 'save' | 'race' | 'adapt' | 'tips';
const TITLES: Record<Panel, string> = {
  apply: 'Appliquer une semaine type', save: 'Enregistrer comme semaine type', race: 'Ajouter une course', adapt: 'Adapter la semaine', tips: 'Gestes et repères',
};

/**
 * « Outils » de la semaine (30 décembre 2026) : tout ce qui était étalé autour de la grille (copier, semaine type, course,
 * programme, import, adaptation, mode d’emploi) tient dans un menu ; le choix s’ouvre juste au-dessus de la grille.
 * Une semaine vide propose d’emblée « Refaire la semaine passée ». Toujours des brouillons : rien n’est publié.
 */
export function WeekMenu({ wid, aid, first, monday, sport, previousCount, currentCount, templates, adapt }: {
  wid: string; aid: string; first: string; monday: string; sport: Sport | null;
  /** Séances non annulées de la semaine passée et de la semaine affichée. */
  previousCount: number; currentCount: number;
  templates: WeekTemplateOption[];
  adapt: { proposals: WeekProposal[]; seen: { id: string; revision: number }[] } | null;
}) {
  const router = useRouter();
  const copy = useIntent<{ created: unknown[] }>();
  const save = useIntent<{ id: string; sessions: number }>();
  const apply = useIntent<{ created: unknown[] }>();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [done, setDone] = useState<{ title: string; note?: string; href?: string } | null>(null);
  const [title, setTitle] = useState(`Semaine type · ${first}`);
  const [chosen, setChosen] = useState(templates[0]?.id ?? '');
  const [weeks, setWeeks] = useState(1);
  const [again, setAgain] = useState<'past' | 'next' | null>(null);
  const next = addDays(monday, 7);
  const tpl = templates.find((t) => t.id === chosen);
  const hidden = `Rien n’est encore visible pour ${first} : publie quand c’est bon.`;

  function open(p: Panel) {
    setDone(null);
    setPanel(p);
    requestAnimationFrame(() => document.getElementById('week-tool')?.focus());
  }
  const close = () => setPanel(null);

  async function doCopy(kind: 'past' | 'next') {
    setAgain(kind); setDone(null); setPanel(null);
    const r = await copy.run('POST', `/api/v1/workspaces/${wid}/athletes/${aid}/week-copy`, kind === 'past' ? { from: addDays(monday, -7), to: monday } : { from: monday, to: next });
    setAgain(null);
    if (!r) return;
    const n = r.created.length;
    setDone({ title: `${plural(n, 'brouillon')} ajouté${n > 1 ? 's' : ''} · ${kind === 'next' ? `semaine du ${formatWeekRange(next)}` : 'cette semaine'}`, note: hidden, href: kind === 'next' ? `/coach/${wid}/calendar?athlete=${aid}&week=${next}` : undefined });
    router.refresh();
  }
  async function doSave() {
    const r = await save.run('POST', `/api/v1/workspaces/${wid}/week-templates`, { athleteId: aid, monday, title, weeks });
    if (!r) return;
    setDone({ title: `« ${title} » enregistrée dans la bibliothèque (${weeks > 1 ? `${weeks} semaines, ` : ''}${plural(r.sessions, 'séance')}).` });
    setPanel(null); router.refresh();
  }
  async function doApply() {
    const r = await apply.run('POST', `/api/v1/workspaces/${wid}/week-templates/${chosen}/apply`, { athleteId: aid, monday });
    if (!r) return;
    setDone({ title: `${plural(r.created.length, 'brouillon')} ajouté${r.created.length > 1 ? 's' : ''}`, note: hidden });
    setPanel(null); router.refresh();
  }

  return (
    <>
      <div className={s.menuSlot} data-testid="week-tools" data-tour="week-copy">
        {/* Semaine vide : le geste le plus utile est proposé sans ouvrir le menu. */}
        {previousCount && !currentCount ? (
          <Button size="sm" icon="repeat" loading={again === 'past'} disabled={copy.pending} onClick={() => void doCopy('past')}>Refaire la semaine passée</Button>
        ) : null}
        <Popover label="Outils de la semaine" text="Outils" icon="more">
          {(shut) => {
            const go = (fn: () => void) => () => { shut(); fn(); };
            return (
              <>
                {currentCount ? <MenuItem icon="copy" disabled={copy.pending} onClick={go(() => void doCopy('next'))}>Copier vers le {formatWeekRange(next)}</MenuItem> : null}
                {previousCount && currentCount ? <MenuItem icon="repeat" disabled={copy.pending} onClick={go(() => void doCopy('past'))}>Refaire la semaine passée</MenuItem> : null}
                <MenuItem icon="library" onClick={go(() => open('apply'))}>Appliquer une semaine type</MenuItem>
                {currentCount ? <MenuItem icon="download" onClick={go(() => open('save'))}>Enregistrer comme semaine type</MenuItem> : null}
                {adapt ? <MenuItem icon="half" onClick={go(() => open('adapt'))}>Adapter la semaine</MenuItem> : null}
                <hr className={s.menuRule} />
                <MenuItem icon="flag" onClick={go(() => open('race'))}>Ajouter une course</MenuItem>
                {/* D-259 : un programme se crée aussi d’ici (à la main, bibliothèque ou IA : le point d’entrée unique de D-247). */}
                <MenuLink href={`/coach/${wid}/athletes/${aid}/creer-programme`} icon="calendar">Nouveau programme</MenuLink>
                <MenuLink href={`/coach/${wid}/library/import?mode=programme&eleve=${aid}&semaine=${monday}`} icon="upload">Importer un programme</MenuLink>
                <hr className={s.menuRule} />
                <MenuItem icon="info" onClick={go(() => open('tips'))}>Gestes et repères</MenuItem>
              </>
            );
          }}
        </Popover>
      </div>
      {copy.error ? <Text size="sm" tone="danger" role="alert">{errText(copy.error)}</Text> : null}
      {done ? <div className={s.menuPanel}><Banner tone="success" title={done.title} action={done.href ? <Link href={done.href}>Vérifier</Link> : undefined}>{done.note}</Banner></div> : null}

      {panel ? (
        <Card pad={5} as="section" aria-labelledby="week-tool" className={s.menuPanel}>
          <Stack gap={4}>
            <Cluster between gap={2}>
              <Heading level={2} size={4} id="week-tool" tabIndex={-1}>{TITLES[panel]}</Heading>
              <IconButton icon="close" label="Fermer" onClick={close} />
            </Cluster>
            {panel === 'race' ? <RaceForm wid={wid} aid={aid} sport={sport} onAdded={(text) => { close(); setDone({ title: text }); }} /> : null}
            {panel === 'adapt' && adapt ? <WeekAdapt wid={wid} aid={aid} monday={monday} first={first} proposals={adapt.proposals} seen={adapt.seen} /> : null}
            {panel === 'tips' ? (
              <ul className={s.panelList}>
                <li><Text size="sm"><strong>Déplacer</strong> · glisse la séance sur un autre jour (au doigt : appuie un instant dessus).</Text></li>
                <li><Text size="sm"><strong>Copier</strong> · glisse avec Option (Alt), ou ⌘C puis ⌘V. ⌘Z (Ctrl+Z) annule le dernier geste.</Text></li>
                <li><Text size="sm"><strong>Brouillon</strong> · invisible pour {first}. <strong>Modifiée</strong> · {first} lit encore l’ancienne version. <strong>Vue</strong> · {first} l’a ouverte.</Text></li>
              </ul>
            ) : null}
            {panel === 'apply' ? (templates.length ? (
              <>
                <Field id="wt-choice" label="Semaine type">
                  <Select id="wt-choice" value={chosen} onChange={(e) => setChosen(e.target.value)}>
                    {templates.map((t) => <option key={t.id} value={t.id}>{t.title} · {t.weeks > 1 ? `${t.weeks} semaines, ` : ''}{plural(t.days.length, 'séance')}</option>)}
                  </Select>
                </Field>
                {tpl ? <ul className={s.panelList}>{tpl.days.map((d, i) => <li key={i}><Text size="sm">{templateDayLabel(d.offset, tpl.weeks > 1)} · {d.title}</Text></li>)}</ul> : null}
                {tpl && tpl.weeks > 1 ? <Text size="sm" muted>Sur {tpl.weeks} semaines, jusqu’au {formatShortDate(addDays(monday, tpl.weeks * 7 - 1))}.</Text> : null}
                {errText(apply.error) ? <Text size="sm" tone="danger" role="alert">{errText(apply.error)}</Text> : null}
                <Cluster gap={2}><Button variant="primary" loading={apply.pending} disabled={!chosen} onClick={() => void doApply()}>Ajouter {plural(tpl?.days.length ?? 0, 'brouillon')}</Button></Cluster>
              </>
            ) : <Text muted>Aucune semaine type pour l’instant. Prépare une semaine, puis « Enregistrer comme semaine type ».</Text>) : null}
            {panel === 'save' ? (
              <>
                <Field id="wt-title" label="Nom de la semaine type">
                  <Input id="wt-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
                </Field>
                <Field id="wt-weeks" label="Semaines à garder" hint="Sans élève ni date : réutilisable pour n’importe qui.">
                  <Select id="wt-weeks" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
                    {Array.from({ length: WEEK_TEMPLATE_MAX_WEEKS }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === 1 ? 'Cette semaine seulement' : `${n} semaines (jusqu’au ${formatShortDate(addDays(monday, n * 7 - 1))})`}</option>)}
                  </Select>
                </Field>
                {errText(save.error) ? <Text size="sm" tone="danger" role="alert">{errText(save.error)}</Text> : null}
                <Cluster gap={2}><Button variant="primary" loading={save.pending} disabled={!title.trim()} onClick={() => void doSave()}>Enregistrer</Button></Cluster>
              </>
            ) : null}
          </Stack>
        </Card>
      ) : null}
    </>
  );
}
