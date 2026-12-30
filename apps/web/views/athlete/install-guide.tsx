'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { chromeLink, currentInstallEnv, type InstallEnv } from '@/components/install-env';
import { Button, Cluster, Eyebrow, Heading, Icon, LinkButton, Stack, Text } from '@/design';
import s from './install-guide.module.css';

type Guide = Exclude<InstallEnv, 'installed'>;
type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const DONE = 'coachos_install:done';
const LATER = 'coachos_install:later';
const LATER_MS = 3 * 24 * 3600 * 1000;
const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* stockage indisponible */ } },
};

// L’invitation d’installation d’Android arrive parfois avant que la carte soit affichée : on la garde.
let deferred: PromptEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as PromptEvent; });
}

/** Petites touches dessinées comme à l’écran, pour reconnaître le bon bouton. */
const ICONS = {
  share: <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5v10M6.5 6 10 2.5 13.5 6" /><path d="M7 8.5H5.5A1.5 1.5 0 0 0 4 10v6a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 16 16v-6a1.5 1.5 0 0 0-1.5-1.5H13" /></svg>,
  add: <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="14" height="14" rx="3" /><path d="M10 6.5v7M6.5 10h7" /></svg>,
  dotsH: <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4.5" cy="10" r="1.6" /><circle cx="10" cy="10" r="1.6" /><circle cx="15.5" cy="10" r="1.6" /></svg>,
  dotsV: <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="4.5" r="1.6" /><circle cx="10" cy="10" r="1.6" /><circle cx="10" cy="15.5" r="1.6" /></svg>,
  // D-222 : bouton rond « ··· » de Safari 26 (barre compacte, à droite de l’adresse).
  more: <svg viewBox="0 0 20 20" aria-hidden="true"><circle className="ring" cx="10" cy="10" r="8.2" /><circle cx="6.4" cy="10" r="1.3" /><circle cx="10" cy="10" r="1.3" /><circle cx="13.6" cy="10" r="1.3" /></svg>,
};
function Key({ icon, label }: { icon: keyof typeof ICONS; label: string }) {
  return <span className={s.key} role="img" aria-label={label}>{ICONS[icon]}</span>;
}

/**
 * D-222 : depuis iOS 26, Safari range « Partager » derrière le bouton rond « ··· », à droite de la barre d’adresse.
 * Avant, « Partager » était dans la barre du bas. On devine la version (Safari garde « Version/26 » dans son identité)
 * et l’élève corrige d’un toucher en choisissant le dessin qui ressemble à son écran.
 */
type SafariBar = 'compact' | 'classic';
export function guessSafariBar(ua: string): SafariBar {
  const v = /Version\/(\d+)/.exec(ua);
  return v && Number(v[1]) < 26 ? 'classic' : 'compact';
}
/** Petit dessin de la barre du bas de Safari, le bouton à toucher entouré. */
function BarPicture({ bar }: { bar: SafariBar }) {
  return bar === 'compact' ? (
    <svg className={s.bar} viewBox="0 0 150 34" aria-hidden="true">
      <circle className={s.barBtn} cx="17" cy="17" r="12" /><path className={s.barGlyph} d="M19 12l-5 5 5 5" />
      <rect className={s.barBtn} x="34" y="5" width="82" height="24" rx="12" /><rect className={s.barText} x="50" y="15" width="50" height="4" rx="2" />
      <circle className={s.barBtn} cx="133" cy="17" r="12" />
      <circle className={s.barDot} cx="128.5" cy="17" r="1.5" /><circle className={s.barDot} cx="133" cy="17" r="1.5" /><circle className={s.barDot} cx="137.5" cy="17" r="1.5" />
      <circle className={s.barHit} cx="133" cy="17" r="15.5" />
    </svg>
  ) : (
    <svg className={s.bar} viewBox="0 0 150 34" aria-hidden="true">
      <rect className={s.barBtn} x="2" y="3" width="146" height="28" rx="8" />
      <path className={s.barGlyph} d="M17 12l-5 5 5 5M41 12l5 5-5 5" />
      <path className={s.barGlyph} d="M75 9v11M71.5 12.5 75 9l3.5 3.5M72 15.5h-2a1.2 1.2 0 0 0-1.2 1.2v7a1.2 1.2 0 0 0 1.2 1.2h10a1.2 1.2 0 0 0 1.2-1.2v-7a1.2 1.2 0 0 0-1.2-1.2h-2" />
      <path className={s.barGlyph} d="M101 11.5c3-1.5 6-1.5 8 0v12c-2-1.5-5-1.5-8 0zM109 11.5c2-1.5 5-1.5 8 0v12c-3-1.5-6-1.5-8 0z" />
      <rect className={s.barGlyph} x="128" y="11" width="10" height="10" rx="2" /><path className={s.barGlyph} d="M131 9h8.5a1.5 1.5 0 0 1 1.5 1.5V19" />
      <circle className={s.barHit} cx="75" cy="17" r="13.5" />
    </svg>
  );
}
const B = ({ children }: { children: ReactNode }) => <strong className={s.ui}>{children}</strong>;

