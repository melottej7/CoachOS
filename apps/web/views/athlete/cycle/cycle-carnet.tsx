'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  addDays, CYCLE_FLOW_LABELS, CYCLE_FLOWS, CYCLE_LIMITS, CYCLE_SYMPTOM_LABELS, CYCLE_SYMPTOMS, cycleAlert, cycleDayOf, DAY_FLAG_LABEL,
  daysBetween, DEFAULT_CYCLE_SETTINGS, dayOfMonth, FLAG_HORIZON_DAYS, formatLongDate, formatShortDate, formatWeekday, HARD_DAY_LABELS,
  HARD_DAY_OFFSETS, hardDaysBetween, newCarnet, nextPeriod, periodDaysBetween, readCarnet, symptomTrends, TREND_PHASE_LABELS, TREND_PHASES,
  weekStart, type CycleCarnet, type CycleFlow, type CycleSettings, type CycleSymptom, type LocalDate,
} from '@coachos/domain';
import {
  Badge, Banner, Button, Card, Checkbox, ChipChecks, ChipChoice, Cluster, Disclosure, Eyebrow, Field, Heading, Input, Skeleton, Stack, Text,
} from '@/design';
import { cx } from '@/design/cx';
import { askPersistence, emptyShare, installed, loadDevice, saveDevice, syncFlags, type CycleDevice } from './cycle-store';
import { DayFlagsEditor } from './day-flags-editor';
import s from './cycle.module.css';

export interface CycleSession { id: string; title: string; localDate: LocalDate; href: string }

const SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const day = (d: LocalDate) => `${formatWeekday(d)} ${formatShortDate(d)}`;
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;
const hardOptions = HARD_DAY_OFFSETS.map((o) => ({ value: o, label: HARD_DAY_LABELS[o]! }));
const symptomOptions = CYCLE_SYMPTOMS.map((v) => ({ value: v, label: CYCLE_SYMPTOM_LABELS[v] }));
const flowOptions = CYCLE_FLOWS.map((v) => ({ value: v, label: CYCLE_FLOW_LABELS[v] }));

/**
 * D-213 · « Mon cycle » : le carnet de l’élève, gardé sur ce téléphone seulement. Réglage, règles et symptômes notés,
 * prévision prudente, ses jours difficiles à côté de ses séances, ce qui revient chez elle, signal doux vers un médecin.
 * Son coach ne voit que des jours « Pas de grosse séance », et seulement si elle le décide.
 */
