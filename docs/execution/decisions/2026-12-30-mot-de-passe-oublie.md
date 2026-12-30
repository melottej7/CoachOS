# « Mot de passe oublié » marche dans n’importe quel navigateur · 2026-12-30

- **Problème.** Un élève reçoit l’e-mail, touche le lien et lit « Ce lien n’est plus valable ». Reproduit en local : le lien par défaut de Supabase exigeait un secret gardé par le navigateur de la demande (PKCE) ; ouvert ailleurs (app installée puis Safari, messagerie), il échouait.
- **Décision.** La demande part sans PKCE. Le lien revient sur `/auth/callback`, puis `/reset-password/lien` lit la session après le « # », l’efface de l’adresse et la confie à `/auth/recover` (même origine, limite `code.ip`, jeton vérifié par Supabase). Le code et `/auth/confirm` restent en place.
- **Messages.** Lien usé, autre navigateur et lien incomplet ont chacun leur phrase, sur la page de demande. La page du nouveau mot de passe affiche l’adresse du compte.
- **Raison.** Sur la formule gratuite, un projet créé après le 3 juin 2026 ne peut pas modifier ses e-mails sans service d’envoi à lui : la correction ne pouvait pas dépendre de notre modèle.
- **Sécurité.** Le lien seul suffit pendant une heure et une seule fois, comme le lien `token_hash` déjà prévu. Limites d’essais inchangées.
- **Vérifié.** Tests, typecheck et construction ; `scripts/scenario-mdp-oublie.mjs`, Supabase local isolé, e-mail par défaut, Chromium puis WebKit, élève à 390 px et coach à 1440 px. **Non vérifié** : en ligne, sur un vrai téléphone ; parcours de bout en bout complets laissés au contrôle GitHub de la PR.
- **Limite.** Une messagerie qui ouvre les liens d’avance use encore le lien. Réexamen avec le nom de domaine : service d’envoi et modèle `supabase/templates/recovery.html` (code à 6 chiffres).

## Pour ETAT.md après la fusion

- Fait et en ligne : « Mot de passe oublié » marche depuis n’importe quel navigateur (décision 2026-12-30-mot-de-passe-oublie).
- En cours et à suivre : rien.
- Pour le fondateur : B2, préciser que sans service d’envoi à nous, Supabase annonce 2 e-mails par heure et seulement vers les adresses de l’équipe du projet ; E, essayer « Mot de passe oublié » avec un compte de test, demande dans l’app et lien dans Safari.
