'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { dropSubscription, ensureSubscription, keepSubscription, pushRegistration, pushSupport, rememberedPush, saveSubscription, testSubscription, whereToAllow } from '@/components/push-client';
import { Badge, Button, Cluster, Icon, IconButton, Stack, Text } from '@/design';
import s from './push-device.module.css';

// Notifications de cet appareil (D-118) : réglage, invitation à l’ouverture et entretien de l’abonnement (30 déc. 2026).

type State = 'checking' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';
type Outcome = { tone: 'success' | 'neutral' | 'danger'; text: string; hint?: string; repair?: boolean } | null;

/** Activer, essayer, réparer, éteindre : chaque geste finit par une phrase qui dit ce qui s’est vraiment passé. */
function usePushDevice(wid: string, user: string, publicKey: string | null) {
  const [state, setState] = useState<State>('checking');
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState<'enable' | 'test' | 'disable' | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);

  useEffect(() => {
    if (!publicKey) return;
    let alive = true;
    void (async () => {
      const support = pushSupport();
      if (support !== 'ok') { setState(support); return; }
      if (Notification.permission === 'denied') { setState('denied'); return; }
      const reg = await pushRegistration();
      const sub = reg ? await reg.pushManager.getSubscription().catch(() => null) : null;
      const mine = rememberedPush();
      if (alive) setState(Notification.permission === 'granted' && (mine ? mine.user === user : Boolean(sub)) ? 'on' : 'off');
    })();
    return () => { alive = false; };
  }, [publicKey, user]);

  async function check(sub: PushSubscription): Promise<boolean> {
    const t = await testSubscription(wid, sub);
    if (t.result === 'received') { setOutcome({ tone: 'success', text: 'Essai reçu par cet appareil.', hint: `Rien ne s’est affiché ? ${whereToAllow()}.` }); return true; }
    if (t.result === 'hidden') { setOutcome({ tone: 'danger', text: `Cet appareil a reçu l’essai mais bloque l’affichage. ${whereToAllow()}.` }); return true; }
    if (t.result === 'accepted') { setOutcome({ tone: 'neutral', repair: true, text: 'L’essai est parti, mais cet appareil ne l’a pas encore reçu. Vérifie ta connexion et le mode économie d’énergie, ou refais l’abonnement.' }); return true; }
    if (t.result === 'offline') { setOutcome({ tone: 'danger', text: 'L’essai n’a pas pu partir. Vérifie ta connexion, puis touche « Tester ».' }); return true; }
    if (t.result === 'gone') return false;
    if (t.reason === 'NotConfigured') { setOutcome({ tone: 'danger', text: 'CoachOS n’arrive pas à envoyer : une clé de notification est mal réglée sur le serveur. Rien à faire sur ton appareil.' }); return true; }
    const what = t.status ? `a refusé l’envoi (code ${t.status}${t.reason ? `, ${t.reason}` : ''})` : `n’a pas pu être joint par le serveur${t.reason ? ` (${t.reason})` : ''}`;
    setOutcome({ tone: 'danger', repair: true, text: `Le service de notifications de ton appareil ${what}. Refais l’abonnement ; si la phrase revient, envoie-la par « Une idée, un souci ? ».` });
    return true;
  }

  /** `renew` : abonnement neuf même si l’actuel semble bon. Vrai si l’appareil est abonné à la fin. */
  async function enable(renew = false): Promise<boolean> {
    if (!publicKey) return false;
    setOutcome(null); setBusy('enable');
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'denied') { setState('denied'); return false; }
      if (permission !== 'granted') { setOutcome({ tone: 'neutral', text: 'La demande a été fermée sans réponse. Touche à nouveau le bouton, puis « Autoriser ».' }); return false; }
      const reg = await pushRegistration();
      if (!reg) { setOutcome({ tone: 'danger', text: 'CoachOS n’est pas encore prête sur cet appareil. Recharge la page, puis réessaie.' }); return false; }
      for (const fresh of renew ? [true] : [false, true]) {
        let sub: PushSubscription;
        try { sub = await ensureSubscription(reg, publicKey, fresh); }
        catch { setOutcome({ tone: 'danger', text: 'Ton appareil a refusé l’abonnement. Ferme CoachOS complètement, rouvre-la depuis son icône, puis réessaie.' }); return false; }
        const devices = await saveSubscription(wid, user, sub);
        if (devices === null) { setOutcome({ tone: 'danger', text: 'Connexion perdue pendant l’activation. Réessaie.' }); return false; }
        setCount(devices); setState('on');
        if (await check(sub)) return true; // abonnement oublié par le téléphone : on recommence une fois avec un neuf
      }
      setOutcome({ tone: 'danger', text: 'Ton appareil refuse l’abonnement. Ferme CoachOS complètement, rouvre-la depuis son icône, puis réessaie.' });
      return false;
    } catch {
      setOutcome({ tone: 'danger', text: 'L’activation n’a pas abouti. Recharge la page, puis réessaie.' });
      return false;
    } finally { setBusy(null); }
  }

  async function test() {
    setOutcome(null); setBusy('test');
    try {
      const reg = await pushRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub && (await check(sub))) return;
    } catch { /* on refait l’abonnement ci-dessous */ } finally { setBusy(null); }
    await enable(true);
  }

  async function disable() {
    setBusy('disable'); setOutcome(null);
    const done = await dropSubscription(wid).catch(() => false);
    setBusy(null);
    if (done) setState('off'); else setOutcome({ tone: 'danger', text: 'Connexion perdue. Réessaie.' });
  }
  return { state, count, busy, outcome, enable, test, disable };
}