const OPEN_ICON = <>Reviens sur l’écran d’accueil de ton téléphone et touche la nouvelle icône <B>CoachOS</B>. Si on te le demande, connecte-toi une fois avec ton adresse e-mail et ton mot de passe. C’est tout !</>;

const GUIDES: Record<Guide, { label: string; steps: ReactNode[] }> = {
  'ios-safari': {
    label: 'iPhone ou iPad, avec Safari',
    steps: [
      <>Touche le bouton <B>Partager</B> <Key icon="share" label="Partager" /> au milieu de la barre du bas de Safari (sur iPad : en haut à droite).</>,
      <>Dans le menu qui s’ouvre, fais défiler vers le bas et touche <B>Sur l’écran d’accueil</B> <Key icon="add" label="Ajouter" /> (selon ton iPhone : <B>Ajouter à l’écran d’accueil</B>).</>,
      <>Si « Ouvrir en tant qu’app web » est proposé, laisse-le activé. Touche <B>Ajouter</B> en haut à droite.</>,
      OPEN_ICON,
    ],
  },
  'ios-other': {
    label: 'iPhone ou iPad, avec Chrome ou un autre navigateur',
    steps: [
      <>Touche le bouton <B>Partager</B> <Key icon="share" label="Partager" /> dans la barre d’adresse, en haut à droite. Tu ne le trouves pas ? Touche <Key icon="dotsH" label="Plus" /> puis <B>Partager</B>.</>,
      <>Touche <B>Ajouter à l’écran d’accueil</B> <Key icon="add" label="Ajouter" /> (ou <B>Sur l’écran d’accueil</B>), puis <B>Ajouter</B>.</>,
      OPEN_ICON,
    ],
  },
  'in-app': {
    label: 'Lien ouvert dans WhatsApp, Instagram, Messenger…',
    steps: [
      <>Tu es dans le navigateur d’une application, qui ne sait pas installer CoachOS. Il faut d’abord ouvrir la page dans ton vrai navigateur.</>,
      <>Touche <Key icon="dotsH" label="Plus" /> ou <Key icon="dotsV" label="Menu" /> (en haut ou en bas à droite), puis <B>Ouvrir dans Safari</B> sur iPhone, ou <B>Ouvrir dans Chrome</B> sur Android.</>,
      <>Pas de bouton ? Copie l’adresse avec le bouton ci-dessous, ouvre Safari ou Chrome et colle-la dans la barre d’adresse.</>,
      <>Connecte-toi : ce guide t’attend sur « Aujourd’hui », avec les étapes pour ton téléphone.</>,
    ],
  },
  android: {
    label: 'Android, avec Chrome',
    steps: [
      <>Touche <Key icon="dotsV" label="Menu" /> en haut à droite de Chrome.</>,
      <>Touche <B>Installer l’application</B> ou <B>Ajouter à l’écran d’accueil</B>.</>,
      <>Confirme avec <B>Installer</B> (ou <B>Ajouter</B>).</>,
      <>Ouvre CoachOS depuis sa nouvelle icône, sur ton écran d’accueil ou dans la liste de tes applications. Si on te le demande, connecte-toi une fois.</>,
    ],
  },
  'android-samsung': {
    label: 'Samsung, avec Samsung Internet',
    steps: [
      <>Sur Samsung, l’installation passe par Chrome : touche <B>Ouvrir dans Chrome</B> (ou copie l’adresse ci-dessous et colle-la dans Chrome), puis connecte-toi.</>,
      <>Dans Chrome, touche <Key icon="dotsV" label="Menu" /> en haut à droite, puis <B>Installer l’application</B> ou <B>Ajouter à l’écran d’accueil</B>.</>,
      <>Confirme avec <B>Installer</B> (ou <B>Ajouter</B>), puis ouvre CoachOS depuis sa nouvelle icône.</>,
      <>Tu as vu « Appli non sécurisée bloquée » ? Touche <B>OK</B> : ce message vient de l’installation par Samsung Internet. Rien n’est abîmé, ton compte et tes séances sont intacts.</>,
    ],
  },
  desktop: {
    label: 'Ordinateur',
    steps: [
      <>CoachOS est faite pour ton téléphone : tu y trouves ta séance du jour et tu y donnes ton retour en deux touches.</>,
      <>Sur ton téléphone, ouvre l’adresse ci-dessous (envoie-la-toi par message ou par e-mail avec le bouton « Copier l’adresse »).</>,
      <>Connecte-toi avec ton adresse e-mail et ton mot de passe : ce guide t’attend sur « Aujourd’hui », avec les étapes pour ton téléphone.</>,
    ],
  },
};
/** Bilan produit : sur ordinateur, le coach lit des étapes qui parlent de son travail, pas de « ta séance du jour ». */
const COACH_DESKTOP: ReactNode[] = [
  <>CoachOS se garde aussi sur ton téléphone : séances, retours et messages te suivent où que tu sois.</>,
  <>Sur ton téléphone, ouvre l’adresse ci-dessous (envoie-la-toi par message ou par e-mail avec le bouton « Copier l’adresse »).</>,
  <>Connecte-toi avec ton adresse e-mail et ton mot de passe, puis ouvre « Mon compte » : ce guide t’y attend, avec les étapes pour ton téléphone.</>,
];
/** D-222 : Safari 26 et suivants (barre compacte par défaut). */
const IOS_SAFARI_COMPACT: ReactNode[] = [
  <>Touche le bouton rond <Key icon="more" label="Plus" /> à droite de la barre d’adresse, en bas de l’écran (sur iPad : en haut à droite).</>,
  <>Dans le menu, touche <B>Partager</B> <Key icon="share" label="Partager" />.</>,
  <>Fais défiler vers le bas et touche <B>Sur l’écran d’accueil</B> <Key icon="add" label="Ajouter" /> (selon ton iPhone : <B>Ajouter à l’écran d’accueil</B>).</>,
  <>Laisse « Ouvrir en tant qu’app web » activé, puis touche <B>Ajouter</B> en haut à droite.</>,
  OPEN_ICON,
];
const BAR_LABEL: Record<SafariBar, string> = { compact: 'Un bouton ··· à droite de l’adresse', classic: 'Une barre d’icônes sous l’adresse' };

