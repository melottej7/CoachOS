'use client';

import type { ReactNode, Ref } from 'react';
import { Badge, Eyebrow, Heading, Icon, IconButton, Stack, Text } from '@/design';
import s from './bilan-flow.module.css';

/**
 * Cadre commun des deux parties du bilan (l’essentiel, D-138, et « Pour aller plus loin », décision
 * 2026-12-30-bilan-approfondi) : barre d’avancement, état de l’enregistrement, une question en grand, ses réponses.
 */
export const Q_ID = 'bilan-question';
export type SaveState = 'idle' | 'saving' | 'saved' | 'offline';

export function BilanShell({ topRef, intro, idx, total, onBack, saved, section, title, hint, children, footer }: {
  topRef: Ref<HTMLDivElement>; intro?: ReactNode; idx: number; total: number; onBack: () => void;
  /** null : rien à montrer (coach : le bilan s’enregistre à la fin). */
  saved: SaveState | null;
  section?: string | null; title: string; hint?: ReactNode; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <div className={s.flow}>
      {intro}
      <div className={s.top} ref={topRef}>
        <IconButton icon="chevronLeft" label="Question précédente" variant="secondary" onClick={onBack} disabled={idx === 0} />
        <div className={s.bar} role="progressbar" aria-label="Avancement du bilan" aria-valuemin={1} aria-valuemax={total} aria-valuenow={idx + 1}
          aria-valuetext={`Question ${idx + 1} sur ${total}`}>
          <span style={{ width: `${((idx + 1) / total) * 100}%` }} />
        </div>
        <span className={s.count} aria-hidden="true">{idx + 1} / {total}</span>
      </div>
      {saved === null ? null : (
        <p className={saved === 'offline' ? `${s.saved} ${s.offline}` : s.saved} aria-live="polite">
          {saved === 'saving' ? 'Enregistrement…'
            : saved === 'saved' ? <><Icon name="check" size={14} />Réponses enregistrées</>
              : saved === 'offline' ? <><Icon name="alert" size={14} />Hors ligne : tes réponses restent sur cet écran</>
                : null}
        </p>
      )}
      <Stack gap={2}>
        {section ? <Eyebrow tone="coach">{section}</Eyebrow> : null}
        <Heading level={2} size={2} id={Q_ID} tabIndex={-1} className={s.question}>{title}</Heading>
        {hint ? <Text muted>{hint}</Text> : null}
      </Stack>
      <Stack gap={5}>{children}</Stack>
      {footer}
    </div>
  );
}

/** Récapitulatif : une ligne par question, la ligne entière se touche pour modifier. `missing` : réponse obligatoire absente. */
export function RecapList({ rows, onEdit }: { rows: { key: string; label: string; value: ReactNode; missing?: boolean }[]; onEdit: (key: string) => void }) {
  return (
    <ul className={s.recap}>
      {rows.map((r) => (
        <li key={r.key}>
          <button type="button" className={s.row} onClick={() => onEdit(r.key)}>
            <span className={s.rowText}>
              <span className={s.rowLabel}>{r.label}</span>
              {r.missing ? <span><Badge tone="warning" dot>À répondre</Badge></span> : <span className={s.rowValue}>{r.value}</span>}
            </span>
            <span className={s.rowEdit}><Icon name="edit" size={18} /><span className="ds-visually-hidden">Modifier</span></span>
          </button>
        </li>
      ))}
    </ul>
  );
}
