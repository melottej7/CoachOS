'use client';

import { MenuItem, MenuLink, Popover } from '@/design';
import { usePicking } from './bulk';
import s from './roster.module.css';

/**
 * L’essentiel d’abord (9 déc. 2026) : un seul bouton « Ajouter » en tête de la page Élèves (un élève, plusieurs, le lien
 * d’invitation) et un « ⋯ » pour ce qui sert rarement (cocher plusieurs élèves au téléphone, aide).
 */
export function RosterMenus({ base, owner, many }: { base: string; owner: boolean; many: boolean }) {
  const { picking, setPicking } = usePicking();
  return (
    <div style={{ display: 'flex', gap: 'var(--ds-2)', flex: 'none' }}>
      {owner ? (
        <Popover label="Ajouter" icon="plus" primary>
          {() => (
            <>
              <MenuLink icon="user" href={`${base}/athletes/new`}>Un élève</MenuLink>
              <MenuLink icon="users" href={`${base}/athletes/import`}>Plusieurs élèves</MenuLink>
              <MenuLink icon="send" href={`${base}/athletes#join-link-title`}>Par le lien d’invitation</MenuLink>
            </>
          )}
        </Popover>
      ) : null}
      <Popover label="Plus d’options" icon="more" iconOnly>
        {(close) => (
          <>
            {/* Sur ordinateur, les cases sont toujours là ; au téléphone elles n’arrivent qu’à la demande. */}
            {many ? <span className={s.phoneOnly}><MenuItem icon="check" pressed={picking} onClick={() => { close(); setPicking(!picking); }}>{picking ? 'Masquer les cases' : 'Cocher des élèves'}</MenuItem></span> : null}
            <MenuLink icon="info" href={`${base}/aide/inviter-eleves`}>Aide</MenuLink>
          </>
        )}
      </Popover>
    </div>
  );
}