export function CycleCarnetView({ wid, userId, today, sessions, flagged, messagesHref, installHref }: {
  wid: string; userId: string; today: LocalDate; sessions: CycleSession[]; flagged: LocalDate[]; messagesHref: string; installHref: string;
}) {
  const router = useRouter();
  const [device, setDevice] = useState<CycleDevice | null>(null);
  const [saved, setSaved] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [standalone, setStandalone] = useState(true);

  useEffect(() => { setDevice(loadDevice(userId)); setStandalone(installed()); }, [userId]);

  /** Enregistre sur ce téléphone, puis accorde les jours signalés au coach si elle a choisi de le prévenir. */
  function commit(next: CycleDevice, message: string | null = null) {
    setSaved(saveDevice(userId, next));
    setDevice(next);
    setNotice(message);
    void syncFlags(userId, wid, today).then((days) => { if (days) router.refresh(); }).catch(() => undefined);
  }

  if (!device) return <Skeleton height={240} radius={12} />;
  if (!device.carnet) {
    return (
      <Stack gap={5}>
        {notice ? <Banner tone="success">{notice}</Banner> : null}
        <Setup today={today} onStart={(c) => { askPersistence(); commit({ ...device, carnet: c }, 'Ton carnet est prêt. Il reste sur ce téléphone.'); }} installHint={!standalone ? installHref : null} />
      </Stack>
    );
  }
  const carnet = device.carnet;
  const share = device.share[wid] ?? emptyShare();
  const setCarnet = (c: CycleCarnet, message: string | null = null) => commit({ ...device, carnet: c }, message);

  return (
    <Stack gap={5}>
      {!saved ? <Banner tone="danger" title="Pas enregistré">Ce navigateur refuse d’enregistrer (navigation privée ?). Ouvre CoachOS normalement pour garder ton carnet.</Banner> : null}
      {notice ? <Banner tone="success">{notice}</Banner> : null}
      <Status carnet={carnet} today={today} onStart={(d) => {
        const last = [...carnet.starts].sort().at(-1);
        if (last && d >= last && daysBetween(last, d) < 10) { setNotice(`Déjà noté : tes règles ont commencé le ${formatShortDate(last)}.`); return; }
        setCarnet({ ...carnet, starts: [...new Set([...carnet.starts, d])].sort() }, `Noté : règles commencées le ${formatShortDate(d)}.`);
      }} />
      <Alert carnet={carnet} today={today} />
      <DayLog carnet={carnet} today={today} onChange={(c) => setCarnet(c)} />
      <Calendar carnet={carnet} today={today} sessions={sessions} flagged={flagged} />
      <HardSessions carnet={carnet} today={today} sessions={sessions} sharing={share.on} messagesHref={messagesHref} />
      <Card as="section" pad={5} aria-labelledby="coach-title">
        <Stack gap={4}>
          <Heading level={2} size={4} id="coach-title">Prévenir mon coach</Heading>
          <Checkbox id="cycle-share" checked={share.on} label="Signaler mes jours difficiles à mon coach"
            hint={`Il voit seulement « ${DAY_FLAG_LABEL} » ces jours-là, sur les six semaines qui viennent, jamais pourquoi. Ton carnet reste sur ce téléphone.`}
            onChange={(on) => commit({ ...device, share: { ...device.share, [wid]: { ...share, on } } }, on ? 'Ton coach verra « Pas de grosse séance » sur tes jours difficiles.' : 'Ton coach ne voit plus tes jours difficiles.')} />
          <Text size="sm" muted>Ce que voit ton coach (tu peux aussi ajouter un jour pour une autre raison : déplacement, examen…) :</Text>
          <DayFlagsEditor key={flagged.join()} wid={wid} userId={userId} today={today} days={flagged} />
        </Stack>
      </Card>
      <Trends carnet={carnet} today={today} />
      <Settings carnet={carnet} onChange={(c) => setCarnet(c, 'Réglages enregistrés.')} />
      <Keep device={device} today={today} installHint={!standalone ? installHref : null}
        onImport={(c) => setCarnet(c, 'Carnet importé.')}
        onErase={() => {
          // Le partage coupé retire d’abord, chez le coach, les jours signalés depuis ce téléphone.
          const next: CycleDevice = { carnet: null, share: device.share[wid] ? { ...device.share, [wid]: { ...share, on: false } } : device.share };
          commit(next, 'Ton carnet est effacé de ce téléphone.');
        }} />
      <Text size="sm" muted>Ni ton coach, ni CoachOS, ni l’IA ne voient ce carnet. Ce n’est ni une méthode de contraception, ni un avis médical.</Text>
    </Stack>
  );
}

// ---------- Premier réglage ----------