function OutcomeText({ o, onRepair, busy }: { o: Outcome; onRepair?: () => void; busy?: boolean }) {
  if (!o) return null;
  return (
    <Stack gap={1}>
      <Text size="sm" tone={o.tone === 'neutral' ? undefined : o.tone} role={o.tone === 'success' ? 'status' : 'alert'}>{o.text}</Text>
      {o.hint ? <Text size="sm" muted>{o.hint}</Text> : null}
      {o.repair && onRepair ? <Cluster><Button size="sm" loading={busy} onClick={onRepair}>Refaire l’abonnement</Button></Cluster> : null}
    </Stack>
  );
}

export function PushSettings({ wid, user, publicKey, devices, role = 'athlete' }: { wid: string; user: string; publicKey: string | null; devices: number; role?: 'athlete' | 'coach' }) {
  const p = usePushDevice(wid, user, publicKey);
  const count = p.count ?? devices;
  const note = !publicKey ? 'Les notifications sur téléphone ne sont pas bien réglées sur le serveur. Rien à faire sur ton appareil.'
    : p.state === 'checking' ? 'Vérification…'
    : p.state === 'unsupported' ? 'Ce navigateur ne permet pas les notifications. Essaie Chrome, Edge, Firefox ou Safari récent.'
    : p.state === 'ios-install' ? 'Sur iPhone, installe d’abord CoachOS sur l’écran d’accueil (les étapes sont dans ton Profil), puis ouvre-la depuis son icône et reviens ici.'
    : null;
  return (
    <Stack gap={3}>
      <Text size="sm" muted>{role === 'coach' ? 'Nouvel élève, retour, bilan ou message : une alerte courte, jamais le texte.' : 'Séance publiée ou message du coach : une alerte courte, jamais le texte.'}</Text>
      {note ? <Text size="sm">{note}</Text> : p.state === 'denied' ? (
        <Text size="sm">Bloquées sur cet appareil. {whereToAllow()}, puis rouvre CoachOS.</Text>
      ) : p.state === 'on' ? (
        <Cluster between gap={2}>
          <Badge tone="success" dot>Notifications activées{count > 1 ? ` · ${count} appareils` : ''}</Badge>
          <Cluster gap={2}>
            <Button size="sm" icon="bell" loading={p.busy === 'test'} onClick={() => void p.test()}>Tester</Button>
            <Button size="sm" variant="ghost" loading={p.busy === 'disable'} onClick={() => void p.disable()}>Désactiver</Button>
          </Cluster>
        </Cluster>
      ) : (
        <Cluster between gap={2}><Badge tone="neutral">Notifications désactivées</Badge><Button icon="bell" variant={role === 'coach' ? 'primary' : 'coach'} loading={p.busy === 'enable'} onClick={() => void p.enable()}>{p.busy === 'enable' ? 'Activation…' : 'Activer'}</Button></Cluster>
      )}
      <OutcomeText o={p.outcome} busy={p.busy === 'enable'} onRepair={() => void p.enable(true)} />
    </Stack>
  );
}

