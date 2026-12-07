import {
  formatChrono, REF_AGE_LABELS, REF_RUN_DISTANCE_LABELS, REF_RUN_METERS,
  type RefAge, type RefRunDistance,
} from './athlete-profile';
import { formatDuration2, riegel, vmaFromRace } from './performances';

/**
 * D-262 · Repères estimés d’après le bilan : le chrono récent donne une VMA, la FTP déclarée reste la FTP, le 400 m nagé
 * donne une CSS. Ce sont des estimations : le coach les garde d’un geste ou attend le test placé par le programme.
 */
export interface BilanReferenceAnswers {
  refRunDistance?: RefRunDistance | null; refRunSeconds?: number | null; refRunTestM?: number | null;
  refFtpW?: number | null; refSwim400S?: number | null; refAge?: RefAge | null;
}

export interface BilanEstimates {
  vmaKmh: number | null; ftpW: number | null; cssSecPer100: number | null;
  /** Repère de moins d’un an (ou ancienneté non dite) : le programme n’a pas besoin d’un test de départ. */
  fresh: boolean;
  /** « 10 km en 46 min 30 s », « FTP 230 W », « 400 m en 6:40 ». */
  sources: string[];
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** VMA d’après le repère en course : test de 6 minutes (vitesse tenue), course de 5 km au semi, marathon ramené au semi. */
export function vmaFromBilan(a: BilanReferenceAnswers): number | null {
  if (a.refRunDistance === 'test6' && a.refRunTestM) {
    const v = round1((a.refRunTestM / 360) * 3.6);
    return v >= 6 && v <= 30 ? v : null;
  }
  if (!a.refRunDistance || a.refRunDistance === 'test6' || !a.refRunSeconds) return null;
  const m = REF_RUN_METERS[a.refRunDistance];
  if (m > 21_100) return vmaFromRace(REF_RUN_METERS.half, Math.round(riegel(a.refRunSeconds, m, REF_RUN_METERS.half)));
  return vmaFromRace(m, a.refRunSeconds);
}

/** CSS (allure seuil pour 100 m) d’après un 400 m nagé seul : allure du 400 m + 6 % (le 200 m n’est pas demandé). */
export function cssFrom400(seconds: number): number | null {
  const css = Math.round((seconds / 4) * 1.06);
  return css >= 50 && css <= 300 ? css : null;
}

export function bilanEstimates(a: BilanReferenceAnswers): BilanEstimates {
  const vmaKmh = vmaFromBilan(a);
  const ftpW = a.refFtpW ?? null;
  const cssSecPer100 = a.refSwim400S ? cssFrom400(a.refSwim400S) : null;
  const sources: string[] = [];
  if (a.refRunDistance === 'test6' && a.refRunTestM) sources.push(`${REF_RUN_DISTANCE_LABELS.test6} : ${a.refRunTestM} m`);
  else if (a.refRunDistance && a.refRunSeconds) sources.push(`${REF_RUN_DISTANCE_LABELS[a.refRunDistance]} en ${formatChrono(a.refRunSeconds)}`);
  if (ftpW) sources.push(`FTP ${ftpW} W`);
  if (a.refSwim400S) sources.push(`400 m en ${formatDuration2(a.refSwim400S)}`);
  return { vmaKmh, ftpW, cssSecPer100, fresh: sources.length > 0 && a.refAge !== 'gt1y', sources };
}

/** Le repère du bilan en une ligne, avec son ancienneté ; null sans repère. */
export function describeReference(a: BilanReferenceAnswers): string | null {
  const { sources } = bilanEstimates(a);
  if (!sources.length) return null;
  return `${sources.join(' · ')}${a.refAge ? ` (${REF_AGE_LABELS[a.refAge].toLowerCase()})` : ''}`;
}