function Setup({ today, onStart, installHint }: { today: LocalDate; onStart: (c: CycleCarnet) => void; installHint: string | null }) {
  const [last, setLast] = useState('');
  const [cycle, setCycle] = useState(String(DEFAULT_CYCLE_SETTINGS.cycleLength));
  const [period, setPeriod] = useState(String(DEFAULT_CYCLE_SETTINGS.periodLength));
  const [hormonal, setHormonal] = useState(false);
  const [hard, setHard] = useState<number[]>(DEFAULT_CYCLE_SETTINGS.hardDays);
  const [error, setError] = useState<string | null>(null);
  const settings = parseSettings(cycle, period, hormonal, hard);

  return (
    <Stack gap={5}>
      <Card pad={5} tinted>
        <Stack gap={2}>
          <Heading level={2} size={4}>Ton carnet reste sur ce téléphone</Heading>
          <Text>Ni ton coach, ni CoachOS, ni l’IA ne le voient. Si tu le décides, ton coach verra seulement « {DAY_FLAG_LABEL} » sur tes jours difficiles, sans savoir pourquoi.</Text>
          <Text size="sm" muted>Chaque femme vit son cycle différemment : c’est toi qui choisis tes jours difficiles. Ce n’est ni une méthode de contraception, ni un avis médical.</Text>
        </Stack>
      </Card>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!last || last > today) { setError('Indique le premier jour de tes dernières règles.'); return; }
        if (!settings) { setError(`Un cycle de ${CYCLE_LIMITS.cycle[0]} à ${CYCLE_LIMITS.cycle[1]} jours, des règles de ${CYCLE_LIMITS.period[0]} à ${CYCLE_LIMITS.period[1]} jours.`); return; }
        onStart(newCarnet(last, settings));
      }}>
        <Stack gap={4}>
          <Field id="cycle-last" label="Premier jour de tes dernières règles">
            <Input id="cycle-last" type="date" value={last} max={today} min={addDays(today, -120)} onChange={(e) => setLast(e.target.value)} required />
          </Field>
          <LengthFields cycle={cycle} period={period} setCycle={setCycle} setPeriod={setPeriod} />
          <ChipChecks legend="Tes jours difficiles" hint="Ceux où une grosse séance te coûte, d’après ton expérience. Tu pourras les changer." options={hardOptions} value={hard} onChange={setHard} />
          <Checkbox id="cycle-hormonal" checked={hormonal} onChange={setHormonal} label="Je prends une contraception hormonale (pilule, implant, stérilet hormonal…)"
            hint="Le carnet note alors tes saignements et ton ressenti, sans alerte sur l’absence de règles." />
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <Cluster><Button type="submit" variant="primary" icon="check">Commencer mon carnet</Button></Cluster>
        </Stack>
      </form>
      <ImportButton onImport={onStart} label="Ou reprendre un carnet exporté" />
      {installHint ? <InstallHint href={installHint} /> : null}
    </Stack>
  );
}

function parseSettings(cycle: string, period: string, hormonal: boolean, hardDays: number[]): CycleSettings | null {
  const c = Number(cycle), p = Number(period);
  if (!Number.isInteger(c) || c < CYCLE_LIMITS.cycle[0] || c > CYCLE_LIMITS.cycle[1]) return null;
  if (!Number.isInteger(p) || p < CYCLE_LIMITS.period[0] || p > CYCLE_LIMITS.period[1]) return null;
  return { cycleLength: c, periodLength: p, hormonal, hardDays: [...hardDays].sort((a, b) => a - b) };
}

function LengthFields({ cycle, period, setCycle, setPeriod }: { cycle: string; period: string; setCycle: (v: string) => void; setPeriod: (v: string) => void }) {
  return (
    <div className={s.pair}>
      <Field id="cycle-length" label="Durée de ton cycle (jours)" hint="28 si tu ne sais pas : le carnet apprend de tes cycles.">
        <Input id="cycle-length" type="number" inputMode="numeric" min={CYCLE_LIMITS.cycle[0]} max={CYCLE_LIMITS.cycle[1]} value={cycle} onChange={(e) => setCycle(e.target.value)} hasHint />
      </Field>
      <Field id="period-length" label="Durée de tes règles (jours)">
        <Input id="period-length" type="number" inputMode="numeric" min={CYCLE_LIMITS.period[0]} max={CYCLE_LIMITS.period[1]} value={period} onChange={(e) => setPeriod(e.target.value)} />
      </Field>
    </div>
  );
}

// ---------- Où elle en est ----------

