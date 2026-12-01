import { addDays, FLAG_HORIZON_DAYS, flagChanges, hardDaysBetween, readCarnet, type CycleCarnet, type LocalDate } from '@coachos/domain';
import { mutate, newKey } from '@/components/api-client';

/**
 * D-213 · « Mon cycle » : le carnet vit dans le stockage de ce navigateur, par compte, et n’en sort jamais. Seuls des
 * jours « Pas de grosse séance » partent au serveur, dates seules, quand elle a choisi de prévenir son coach.
 * Chaque espace (coach) a son propre choix de partage.
 */

export interface ShareState {
  on: boolean;
  /** Jours que ce téléphone a signalés d’après le carnet. */
  pushed: LocalDate[];
  /** Jours ajoutés à la main sur ce téléphone : le carnet ne les retire jamais. */
  keep: LocalDate[];
  /** Jours difficiles qu’elle a retirés de la vue de son coach : le carnet ne les remet pas. */
  skip: LocalDate[];
}

export interface CycleDevice { carnet: CycleCarnet | null; share: Record<string, ShareState> }

const key = (userId: string) => `coachos:cycle:${userId}`;
const EMPTY: CycleDevice = { carnet: null, share: {} };
export const emptyShare = (): ShareState => ({ on: false, pushed: [], keep: [], skip: [] });

export function loadDevice(userId: string): CycleDevice {
  try {
    const raw = JSON.parse(localStorage.getItem(key(userId)) ?? 'null') as { carnet?: unknown; share?: Record<string, ShareState> } | null;
    if (!raw) return EMPTY;
    const c = raw.carnet ? readCarnet(raw.carnet) : null;
    return { carnet: c && c.ok ? c.carnet : null, share: raw.share && typeof raw.share === 'object' ? raw.share : {} };
  } catch { return EMPTY; }
}

export function saveDevice(userId: string, device: CycleDevice): boolean {
  try {
    if (!device.carnet && !Object.keys(device.share).length) localStorage.removeItem(key(userId));
    else localStorage.setItem(key(userId), JSON.stringify(device));
    return true;
  } catch { return false; }
}

/** Demande au navigateur de ne pas effacer ce stockage de lui-même (sans effet ailleurs). */
export function askPersistence() {
  try { void navigator.storage?.persist?.(); } catch { /* commodité */ }
}

/** L’app est-elle ouverte depuis l’écran d’accueil ? (Sur iPhone, Safari efface après 7 jours sans visite.) */
export function installed(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch { return false; }
}

const flagsUrl = (wid: string) => `/api/v1/workspaces/${wid}/day-flags`;

/** Envoie des ajouts et retraits ; renvoie les jours signalés à venir, ou null si l’envoi échoue. */
export async function sendFlags(wid: string, add: LocalDate[], remove: LocalDate[]): Promise<LocalDate[] | null> {
  const r = await mutate<{ days: LocalDate[] }>('POST', flagsUrl(wid), { add, remove }, newKey());
  return r.ok ? r.data.days : null;
}

/** Jours difficiles à signaler à venir (aujourd’hui et six semaines), moins ceux qu’elle a retirés. */
export function desiredFlags(carnet: CycleCarnet, share: ShareState, today: LocalDate): LocalDate[] {
  const skip = new Set(share.skip);
  return hardDaysBetween(carnet, today, addDays(today, FLAG_HORIZON_DAYS)).filter((d) => !skip.has(d));
}

/**
 * Accorde les jours signalés au carnet : ajoute les nouveaux jours difficiles, retire ceux qui ne le sont plus (jamais
 * ceux ajoutés à la main). Partage coupé ou carnet effacé : retire tout ce que ce téléphone avait signalé.
 * Aucun appel quand rien ne change. Renvoie les jours signalés à venir quand un envoi a eu lieu.
 */
export async function syncFlags(userId: string, wid: string, today: LocalDate): Promise<LocalDate[] | null> {
  const device = loadDevice(userId);
  const share = device.share[wid];
  if (!share) return null;
  const future = (list: LocalDate[]) => list.filter((d) => d >= today);
  const desired = device.carnet && share.on ? desiredFlags(device.carnet, share, today) : [];
  const { add, remove } = flagChanges(desired, future(share.pushed), share.keep);
  const tidy: ShareState = { ...share, pushed: desired, keep: future(share.keep), skip: future(share.skip) };
  if (!add.length && !remove.length) {
    if (JSON.stringify(tidy) !== JSON.stringify(share)) saveDevice(userId, { ...device, share: { ...device.share, [wid]: tidy } });
    return null;
  }
  const days = await sendFlags(wid, add, remove);
  if (!days) return null;
  const fresh = loadDevice(userId);
  const next = { ...fresh, share: { ...fresh.share, [wid]: tidy } };
  if (!next.carnet && !tidy.on) delete next.share[wid];
  saveDevice(userId, next);
  return days;
}