const LATER = 'coachos:push-plus-tard';
const LATER_MS = 30 * 24 * 3600 * 1000;
const postponed = () => { try { return Date.now() - Number(localStorage.getItem(LATER) ?? 0) < LATER_MS; } catch { return true; } };

/**
 * Entretien silencieux à l’ouverture de l’app, puis, sur l’écran d’accueil seulement, une invitation en un geste tant que
 * les notifications ne sont pas activées sur cet appareil. « Plus tard » la range un mois ; Notifications garde le réglage.
 */
export function PushKeeper({ wid, user, publicKey, home }: { wid: string; user: string; publicKey: string | null; home: string }) {
  const path = usePathname();
  const [invite, setInvite] = useState(false);
  useEffect(() => {
    if (!publicKey || pushSupport() !== 'ok') return;
    let alive = true;
    const seen = `coachos:push-vu:${wid}:${user}`;
    void (async () => {
      let kept = false;
      try { kept = sessionStorage.getItem(seen) === '1'; } catch { /* revérifié à chaque page */ }
      if (!kept && (await keepSubscription(wid, user, publicKey).catch(() => 'failed')) === 'kept') {
        kept = true;
        try { sessionStorage.setItem(seen, '1'); } catch { /* idem */ }
      }
      if (alive) setInvite(!kept && Notification.permission !== 'denied' && rememberedPush()?.user !== user && !postponed());
    })();
    return () => { alive = false; };
  }, [wid, user, publicKey]);
  if (!publicKey || !invite || !path.endsWith(`/${home}`)) return null;
  return <PushInvite wid={wid} user={user} publicKey={publicKey} onClose={() => setInvite(false)} />;
}

function PushInvite({ wid, user, publicKey, onClose }: { wid: string; user: string; publicKey: string; onClose: () => void }) {
  const p = usePushDevice(wid, user, publicKey);
  const later = () => { try { localStorage.setItem(LATER, String(Date.now())); } catch { /* reviendra */ } onClose(); };
  return (
    <aside className={s.invite} aria-label="Notifications sur cet appareil" data-testid="push-invite">
      <span className={s.icon} aria-hidden="true"><Icon name="bell" size={20} /></span>
      <div className={s.text}>
        <Text strong>{p.outcome?.tone === 'success' ? 'Notifications activées' : 'Reçois les alertes ici'}</Text>
        {p.outcome ? <OutcomeText o={p.outcome} busy={p.busy === 'enable'} onRepair={() => void p.enable(true)} />
          : p.state === 'denied' ? <Text size="sm">Bloquées sur cet appareil. {whereToAllow()}.</Text>
          : <Text size="sm" muted>Messages et séances, même appli fermée.</Text>}
      </div>
      {p.outcome || p.state === 'denied' ? null : <Button size="sm" variant="primary" loading={p.busy === 'enable'} onClick={() => void p.enable()}>Activer</Button>}
      <IconButton size="sm" variant="ghost" icon="close" label={p.outcome?.tone === 'success' ? 'Fermer' : 'Plus tard'} onClick={p.outcome?.tone === 'success' ? onClose : later} />
    </aside>
  );
}