function Status({ carnet, today, onStart }: { carnet: CycleCarnet; today: LocalDate; onStart: (d: LocalDate) => void }) {
  const [other, setOther] = useState(false);
  const [d, setD] = useState(today);
  const n = cycleDayOf(carnet, today);
  const next = nextPeriod(carnet, today);
  const hard = hardDaysBetween(carnet, today, today).length > 0;
  return (
    <Card as="section" pad={5} aria-labelledby="cycle-now">
      <Stack gap={3}>
        <Cluster between gap={2}>
          <Eyebrow tone="coach">{n ? `Jour ${n} de ton cycle` : 'Ton cycle'}</Eyebrow>
          {hard ? <Badge tone="signal" dot>Jour difficile pour toi</Badge> : null}
        </Cluster>
        <Heading level={2} size={3} id="cycle-now">
          {!next ? 'Note le début de tes règles' : next.late > 0 ? `Tes règles ont ${plural(next.late, 'jour')} de retard` : `Prochaines règles vers le ${formatLongDate(next.date).toLowerCase()}`}
        </Heading>
        {next && next.late > 0 ? <Text muted>C’est souvent normal (stress, voyage, fatigue). Note-les quand elles arrivent : la prévision se recale.</Text>
          : next ? <Text muted>Probablement entre le {formatShortDate(next.from)} et le {formatShortDate(next.to)}, d’après {carnet.starts.length > 1 ? 'tes cycles notés' : 'ton réglage'}.</Text> : null}
        <Cluster gap={2}>
          <Button variant="primary" icon="plus" onClick={() => onStart(today)}>Mes règles ont commencé</Button>
          <Button variant="ghost" onClick={() => setOther((v) => !v)} aria-expanded={other}>Un autre jour…</Button>
        </Cluster>
        {other ? (
          <form className={s.addFlag} onSubmit={(e) => { e.preventDefault(); onStart(d); setOther(false); }}>
            <label htmlFor="cycle-start-other"><Text as="span" size="sm" strong>Premier jour des règles</Text></label>
            <Cluster gap={2} nowrap>
              <Input id="cycle-start-other" type="date" value={d} max={today} min={addDays(today, -365)} onChange={(e) => setD(e.target.value)} required />
              <Button type="submit" size="sm" variant="secondary">Noter</Button>
            </Cluster>
          </form>
        ) : null}
      </Stack>
    </Card>
  );
}

function Alert({ carnet, today }: { carnet: CycleCarnet; today: LocalDate }) {
  const a = cycleAlert(carnet, today);
  if (!a) return null;
  return a.kind === 'absent' ? (
    <Banner tone="warning" title={`Tes règles ne sont pas venues depuis ${a.days} jours`}>
      Parles-en à un médecin ou une sage-femme. Une absence de règles a plusieurs causes possibles (grossesse, stress, contraception…). Chez les sportives,
      elle peut aussi venir d’un manque d’énergie : on mange trop peu pour ce qu’on dépense, ce qui fragilise les os à la longue. Ce n’est pas un diagnostic.
    </Banner>
  ) : (
    <Banner tone="warning" title="Tes cycles varient beaucoup">
      Des cycles très irréguliers méritent d’en parler à un médecin ou une sage-femme. Ce n’est pas un diagnostic.
    </Banner>
  );
}

// ---------- Noter sa journée ----------