const ORDER: Guide[] = ['ios-safari', 'ios-other', 'android', 'android-samsung', 'in-app', 'desktop'];

/**
 * D-171 : installer CoachOS sur l’écran d’accueil, pas à pas, avec les étapes de l’appareil reconnu.
 * « today » : carte d’Aujourd’hui (C’est fait / Plus tard) ; « profile » : toujours disponible dans le Profil.
 */
export function InstallGuide({ variant, audience = 'athlete' }: { variant: 'today' | 'profile'; audience?: 'athlete' | 'coach' }) {
  const [env, setEnv] = useState<InstallEnv | null>(null);
  const [guide, setGuide] = useState<Guide>('desktop');
  const [hidden, setHidden] = useState(true);
  const [canPrompt, setCanPrompt] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState('');
  const [bar, setBar] = useState<SafariBar>('compact');
  // Sur Aujourd’hui, une ligne ; un toucher ouvre les étapes (30 déc. 2026 : la séance passe avant l’installation).
  const [collapsed, setCollapsed] = useState(variant === 'today');

  useEffect(() => {
    const e = currentInstallEnv();
    setEnv(e);
    if (e !== 'installed') setGuide(e);
    setUrl(`${window.location.origin}/login`);
    setBar(guessSafariBar(navigator.userAgent));
    const later = Number(store.get(LATER) ?? 0);
    setHidden(variant === 'today' && (e === 'installed' || store.get(DONE) === '1' || Date.now() - later < LATER_MS));
    setCanPrompt(Boolean(deferred));
    const onPrompt = () => setCanPrompt(true);
    const onInstalled = () => {
      if (e === 'android-samsung') return; // Play Protect bloque souvent cette installation : ne jamais annoncer « installée »
      setJustInstalled(true);
      store.set(DONE, '1');
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, [variant]);

  if (env === null || (variant === 'today' && hidden && !justInstalled)) return null;

  const id = `install-${variant}`;
  if (env === 'installed' || justInstalled) {
    if (variant === 'today' && !justInstalled) return null;
    return (
      <section className={s.card} aria-labelledby={id} data-tour={variant === 'today' ? 'install' : undefined}>
        <Stack gap={1}>
          <Heading level={2} size={4} id={id}>CoachOS est installée</Heading>
          <Text muted>{justInstalled ? 'L’icône CoachOS est sur ton écran d’accueil : à partir de maintenant, ouvre-la de là.' : 'Tu l’utilises depuis son icône sur l’écran d’accueil. Rien d’autre à faire.'}</Text>
        </Stack>
      </section>
    );
  }

  async function promptInstall() {
    const e = deferred;
    if (!e) return;
    await e.prompt();
    const { outcome } = await e.userChoice;
    deferred = null;
    setCanPrompt(false);
    if (outcome === 'accepted') { setJustInstalled(true); store.set(DONE, '1'); }
  }
  async function copyUrl() {
    try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { /* copie refusée : l’adresse reste affichée */ }
  }
  const close = (key: string, value: string) => { store.set(key, value); setHidden(true); };
  const g = audience === 'coach' && guide === 'desktop' ? { ...GUIDES.desktop, steps: COACH_DESKTOP }
    : guide === 'ios-safari' && bar === 'compact' ? { ...GUIDES['ios-safari'], steps: IOS_SAFARI_COMPACT } : GUIDES[guide];
  const oneTap = canPrompt && env !== 'android-samsung' && (guide === 'android' || guide === 'desktop');
  const showUrl = guide === 'desktop' || guide === 'in-app' || guide === 'ios-other' || guide === 'android-samsung';

  if (collapsed) {
    return (
      <section className={s.fold} aria-labelledby={id} data-tour="install">
        <h2 id={id}>Installe CoachOS sur ton téléphone</h2>
        <span className={s.foldMeta}>1 min</span>
        <Icon name="chevronDown" size={18} />
        <button type="button" className={s.foldHit} aria-expanded={false} aria-label="Voir les étapes" onClick={() => setCollapsed(false)} />
      </section>
    );
  }

  return (
    <section className={s.card} aria-labelledby={id} data-tour={variant === 'today' ? 'install' : undefined}>
      <Stack gap={4}>
        <Stack gap={1}>
          {variant === 'today' ? <Eyebrow tone="coach">À faire une fois · 1 minute</Eyebrow> : null}
          <Heading level={2} size={variant === 'today' ? 3 : 4} id={id}>Installe CoachOS sur ton téléphone</Heading>
          <Text muted>Tu l’ouvriras d’un toucher depuis ton écran d’accueil, en plein écran, comme une application.</Text>
        </Stack>

        <div className={s.device}>
          <label htmlFor={`${id}-device`}>Étapes pour</label>
          <select id={`${id}-device`} className={s.select} value={guide} onChange={(e) => setGuide(e.target.value as Guide)}>
            {ORDER.map((k) => <option key={k} value={k}>{GUIDES[k].label}</option>)}
          </select>
        </div>

        {guide === 'ios-safari' ? (
          <fieldset className={s.bars}>
            <legend>En bas de ton Safari, tu vois :</legend>
            {(['compact', 'classic'] as const).map((b) => (
              <label key={b} className={s.barChoice}>
                <input type="radio" name={`${id}-bar`} value={b} checked={bar === b} onChange={() => setBar(b)} />
                <BarPicture bar={b} />
                <span>{BAR_LABEL[b]}</span>
              </label>
            ))}
          </fieldset>
        ) : null}

        {oneTap ? (
          <Stack gap={2}>
            <Button variant="coach" size="lg" icon="download" onClick={() => void promptInstall()}>Installer CoachOS</Button>
            <Text size="sm" muted>Puis touche <B>Installer</B> dans la fenêtre qui s’ouvre. Si rien ne s’ouvre, suis les étapes ci-dessous.</Text>
          </Stack>
        ) : null}

        {guide === 'android-samsung' && env === 'android-samsung' && url ? (
          <Cluster><LinkButton href={chromeLink(url)} variant="coach" size="lg" iconRight="chevronRight">Ouvrir dans Chrome</LinkButton></Cluster>
        ) : null}

        <ol className={s.steps} aria-label={`Étapes · ${g.label}`}>
          {g.steps.map((step, i) => (
            <li key={`${guide}-${bar}-${i}`}><span className={s.num} aria-hidden="true">{i + 1}</span><span>{step}</span></li>
          ))}
        </ol>

        {showUrl && url ? (
          <div className={s.url}>
            <code>{url.replace(/^https?:\/\//, '')}</code>
            <Button size="sm" icon={copied ? 'check' : 'copy'} onClick={() => void copyUrl()}>{copied ? 'Adresse copiée' : 'Copier l’adresse'}</Button>
          </div>
        ) : null}

        {variant === 'today' ? (
          <Cluster gap={2} align="center">
            <Button variant="secondary" icon="check" onClick={() => close(DONE, '1')}>C’est fait</Button>
            <Button variant="ghost" onClick={() => close(LATER, String(Date.now()))}>Plus tard</Button>
            <Text size="sm" muted>Ce guide reste dans ton Profil.</Text>
          </Cluster>
        ) : null}
      </Stack>
    </section>
  );
}
