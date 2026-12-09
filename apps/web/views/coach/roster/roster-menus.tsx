'use client';

import { MenuLink, Popover } from '@/design';

/**
 * L’essentiel d’abord (9 déc. 2026) : un seul bouton « Ajouter » en tête de la page Élèves (un élève, plusieurs, le lien
 * d’invitation) et un « ⋯ » pour ce qui sert rarement (aide, affichage compact ou détaillé).
 */
export function RosterMenus({ base, owner, compactHref, detailedHref, dense }:
  { base: string; owner: boolean; compactHref: string; detailedHref: string; dense: boolean }) {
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
        {() => (
          <>
            {dense
              ? <MenuLink icon="list" href={detailedHref}>Affichage détaillé</MenuLink>
              : <MenuLink icon="list" href={compactHref}>Affichage compact</MenuLink>}
            <MenuLink icon="info" href={`${base}/aide/inviter-eleves`}>Aide</MenuLink>
          </>
        )}
      </Popover>
    </div>
  );
}