function DayLog({ carnet, today, onChange }: { carnet: CycleCarnet; today: LocalDate; onChange: (c: CycleCarnet) => void }) {
  const [d, setD] = useState(today);
  const entry = carnet.days[d] ?? { symptoms: [] };
  const write = (next: { flow?: CycleFlow; symptoms: CycleSymptom[] }) => {
    const days = { ...carnet.days };
    if (!next.flow && !next.symptoms.length) delete days[d];
    else days[d] = next.flow ? { flow: next.flow, symptoms: next.symptoms } : { symptoms: next.symptoms };
    onChange({ ...carnet, days });
  };
  return (
    <Card as="section" pad={5} aria-labelledby="cycle-log">
      <Stack gap={4}>
        <Cluster between gap={2} align="end">
          <Heading level={2} size={4} id="cycle-log">{d === today ? 'Noter ma journée' : `Noter le ${day(d)}`}</Heading>
          <Input aria-label="Jour à noter" className={s.dateSmall} type="date" value={d} max={today} min={addDays(today, -365)} onChange={(e) => e.target.value && setD(e.target.value)} />
        </Cluster>
        <ChipChoice legend="Règles" name={`flow-${d}`} options={flowOptions} value={entry.flow ?? null} clearLabel="Pas de règles"
          onChange={(v) => write({ symptoms: entry.symptoms, ...(v ? { flow: v } : {}) })} />
        <ChipChecks legend="Ce que tu ressens" hint="Facultatif. Seulement sur ce téléphone." options={symptomOptions} value={entry.symptoms}
          onChange={(v) => write({ ...(entry.flow ? { flow: entry.flow } : {}), symptoms: v })} />
      </Stack>
    </Card>
  );
}

// ---------- Calendrier ----------

function Calendar({ carnet, today, sessions, flagged }: { carnet: CycleCarnet; today: LocalDate; sessions: CycleSession[]; flagged: LocalDate[] }) {
  const [shift, setShift] = useState(0);
  const first = addDays(weekStart(today), -7 + shift * 28);
  const last = addDays(first, 41);
  const period = useMemo(() => periodDaysBetween(carnet, first, last), [carnet, first, last]);
  const hard = useMemo(() => new Set(hardDaysBetween(carnet, first, last)), [carnet, first, last]);
  const coach = new Set(flagged);
  const byDay = new Map<string, CycleSession[]>();
  for (const x of sessions) byDay.set(x.localDate, [...(byDay.get(x.localDate) ?? []), x]);
  const dates = Array.from({ length: 42 }, (_, k) => addDays(first, k));
  return (
    <Card as="section" pad={5} aria-labelledby="cycle-cal">
      <Stack gap={3}>
        <Cluster between gap={2}>
          <Heading level={2} size={4} id="cycle-cal">Mon calendrier</Heading>
          <Cluster gap={1} nowrap>
            <Button size="sm" variant="ghost" icon="chevronLeft" aria-label="Quatre semaines plus tôt" disabled={shift <= -2} onClick={() => setShift(shift - 1)} />
            <Button size="sm" variant="ghost" onClick={() => setShift(0)} disabled={shift === 0}>Aujourd’hui</Button>
            <Button size="sm" variant="ghost" icon="chevronRight" aria-label="Quatre semaines plus tard" disabled={shift >= 2} onClick={() => setShift(shift + 1)} />
          </Cluster>
        </Cluster>
        <div className={s.grid} aria-hidden="true">
          {SHORT.map((n) => <span key={n} className={s.head}>{n}</span>)}
        </div>
        <ol className={cx(s.grid, s.days)} aria-label={`Du ${formatShortDate(first)} au ${formatShortDate(last)}`}>
          {dates.map((d) => {
            const p = period.get(d), h = hard.has(d), c = coach.has(d), w = byDay.get(d) ?? [];
            const parts = [day(d), p === 'logged' ? 'règles' : p === 'predicted' ? 'règles prévues' : null, h ? 'jour difficile' : null,
              w.length ? plural(w.length, 'séance') : null, c ? 'signalé à ton coach' : null, d === today ? 'aujourd’hui' : null].filter(Boolean).join(', ');
            return (
              <li key={d} className={cx(s.cell, d === today && s.today, p === 'logged' && s.period, p === 'predicted' && s.predicted, h && s.hard, d < today && s.past)}>
                <span className="ds-visually-hidden">{parts}</span>
                <span className={s.num} aria-hidden="true">{dayOfMonth(d)}</span>
                <span className={s.marks} aria-hidden="true">
                  {w.length ? <span className={s.session} /> : null}
                  {c ? <span className={s.coach} /> : null}
                </span>
              </li>
            );
          })}
        </ol>
        <ul className={s.legend}>
          <li><span className={cx(s.key, s.period)} />Règles</li>
          <li><span className={cx(s.key, s.predicted)} />Règles prévues</li>
          <li><span className={cx(s.key, s.hard)} />Jour difficile</li>
          <li><span className={s.session} />Séance</li>
          <li><span className={s.coach} />Signalé à ton coach</li>
        </ul>
      </Stack>
    </Card>
  );
}

// ---------- Ses séances sur ses jours difficiles ----------

function HardSessions({ carnet, today, sessions, sharing, messagesHref }: { carnet: CycleCarnet; today: LocalDate; sessions: CycleSession[]; sharing: boolean; messagesHref: string }) {
  const hard = new Set(hardDaysBetween(carnet, today, addDays(today, FLAG_HORIZON_DAYS)));
  const list = sessions.filter((x) => x.localDate >= today && hard.has(x.localDate));
  return (
    <Card as="section" pad={5} aria-labelledby="cycle-sessions">
      <Stack gap={3}>
        <Heading level={2} size={4} id="cycle-sessions">Mes séances sur mes jours difficiles</Heading>
        {list.length ? (
          <>
            <ul className={s.flagList}>
              {list.map((x) => <li key={x.id}><span><strong>{day(x.localDate)}</strong> · <Link href={x.href}>{x.title}</Link></span></li>)}
            </ul>
            <Text size="sm" muted>
              {sharing ? `Ton coach voit « ${DAY_FLAG_LABEL} » ces jours-là : il peut alléger ou déplacer. ` : 'Ton coach ne le sait pas : coche « Signaler mes jours difficiles » ci-dessous, ou '}
              {sharing ? <>Tu peux aussi <Link href={messagesHref}>lui écrire</Link>.</> : <Link href={messagesHref}>écris-lui</Link>}
            </Text>
          </>
        ) : <Text muted>Aucune séance publiée sur tes jours difficiles dans les six semaines qui viennent.</Text>}
      </Stack>
    </Card>
  );
}

// ---------- Ce qui revient chez elle ----------

function Trends({ carnet, today }: { carnet: CycleCarnet; today: LocalDate }) {
  const list = symptomTrends(carnet, today);
  return (
    <Card as="section" pad={5} aria-labelledby="cycle-trends">
      <Stack gap={3}>
        <Heading level={2} size={4} id="cycle-trends">Ce qui revient chez toi</Heading>
        {list.length ? (
          <ul className={s.trends}>
            {TREND_PHASES.map((ph) => {
              const items = list.filter((t) => t.phase === ph);
              if (!items.length) return null;
              return <li key={ph}><strong>{TREND_PHASE_LABELS[ph]}</strong> : {items.map((t) => `${CYCLE_SYMPTOM_LABELS[t.symptom].toLowerCase()} (${t.count} cycles sur ${t.of})`).join(', ')}.</li>;
            })}
          </ul>
        ) : <Text muted>Note ce que tu ressens pendant deux ou trois cycles : ce qui revient chez toi apparaîtra ici. Ça t’aidera à choisir tes jours difficiles.</Text>}
      </Stack>
    </Card>
  );
}

// ---------- Réglages ----------

function Settings({ carnet, onChange }: { carnet: CycleCarnet; onChange: (c: CycleCarnet) => void }) {
  const [cycle, setCycle] = useState(String(carnet.settings.cycleLength));
  const [period, setPeriod] = useState(String(carnet.settings.periodLength));
  const [hormonal, setHormonal] = useState(carnet.settings.hormonal);
  const [hard, setHard] = useState<number[]>(carnet.settings.hardDays);
  const settings = parseSettings(cycle, period, hormonal, hard);
  const starts = [...carnet.starts].sort().reverse();
  return (
    <Disclosure summary="Réglages du carnet">
      <Stack gap={4}>
        <form onSubmit={(e) => { e.preventDefault(); if (settings) onChange({ ...carnet, settings }); }}>
          <Stack gap={4}>
            <LengthFields cycle={cycle} period={period} setCycle={setCycle} setPeriod={setPeriod} />
            <ChipChecks legend="Mes jours difficiles" options={hardOptions} value={hard} onChange={setHard} />
            <Checkbox id="cycle-hormonal-edit" checked={hormonal} onChange={setHormonal} label="Je prends une contraception hormonale" />
            <Cluster><Button type="submit" variant="secondary" disabled={!settings}>Enregistrer les réglages</Button></Cluster>
          </Stack>
        </form>
        <Stack gap={2}>
          <Text strong>Débuts de règles notés</Text>
          <ul className={s.flagList}>
            {starts.map((d) => (
              <li key={d}>
                <span>{formatLongDate(d)}</span>
                {starts.length > 1 ? <Button size="sm" variant="ghost" icon="close" onClick={() => onChange({ ...carnet, starts: carnet.starts.filter((x) => x !== d) })} aria-label={`Retirer le ${formatShortDate(d)}`}>Retirer</Button> : null}
              </li>
            ))}
          </ul>
        </Stack>
      </Stack>
    </Disclosure>
  );
}

// ---------- Garder son carnet ----------

function Keep({ device, today, installHint, onImport, onErase }: {
  device: CycleDevice; today: LocalDate; installHint: string | null; onImport: (c: CycleCarnet) => void; onErase: () => void;
}) {
  function exportFile() {
    const blob = new Blob([JSON.stringify(device.carnet, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mon-cycle-${today}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <Card as="section" pad={5} aria-labelledby="cycle-keep">
      <Stack gap={3}>
        <Heading level={2} size={4} id="cycle-keep">Mon carnet</Heading>
        <Text size="sm">Il est enregistré seulement sur ce téléphone, dans ce navigateur. Pour changer de téléphone, exporte-le puis importe-le sur le nouveau.</Text>
        {installHint ? <InstallHint href={installHint} /> : null}
        <Cluster gap={2}>
          <Button variant="secondary" icon="download" onClick={exportFile}>Exporter mon carnet</Button>
          <ImportButton label="Importer un carnet" onImport={(c) => { if (window.confirm('Remplacer le carnet de ce téléphone par celui du fichier ?')) onImport(c); }} />
          <Button variant="ghost" icon="trash" onClick={() => {
            if (window.confirm('Effacer ton carnet de ce téléphone ? Les jours signalés à ton coach seront retirés. Exporte-le d’abord si tu veux le garder.')) onErase();
          }}>Effacer mon carnet</Button>
        </Cluster>
      </Stack>
    </Card>
  );
}

function ImportButton({ label, onImport }: { label: string; onImport: (c: CycleCarnet) => void }) {
  const [error, setError] = useState<string | null>(null);
  async function read(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    if (file.size > 2_000_000) { setError('Ce fichier est trop gros pour être un carnet.'); return; }
    try {
      const r = readCarnet(JSON.parse(await file.text()));
      if (r.ok) onImport(r.carnet); else setError(r.error);
    } catch { setError('Ce fichier n’est pas un carnet « Mon cycle » de CoachOS.'); }
  }
  return (
    <>
      <label className={s.fileButton}>
        <input type="file" accept="application/json,.json" onChange={(e) => void read(e)} />
        <span>{label}</span>
      </label>
      {error ? <Banner tone="danger">{error}</Banner> : null}
    </>
  );
}

function InstallHint({ href }: { href: string }) {
  return (
    <Text size="sm" muted>
      Installe CoachOS sur ton écran d’accueil : sur iPhone, Safari peut effacer les données d’un site qu’on n’a pas ouvert depuis 7 jours. <Link href={href}>Comment faire</Link>
    </Text>
  );
}
