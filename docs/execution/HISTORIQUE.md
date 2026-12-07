# Historique d’exécution (archive)

Journal complet des sessions jusqu’au 23 novembre 2026, archivé lors de la remise au propre de ETAT.md (D-120). Les décisions restent dans DECISIONS.md ; l’état courant est dans ETAT.md.

Dernière mise à jour : 2026-11-23 (données personnelles : confidentialité, export, effacement, D-115 ; CoachOS en ligne sur Vercel et Supabase, D-113, D-114 ; régularité dans la liste des élèves, D-043 ; séance de groupe, D-042 ; saisie rapide en texte, D-041 ; graphique de la séance, D-040 ; retour rapide depuis Aujourd’hui, D-039 ; suivi de l’entraînement et onglet Progression, D-037 ; appel de bienvenue, D-038 ; bibliothèque et messages liés aux séances, D-035, D-036 ; rendez-vous depuis la conversation, D-034 ; messagerie, D-033 ; lots G et H : Planning du coach, groupes, fiche élève, tâches et rendez-vous, D-032 ; retours de recette, D-031 ; 7 zones et VMA, D-029 ; constructeur par glisser-déposer et guide CoachOS, D-030 ; visite interactive, D-028).

## Résumé

Tranches **A (publier et lire)** et **B (retour et revue)** démontrables en local sur données fictives. La boucle créer → publier → lire sur téléphone → envoyer un retour → traiter fonctionne de bout en bout pour les deux rôles. Les droits sont vérifiés en base (RLS du SQL de référence) et dans chaque commande.

Tranche **C, étape 1** faite : l’application tourne sur le PostgreSQL de Supabase local avec une connexion réelle (Supabase Auth). **Depuis D-020 (instruction du fondateur), la connexion se fait par adresse et mot de passe** pour le coach comme pour l’athlète ; seul « Mot de passe oublié » envoie encore un e-mail (Mailpit en local). PGlite reste le moteur des tests rapides et le repli sans Docker. Tranche **C, étape 2** faite : un nouveau coach s’inscrit, crée son espace, ajoute un athlète et l’invite par e-mail ; l’athlète ouvre le lien, se connecte avec la bonne adresse et voit sa première séance publiée. Tranche **C, étape 3** faite : premier réglage athlète (X07) et profil (nom de compte, langue, fuseau), athlète présent dans deux espaces (C03-10). Une revue critique a ajouté des tests de concurrence réelle et de contrat, et corrigé le contrat OpenAPI. **La tranche C est terminée côté développement ; sa validation dépend de la recette du fondateur** (`docs/execution/GUIDE_RECETTE.md`).

## Lancer en local

Prérequis : Node ≥ 22.12 (testé avec 24.14.1). L’application et les tests n’exigent ni Docker ni compte externe ; Docker Desktop sert seulement à Supabase local.

```bash
npm install
npm run dev          # http://localhost:3000/demo
npm test             # domaine + boucle et droits sur base en mémoire
npm run typecheck
npm run build
npm run db:reset     # serveur arrêté : recrée .data/pglite
```

Mode Supabase (connexion réelle). Docker Desktop doit être ouvert, baleine immobile :

```bash
npm run supabase:start   # base 54322, API 54321, e-mails de test http://127.0.0.1:54324
npm run supabase:env     # écrit apps/web/.env.local (local uniquement, ignoré par Git)
npm run supabase:seed    # comptes Auth fictifs + données métier
npm run dev              # http://localhost:3000/login
npm run supabase:migrate # applique les nouvelles migrations à Supabase local
npm run test:pg          # boucle/droits + concurrence sur Supabase. Refuse si la base contient d’autres comptes que le jeu fictif (D-019)
npm run supabase:stop
```

Sans `apps/web/.env.local`, l’application repasse en mode PGlite + `/demo`. Après un changement de `supabase/config.toml`, relancer `supabase:stop` puis `supabase:start`, puis redémarrer `npm run dev`.

Comptes fictifs : `marine.roy@`, `camille.laurent@`, `noah.dubois@`, `hugo.petit@`, `lea.moreau@` suivis de `demo.coachos.test`, mot de passe `DEMO_PASSWORD` de `apps/web/server/db/fixtures.ts` (Supabase local uniquement). Les e-mails (invitation, mot de passe oublié) arrivent dans Mailpit (http://127.0.0.1:54324). En développement, `/demo` reste un raccourci sans e-mail ; « Réinitialiser la démo » recharge le jeu fictif sans redémarrer.

Démonstration conseillée : `/demo` → Marine Roy → `+ Ajouter` un jour → enregistrer → « Publier pour Camille » ; puis `/demo` → Camille Laurent (fenêtre étroite ou téléphone) → Aujourd’hui / Programme → séance du jour → « Donner mon retour » ; puis Marine → Retours → « Ouvrir le retour » → « Marquer comme traité ».

## Stories

| Story | État | Preuve |
|---|---|---|
| C01-01 Monorepo TypeScript | Fait (npm workspaces, D-001) | `npm install`, `npm run build`, `npm run typecheck` |
| C01-03 Base locale + jeu à deux espaces | Fait sur PGlite (D-002) | `npm run db:reset` : 2 espaces, 4 athlètes, 6 séances, 1 retour |
| C01-04 Migrations ordonnées | Fait (manifeste `supabase/migrations`, table `supabase_migrations.schema_migrations`) | Base vierge migrée à chaque test |
| C02-03 Créer un espace | Fait : espace + propriétaire dans une transaction | tests + navigateur |
| C02-04 Fuseau d’espace | Fait : zone IANA invalide → erreur de champ | test |
| C02-08 Pas de doublon d’espace | Fait : même clé → même espace, un seul rôle | test |
| C03-01 Fiche athlète | Fait : fiche « invitée » affectée au propriétaire ; coach d’un autre espace et athlète refusés | tests + navigateur |
| C03-02 Inviter par e-mail | Fait : lien à usage unique, 7 jours, jeton et adresse jamais stockés en clair, jeton hors des URL serveur | tests + base Supabase vérifiée |
| C03-03 Accepter | Fait : adresse égale à l’invitation requise, une seule relation, rechargement sans doublon ; création du compte athlète depuis l’invitation (D-020) | tests + navigateur (mobile) |
| C03-04 Révoquer | Fait | test |
| C03-05 Renvoyer | Fait : l’ancien lien échoue, le dernier fonctionne | test |
| C03-09 Premier réglage | Fait : guide d’introduction avec avatar, puis questionnaire en trois étapes (langue, fuseau, sport, niveau, ancienneté, volume, objectif, disponibilités), aucune donnée de santé (D-021) | tests + navigateur |
| C03-10 Deux portefeuilles | Fait : deux contextes indépendants, aucun croisement espace/dossier | tests |
| C04-01 Semaine coach | Fait : 7 dates locales dans le fuseau de l’athlète | test changement d’heure (domain.test.ts) |
| C04-04 Séance simple en brouillon | Fait | test + navigateur |
| C05-01 Publier une séance | Fait, une seule version après double clic | test + navigateur (1 seule requête de publication) |
| C05-03 Modifier sans changer la version lue | Fait (révision immuable, état « Modifiée, non publiée ») | test |
| C06-01 Programme athlète publié seulement | Fait | test + navigateur (brouillon du jeudi absent) |
| C06-02 Déclarer réalisé | Fait | test + navigateur |
| C06-04 RPE 0 à 10 facultatif | Fait | tests domaine |
| C06-06 Révision obsolète rejetée | Fait (409 avec message) | test |
| C06-07 Rejouer après réseau coupé | Fait (même clé, une seule ligne) | test + navigateur (réponse perdue simulée, 2 requêtes, 1 cas) |
| C06-08 Version observée conservée | Fait | test |
| C06-09 Marquer traité une seule fois | Fait (date + audit) | test |
| C09-01 Compter les retours à revoir | Fait (badge Retours) | test + navigateur (2 → 1) |
| C09-04 Raison du signal / source | Fait (« Nouveau retour : … », page d’indisponibilité) | navigateur |
| C09-06 Clore un cas | Fait via markFeedbackReviewed | test |
| C01-08 Secrets hors build client | Vérifié pour la clé service Supabase | recherche dans `.next/static` : 0 fichier |
| C02-01 Inscrire un coach | Fait : `/signup` adresse + mot de passe → création d’espace, profil sans doublon. Adresse non confirmée (D-020) | navigateur |
| C02-02 Finaliser le lien Auth | Fait pour la réinitialisation : lien réutilisé ou expiré → message et nouvelle demande | navigateur |
| C02-05 Quitter la session | Fait : retour navigateur après déconnexion → `/login`, aucune donnée affichée | navigateur |
| C02-07 Nom d’affichage | Fait : `PATCH /me`, rôle inchangé ; nom de compte distinct du nom de dossier choisi par le coach (D-018) | tests + navigateur |
| C02-06 Réponse publique identique | Fait : « Mot de passe oublié » et échec de connexion neutres. Exception assumée : l’inscription signale une adresse déjà inscrite (D-020) | navigateur |
| C02-09 Redirections | Fait : `next` externe ou ambigu écarté | tests domaine |
| Autres C01 (CI, Sentry, page d’état, restauration) | Non commencés | — |

## Preuves obtenues (session 1)

Commandes exécutées et résultat :

- `npx vitest run` : 2 fichiers, **26 tests passés** (domaine ; boucle et droits avec coach A, coach B, athlète affecté, athlète tiers).
- `npm run typecheck` : OK. `npm run build` (Next 16.4.6) : OK, toutes les routes privées dynamiques (ƒ).
- `npm audit` : 1 avis faible restant (esbuild, D-012).
- `curl` sur `POST /api/v1/.../workouts` : sans Origin → 403, Origin tierce → 403, sans Idempotency-Key → 400, champs invalides → 422 avec `fields[]` par chemin.

Parcours dans le navigateur intégré (thème sombre système) :

- Coach, 800 à 1024 px : semaine de Camille avec Brouillon / Publiée distincts ; création « Fartlek nature » au 18 nov. → page séance « Brouillon · invisible pour Camille » → double clic sur Publier → une seule requête, état « Publiée ».
- Athlète, 375 × 812 (mobile émulé) : Aujourd’hui affiche la séance du jour en une action ; Programme liste le Fartlek publié et **pas** le brouillon du jeudi ; barre de navigation basse.
- Retour : Réalisée + effort 6 + commentaire ; première réponse perdue volontairement (fetch patché) → bandeau « Connexion interrompue, saisie conservée » → « Renvoyer » → confirmation. Journal serveur : 2 requêtes `feedback` OK (6 ms pour la reprise), la file coach montre **un** cas.
- Revue : file triée, détail Prévu (version 1 vue par Camille) / Déclaré, « Marquer comme traité » → « Traité le … », badge 2 → 1, « Retour suivant » proposé.
- Isolation : Hugo (espace B) sur une URL de l’espace A → 404 uniforme (coach et athlète), et `createWorkout` par fetch → 404 `RESOURCE_NOT_VISIBLE`.

Tranche C, étape 1 (même session, Supabase local) :

- `npx supabase start` : migration `20261117000000_coachos.sql` appliquée sur PostgreSQL 17 ; 44 tables publiques, 0 sans RLS, 27 politiques, 7 fonctions `private`.
- `npm run supabase:seed` : 5 comptes Auth (UUID fixes via l’API d’administration), 4 athlètes, 6 séances, 1 retour.
- `npm test` : **28 tests passés** (PGlite). `npm run test:pg` : **16 tests boucle/droits passés sur le PostgreSQL de Supabase**.
- `npm run typecheck`, `npm run build` : OK (proxy de session actif, routes privées dynamiques). Clé service absente de `.next/static`.
- Navigateur, coach : `/login` → adresse de Marine → « Vérifie ta boîte » → lien lu dans Mailpit → planning de Marine (données Supabase) → publication de « Montées régulières » OK → « Se déconnecter » → `/coach/…/review` redirige vers `/login?next=…` → réutilisation du même lien → « Ce lien n’est plus valable ».
- Navigateur, athlète 375 px : `/athlete/…/today` sans session → `/login?next=…` → e-mail **en français** « Ton lien de connexion CoachOS » → lien → arrivée directe sur Aujourd’hui ; Programme montre la séance publiée par Marine.

Tranche C, étape 2 (même session) :

- `npm test` : **37 tests passés** (dont 9 sur espace, fiche, invitation, acceptation, révocation, expiration, échec d’envoi). `npm run test:pg` : 16 passés. Typecheck et build OK.
- Navigateur, sur Supabase local : nouvelle adresse `nina.durand@…` → lien → « Aucun espace » → « Créer un espace coach » → « Nina Run Club » → ajout de « Zoé Martin » avec son adresse → « Invitation envoyée, valable jusqu’au 24 novembre » → séance « Premier footing » créée et publiée avant l’arrivée de Zoé → déconnexion.
- Athlète, 375 px : lien d’invitation (e-mail « Invitation à rejoindre Nina Run Club ») → jeton retiré de la barre d’adresse → connexion par lien avec l’adresse de Zoé → retour sur `/invite` → « Rejoindre l’espace » → Aujourd’hui avec « Bienvenue dans Nina Run Club » et la séance publiée. Jeton effacé du navigateur après usage.
- Base Supabase : 1 invitation, 0 adresse et 0 jeton en clair ; Zoé `active` et reliée ; audit `workspace.create, athlete.create, invitation.issue, workout.create, workout.publish, invitation.accept`.

Revue critique et tranche C, étape 3 (même session) :

- Concurrence réelle sur PostgreSQL (`concurrency.test.ts`) : 5 envois simultanés avec la même clé → 1 retour, réponses identiques (une fausse alerte : `jsonb` réordonne les clés) ; 2 premiers envois depuis deux appareils → 1 succès + 1 conflit 409 ; 2 publications simultanées → 1 seule version publiée. Garde-fou ajouté : une violation d’unicité 23505 devient un 409 lisible.
- Contrat : 51 bornes corrigées dans `contracts/openapi.json` (D-007) ; `contract.test.ts` valide les réponses réelles et les erreurs de 10 routes contre le contrat. Preuve de sensibilité : le même test échoue sur l’ancien contrat (RPE 0 et 35 min refusés).
- Navigateur : déconnexion puis retour → `/login?next=…`, aucune donnée. Profil athlète 375 px avec barre à trois onglets ; enregistrement → Aujourd’hui ; incohérence trouvée et corrigée (le coach voit le nom de dossier, pas le nom de compte).
- Totaux : `npm test` **46 passés** (+3 réservés à PostgreSQL) ; `npm run test:pg` **19 passés** ; typecheck et build OK.

Connexion par mot de passe (D-020, même session) :

- `npm test` : **50 passés** (+3 réservés à PostgreSQL), dont `register.test.ts` : mauvaise adresse, mot de passe court, lien consommé, adresse déjà inscrite, lien expiré → aucun compte créé ; bonne adresse → un compte, un profil, une relation. `npm run test:pg` : 19 passés. Typecheck et build OK.
- Navigateur sur Supabase local : `/signup` Paul → `/coach/new` avec le nom prérempli → espace → invitation d’Emma → déconnexion. Emma (375 px) : lien d’invitation → formulaire « Créer mon compte et rejoindre » → mauvaise adresse refusée sur le champ (0 compte créé, vérifié en base) → bonne adresse → « Bienvenue ! » dans l’espace de Paul, jeton effacé → déconnexion → mauvais mot de passe : « Adresse e-mail ou mot de passe incorrect », destination conservée → bon mot de passe → Aujourd’hui. Paul : « Mot de passe oublié » → e-mail « Réinitialiser ton mot de passe CoachOS » → nouveau mot de passe → « Mot de passe modifié ».
- Comptes de test supprimés ensuite ; jeu fictif rechargé (5 comptes).

Retour de recette du fondateur (même session, D-021) :

- Recette du fondateur : parcours jugé « fluide et bien pensé » ; demandes : guide d’introduction avec avatar, présentation et questionnaire de profil pour l’athlète.
- `npm test` : **55 passés** (+3 réservés à PostgreSQL), dont `athlete-profile.test.ts` (lecture coach affecté seulement, écriture athlète seulement, champ « injuries » refusé) et le contrat de `PUT athlete-profile`. `npm run test:pg` : 19 passés. Typecheck et build OK. Migration appliquée à Supabase local (RLS active, 1 politique).
- Navigateur, 375 px : invitation → création du compte → guide « Allure » en 5 étapes → questionnaire (Entrée et « Suivant » ne soumettent plus avant la fin) → Aujourd’hui. Coach : profil sportif visible dans le dossier, guide coach depuis le menu « Guide ».
- **Incident** : un lancement de `test:pg` a effacé les données de recette du fondateur (comptes conservés). Garde-fou corrigé et prouvé (D-019).

Personnalisation de l’espace coach (même session, D-022) :

- `npm test` : **64 passés** (+3 réservés à PostgreSQL), dont `workspace-profile.test.ts` (propriétaire seul en écriture, membres seuls en lecture, lien http et champ inconnu refusés, SVG/GIF/fichier vide ou trop lourd refusés, e-mail au nom du coach, aperçu sans donnée d’athlète, lien utilisé sans aperçu) et le contrat des quatre nouvelles opérations. Typecheck OK ; build OK avant les derniers ajustements de libellés.
- `npm run test:pg` **refusé par le garde-fou** : la base contient l’espace « Pauletta » créé par le fondateur. Non forcé.
- Navigateur : assistant en quatre étapes (présentation, spécialités, logo + couleur « Océan » avec aperçu, infos pratiques), lien http refusé avec message « Site web : adresse commençant par https:// », puis guide coach aux couleurs de l’espace. E-mail « Marine Roy t’invite à rejoindre Atelier Endurance » avec l’accroche ; page d’invitation (375 px, non connecté) avec logo, coach, ville et accroche ; Camille : logo et couleur en haut de ses écrans, écran « Ton coach ».
- Incident technique : après un build de production lancé pendant le serveur de développement, celui-ci servait une version périmée d’un fichier (erreur 500 sur l’envoi du logo) ; corrigé en relançant le serveur. Éviter `npm run build` pendant `npm run dev`.

Non prouvé à ce stade : lecteur d’écran et parcours clavier complet, vrai téléphone, concurrence réelle sous charge, retour navigateur après déconnexion, temps de publication 90 s et retour 30 s avec de vrais utilisateurs.

## Fichiers principaux

- `supabase/migrations/20261117000000_coachos.sql` : copie exacte de `database/001_coachos.sql`.
- `packages/domain/src/` : dates locales, schémas séance et retour, statut brouillon/publié.
- `apps/web/server/db/` : deux moteurs (`driver.ts` PostgreSQL, PGlite), shim auth local, migrations PGlite, jeu fictif.
- `apps/web/server/supabase/`, `apps/web/proxy.ts`, `apps/web/app/login`, `apps/web/app/auth/*` : session Supabase, lien magique, rappel PKCE, déconnexion.
- `supabase/config.toml`, `supabase/templates/magic_link.html` : configuration locale et e-mail en français.
- `apps/web/server/commands/invitations.ts`, `server/crypto.ts`, `server/email/send.ts` : espace, fiche, invitation, acceptation, envoi d’e-mail.
- `apps/web/app/coach/new`, `coach/[wid]/athletes/new`, `coach/[wid]/athletes/[aid]`, `app/invite` : écrans X04, X13, X14 (minimal), X06.
- `apps/web/server/commands/` : créer, modifier, publier, envoyer un retour, traiter (idempotence, audit).
- `apps/web/server/repo/` : lectures sous RLS (coach, athlète, contexte).
- `apps/web/app/api/v1/…` : routes du contrat. `apps/web/app/coach/[wid]/…` et `apps/web/app/athlete/[wid]/…` : écrans X10 à X21, X40 à X43.
- `apps/web/server/loop.test.ts` : boucle à deux rôles et cas d’autorisation.

## Écarts et dette connus

- Pas encore : publication par lot multi-séances (X22 limité à une séance), routes GET pour Expo, E2E automatisé, CI. (Report d’un cas et filtre de la file : D-082.)
- Top bar mobile encore chargée côté athlète. À revoir après observation.
- Le profil créé à la première connexion prend la partie avant @ comme nom ; le coach peut le corriger à la création d’espace ou dans `/profile`, l’athlète dans Profil.
- Langue : le choix « English » est enregistré mais l’interface reste en français (V1).
- Démo : l’espace « Atelier Endurance » porte maintenant une présentation, un logo de test et la couleur « Océan » ; une fiche « Aperçu Test » invitée y a été ajoutée pendant la vérification.
- `npm run build` pendant `npm run dev` corrompt le cache du serveur de développement : relancer le serveur ensuite.
- Un compte peut être coach et athlète du même espace s’il accepte sa propre invitation : cas non bloqué, à trancher.

## Prochaine action

**Cible coach et élève (D-024).** Lire [16_COMPLEMENT_COACH_ELEVE.md](../16_COMPLEMENT_COACH_ELEVE.md), [COUVERTURE.md](COUVERTURE.md), [AUDIT_FOULEE.md](AUDIT_FOULEE.md), puis la section « Lots de la cible coach et élève » de la roadmap.

Fait dans la reprise du 18 novembre (non commité depuis 31df2d2) :
- D-026 (Garmin différé, essai sur Fenix 8, base de chaque coach) et D-027 (audit de Foulée, reprise par les idées) ; stories ajoutées (CE-C-03, CE-B-09, CE-E-04, CE-E-05, CE-P-05 à 07…).
- **CE-C-01, visite interactive d’Allure (D-028)**. Preuves navigateur : élève à 375 px (accueil → carte du jour en projecteur, cas « repos » avec texte adapté, étapes de séance sautées sans affichage parasite, « Précédent » sans boucle, Programme, Profil, bouton Allure, « Terminer ») ; coach (Planning, choix de l’élève, clic réel sur « + Ajouter » qui ouvre la création et poursuit la visite sur le constructeur, modèles, enregistrement, Retours, Élèves, Paramètres) ; coach sans élève (simulé sans écrire en base : clic sur « + Ajouter un athlète » puis formulaire). `npm test` : **73 passés** (+3 PostgreSQL), dont `tours.test.ts` (pages reconnues, chaque élément visé présent dans les écrans) ; typecheck OK.
- Petit correctif : « 19 nov.. » (double point) sur Aujourd’hui.
- **D-029** 7 zones (échelle du fondateur) ; VMA fixée par le coach dans la fiche élève (table `athlete_references`, migration `20261118030000` appliquée à Supabase local) ; allures par zone, kilomètres et durées estimés dans le constructeur, la lecture coach et athlète et la revue. Preuves : VMA 15 km/h saisie pour Camille (tableau Z1 6:40 à 6:09 /km … Z7 4:00 à 3:38 /km) ; « Séries courtes » lue « environ 1 h 08 · environ 10,8 km » côté coach et athlète (375 px).
- **D-030** constructeur : glisser-déposer réel vérifié (réordonner dans une série, faire entrer l’échauffement dans une répétition), flèches clavier avec focus conservé et annonce, menu « ⋯ » ; répétitions encadrées ; numéro unique ; pas de débordement à 375 px. Guide renommé « guide CoachOS », personnage en pied qui montre l’élément ; écran « La suite de la visite se passe sur la page « Planning ». Je t’y emmène ? » puis reprise vérifiée.
- `npm test` : **83 passés** (+3 PostgreSQL), dont `athlete-references.test.ts` (coach affecté seul en écriture, athlète en lecture, autre espace refusé, bornes), `block-tree.test.ts` (déplacements et limites du schéma), estimation et 7 zones dans `structure.test.ts`, contrat de `PUT …/references`. Typecheck OK. `test:pg` non lancé (garde-fou : données de recette du fondateur).

- **D-031** (recette du fondateur) : « 20 min 01 » corrigé à la saisie ; allure de l’élève derrière la zone ; retour « séance faite autrement » (ce qui a changé, sport, répétitions par série, distance ; migration `20261118040000` appliquée) affiché dans la revue avec allure moyenne ; Programme élève en vue mois (vérifiée à 375 px). `npm test` : **85 passés** (+3 PostgreSQL). Le serveur de développement tourne dans un onglet du Terminal (l’aperçu s’arrête en fin de tour).

- **D-032, lots G et H** (19 novembre) : migration additive `20261118050000` (groupes ordonnés et archivables, niveaux confirmés, tâches, suivis automatiques, rendez-vous) appliquée à Supabase local ; 13 opérations au contrat (dont 5 déjà prévues) ; `npm test` : **101 passés** (+3 PostgreSQL), dont `portfolio.test.ts` (propriétaire seul pour les groupes, autre espace refusé, notes invisibles pour l’élève, transitions et conflit de tâche, suivis uniques reportables et clos à la résolution, rendez-vous à l’heure locale, rendez-vous et tâches invisibles pour l’élève) et `portfolio.test.ts` du domaine (classement, urgence, fuseaux). Navigateur (Marine) : Planning avec tâches classées et motif ; tâche créée puis terminée ; visio avec Camille vendredi 18 h 30 visible dans l’agenda avec « Rejoindre » ; deux groupes créés, Camille ajoutée aux deux depuis sa fiche ; groupe filtré + regroupement par niveau → fiche → retour au même contexte ; 375 px sans débordement ; visite guidée qui part du Planning puis suit vers Séances.

- **D-033, messagerie** : fil privé par élève, fil par groupe, vocaux, suivi « Répondre au message », réponses rapides ; migration `20261119000000` appliquée à Supabase local. `npm test` : **108 passés** (+3 PostgreSQL), dont `messages.test.ts` (fil unique, tiers refusés, non-lus, suivi ouvert puis fermé par la réponse, vocal : format, durée, écoute réservée ; groupe : membres seulement, noms signés, retrait = plus d’accès) et le contrat des 7 opérations. Navigateur : Camille (375 px) écrit à son coach et envoie un vrai fichier WebM de 2 s (enregistré à partir d’un son de synthèse) ; Marine voit « Messages 2 » et « Répondre au message · Camille » dans son Planning, lit le vocal (1,7 s, sans erreur), répond par Cmd + Entrée : pastille et suivi disparaissent ; fil de groupe avec avertissement ; « Bravo ! 👏 » envoyé depuis un retour. Affichage façon Messenger vérifié (ordinateur et 375 px : bulles regroupées, vocal lu dans la bulle, Entrée envoie, barre du bas à 4 onglets sans débordement) ; non-lus corrigés (arrondi à la milliseconde). `npm test` : **109 passés**. Branche `feat/CE-G-H-planning-coach`.

- **D-034** rendez-vous depuis la conversation et la fiche : planification rapide (types, jours, heures, durées en un toucher ; lien de visio Jitsi créé d’office ; « Prévenir » coché) ; carte dans la conversation avec « Rejoindre l’appel » et « Ajouter à mon agenda » ; migration `20261119010000` appliquée. `npm test` : **110 passés**. Navigateur : Marine planifie depuis la conversation, la carte apparaît chez elle et chez Camille (375 px).

- **D-035, D-036** : Séances avec sous-onglets Semaine, Bibliothèque, À préparer ; bibliothèque (créer, modifier, dupliquer, archiver, séances de départ, utiliser pour un élève, ajouter depuis une séance) ; messages liés à une séance et retours intercalés dans la conversation ; nom de l’espace dans l’en-tête des conversations ; bouton « Relancer » du questionnaire ; plus de faux « Répondre » quand le coach est aussi l’élève. Migration `20261119020000` appliquée. `npm test` : **115 passés**. Navigateur vérifié (Marine : séances de départ, « Utiliser pour un élève » pré-remplit 3 blocs, À préparer liste Noah, message cité et carte de retour de Camille).

- **D-037, D-038** : onglet Progression de l’élève (objectif avec J-x, régularité, volume, distance, effort, série, colonnes par semaine, tableau, définitions ; barre à 5 onglets à icône) ; « Suivi de l’entraînement » dans la fiche élève ; suivi « Planifier l’appel de bienvenue » après le questionnaire, avec planification dans la tâche. Migration `20261119030000` appliquée. `npm test` : **122 passés** (+3 PostgreSQL), dont `stats.test.ts` (droits, brouillons exclus) et le cycle du suivi (ouvert, clos par un rendez-vous, rouvert à l’annulation, « Pas besoin d’appel »). Navigateur : Camille à 375 px (Progression, bulle dans le cadre, semaine en cours visible) ; Marine : fiche de Camille sur 12 semaines, suivi de Noah avec planification dépliée dans la tâche. Données de démonstration : questionnaire de Noah rempli pour la vérification.

- **D-039** : retour rapide en deux gestes sur Aujourd’hui (séance du jour et d’hier sans retour), intention déduite des zones, écart de ressenti affiché. Vérifié à 375 px (Camille, données de démonstration).

- **D-040** : graphique de la séance (élève, coach, constructeur) ; clés stables du constructeur (plus d’écart d’hydratation).

- **D-041** : saisie rapide d’une séance en notation texte dans le constructeur, aperçu et erreurs au fil de la saisie, aller-retour exact.

- **D-042, lot G2** : séance de groupe (onglet Séances → Groupes) : base commune, destinataires exacts, un brouillon par élève, adaptation individuelle, exceptions rappelées, publication atomique ; semaine du groupe. Migration `20261119040000` appliquée. Données de démonstration : Noah ajouté au « Groupe du mardi », séance « Piste du mardi » publiée pour Noah seul.

- **D-043** : régularité sur 4 semaines par élève et par groupe dans Élèves, filtre « Régularité sous 50 % ». `npm test` : **139 passés** (+3 PostgreSQL).

- Commit `66651b8` (D-034 à D-043). Puis, le 19 novembre au matin (non commité) :
  - **D-044** : export FIT d’une séance (élève et coach). Fichier vérifié par un lecteur indépendant et par le contrôle CRC d’un vrai fichier Garmin. Droits vérifiés au navigateur.
  - **D-045** : suivis automatiques réglables (Paramètres, migration `20261119050000`).
  - **D-046** : modifier la base d’une séance de groupe, répercutée sur les séances qui la suivent, sans rien publier (migration `20261119060000`).
  - **D-047** : correction de l’accusé de lecture quand un retour termine la conversation.
  - Migrations appliquées à Supabase local, sans remise à zéro. `npm test` : **148 passés** (+3 PostgreSQL), typecheck OK.
- Commit `7b9e0ec` (D-044 à D-047). Puis (non commité) :
  - **D-048** : import de l’activité de la montre (FIT, TCX, GPX), lue dans le navigateur, durée et distance préremplies, provenance conservée (migration `20261119070000`).
  - **D-049** : annonce facultative d’une séance de groupe dans le fil du groupe.
  - **D-050** : comparaison avec la période précédente dans le suivi.
  - `npm test` : **156 passés** (+3 PostgreSQL), typecheck OK.
- Commit `306247d` (D-048 à D-050). Puis (non commité) :
  - **D-051** : semaines types (enregistrer, appliquer en brouillons) et « Publier la semaine ».
  - **D-052** : historique séance par séance dans la fiche.
  - **D-053** : filtre par objectif dans la liste des élèves.
  - `npm test` : **159 passés** (+3 PostgreSQL), typecheck OK. COUVERTURE remise à jour (lignes périmées corrigées).
- Commit `44cc3a8` (D-051 à D-053). Puis (non commité) :
  - **D-054** : bilan d’arrivée inspiré de Foulée (une question par écran, questions conditionnelles, brouillon serveur et reprise, confirmation coach, entretien avec provenance) ; migration `20261119080000` appliquée.
  - `npm test` : **170 passés** (+3 PostgreSQL), typecheck OK.
- Commit `3ca7ca6` (D-054). Puis (non commité) :
  - **D-055** : FTP et CSS de l’élève, zones traduites en watts et en allures de nage partout, y compris dans le fichier FIT ; migration `20261119090000` appliquée.
  - `npm test` : **177 passés** (+3 PostgreSQL), typecheck OK.
- Commit `51d81ec` (D-055). Puis (non commité) :
  - **D-056** : « Adapter la semaine », quatre propositions inspirées de Foulée, appliquées en brouillons.
  - `npm test` : **186 passés** (+3 PostgreSQL), typecheck OK.
  - **D-057** : faisabilité de l’objectif (statut, critères, solutions, paramètres, message proposé jamais envoyé seul) ; correction des fenêtres « + … » coupées par les cartes.
  - **D-058** (instruction du fondateur) : le passif de l’élève entre dans la faisabilité ; le statut n’est qu’une indication ; le coach valide l’objectif (paramètres et justification, table `goal_decisions`, migration `20261119100000`). **Le futur générateur de programme (lot P) devra atteindre les objectifs validés par le coach.**
  - **D-059** : suivi « Confirmer le bilan » (niveau confirmé avec), tâches récurrentes, historique du bilan (migrations `20261119110000` à `20261119130000`).
  - **D-060** : résultats de référence (courses, tests), équivalences, VMA d’un test ; chrono visé jugé par prédiction de Riegel dans la faisabilité ; résultats visibles par l’élève (migration `20261119140000`).
  - **D-061** (instruction du fondateur) : générateur de programme à règles — à la hauteur de l’objectif validé, 4 semaines de tremplin depuis le volume réel, développement, affûtage ; risques signalés au coach qui décide ; brouillons (migration `20261119150000`).
  - `npm test` : **212 passés** (+3 PostgreSQL), typecheck OK.
- Commit `1c81285` (D-056 à D-061). Puis commit `994104a` (D-062, D-063) :
  - **D-062** (inspiré de Foulée) : le générateur reprend d’abord les séances de la bibliothèque du coach (même sport, même catégorie, durée proche), en alternance ; chaque séance dit « Pourquoi cette séance ? », dans l’aperçu et dans les consignes des brouillons.
  - `npm test` : **213 passés** (+3 PostgreSQL), typecheck OK.
  - **D-063** (CE-P-06) : régénération partielle d’un programme. Le coach choisit les semaines et les jours et voit les différences avant d’appliquer. Les séances passées, réalisées ou retouchées sont protégées. Une séance publiée attend la republication. Migration `20261119160000` appliquée en local, sans remise à zéro. Les séances annulées sont mieux affichées dans Séances.
  - `npm test` : **217 passés** (+3 PostgreSQL), typecheck OK.
- Puis (non commité) :
  - **D-064** (CE-X-03) : plusieurs activités de la montre par séance. Elles sont additionnées, l’élève peut en retirer une, et la même activité ne peut pas être rattachée à deux séances. Seul leur résumé est conservé (migration `20261119170000` appliquée en local). Le coach voit la liste des activités dans le retour.
  - `npm test` : **219 passés** (+3 PostgreSQL), typecheck OK.
  - **D-065** (CE-H-06) : créneau de travail (jour, heure) et durée estimée des tâches, distincts de l’échéance et des rendez-vous. Le créneau apparaît dans l’agenda, le haut du Planning donne la charge estimée du jour, et la récurrence suit le créneau. Migration `20261119180000` appliquée en local.
  - `npm test` : **220 passés** (+3 PostgreSQL), typecheck OK.
  - **D-066** : bilan, temps disponible en semaine, moment préféré, jour de la séance longue, matériel selon le sport, contraintes pratiques (sans information médicale). Le générateur place la séance longue le jour préféré et signale les séances de semaine trop longues. Migration `20261119190000` appliquée en local.
  - `npm test` : **223 passés** (+3 PostgreSQL), typecheck OK.
  - **D-067** : notifications.
    - Centre coach et élève, sans contenu de message, regroupées.
    - E-mails « essentiels » ou aucun, un par type toutes les 3 h, vers Mailpit en local.
    - Liens revérifiés au clic. Migration `20261119200000`.
  - **D-068** (instruction du fondateur) : bibliothèque Foulée, 324 séances en 79 familles par paliers ; paliers intermédiaires recalculés et signalés.
    - Bouton d’import ; le générateur respecte niveaux et phases.
    - **Importée dans l’espace du fondateur** (324 séances ajoutées, aucune modifiée).
  - **D-069** (retour du fondateur sur Emma) : valider un objectif ouvre le générateur ; bandeau « Prochaine étape » sur la fiche et dans Séances.
  - `npm test` : **230 passés** (+3 PostgreSQL), typecheck OK.
- Commit `fa86509` (D-064 à D-069). Puis (non commité) :
  - **D-070** (CE-E-06) : CoachOS installable sur l’écran d’accueil. Manifeste, icônes générées (Android, iPhone), couleurs de thème.
  - `npm test` : **231 passés** (+3 PostgreSQL), typecheck OK.
  - **D-071** (instruction du fondateur) : « Ajuster avec l’IA ».
    - Le coach écrit sa demande ; l’IA (simulée pour l’instant) la traduit en réglages bornés du générateur ; le moteur recalcule avec les mêmes garde-fous ; le coach décide.
    - Propositions tracées dans `ai_suggestions`, nom de l’élève retiré.
    - Claude est branché (SDK officiel 1.10.0, installé avec l’accord du fondateur) : il est actif dès que la clé est dans `apps/web/.env.local`.
  - `npm test` : **236 passés** (+3 PostgreSQL), typecheck OK.
  - Clé Anthropic du fondateur en place ; compte sans crédit : l’IA répond « plus de crédit », la simulation reste possible avec `COACHOS_AI=simulation`.
  - **D-072** : « Ma méthode » (Coach DNA). Règles du coach appliquées par défaut au générateur ; propositions apprises de ses retouches (5 observations, 2 semaines, 80 %). Migration `20261119210000`.
    - Corrigé en route : allure de course sans allure chiffrée (plus de VMA ou de PMA par défaut) ; identifiants d’action sur téléphone en http.
  - `npm test` : **243 passés** (+3 PostgreSQL), typecheck OK.
- Commit `8698998` (D-070 à D-072). Puis (non commité) :
  - **D-073** : résumé de la semaine de chaque élève, sans IA (trois faits au plus, une question utile, données insuffisantes signalées), en tête de sa fiche ; « Poser la question » prépare le message sans l’envoyer.
  - `npm test` : **247 passés** (+3 PostgreSQL), typecheck OK.
  - **D-074** : blocs réutilisables (garder une partie de séance, l’insérer ailleurs ; Bibliothèque › Mes blocs). Migration `20261119220000`.
  - **D-075** : source et fraîcheur des mesures en tête du suivi de la fiche.
  - `npm test` : **251 passés** (+3 PostgreSQL), typecheck OK.
- Commit `252afeb` (D-073 à D-075). Puis (non commité) :
  - **D-076** : notifications des fils de groupe, dans l’application seulement. Migration `20261119230000`.
  - **D-077** (instruction du fondateur) : paliers Foulée calculés validés.
    - Repères Foulée sortis des consignes : un élève les aurait lus. Corrigé dans l’espace du fondateur et dans la démo.
    - Repère visible du coach seul dans la bibliothèque.
  - `npm test` : **252 passés** (+3 PostgreSQL), typecheck OK.
- Commit `a1fa6b9` (D-076, D-077). Puis, la nuit du 19 novembre (le fondateur a accepté d’avance et autorisé les commits) :
  - **D-078** : régénération, choix séance par séance.
  - **D-079** : import de la base d’un coach (CSV, cellules de tableur, lignes « Titre : séance »), aperçu ligne par ligne. Une séance d’essai importée dans la démo.
  - **D-080** : lecture hors ligne de l’espace élève (service worker, réseau d’abord, effacé à la déconnexion ; https seulement).
  - **D-081** : coût réel de chaque appel à Claude, budget mensuel par espace (10 $ par défaut), carte « IA ce mois-ci ».
  - `npm test` : **264 passés** (+3 PostgreSQL), typecheck OK. Aucune migration cette nuit.
- Commit `1536c96` (D-078 à D-081). Puis :
  - **D-082** : file des retours, reporter un cas (date future, retour seul dans la file) et filtre gardé au retour du détail (C09-08).
  - `npm test` : **266 passés** (+3 PostgreSQL), typecheck OK.
- Commit `e9cd51a` (D-082). Puis :
  - **D-083** : blocs de 2 à 12 semaines (programmes types) enregistrés depuis un élève, appliqués en brouillons à un autre.
  - `npm test` : **267 passés** (+3 PostgreSQL), typecheck OK.
- Question du fondateur sur les données de santé (« faire signer un cookie ») : réponse donnée. Le 20 novembre, le fondateur garde l’exclusion (**D-084**).
- 20 novembre : le fondateur partage 7 programmes réels (Google Docs).
  - **D-085** : lecture tolérante de son écriture (71/71 séances lues) ; import d’un ancien programme entier comme programme type (Bibliothèque › Importer un programme). Ses 7 documents donnent 14 programmes.
  - Sa méthode et les écarts avec le générateur : [METHODE_FONDATEUR.md](METHODE_FONDATEUR.md).
  - `npm test` : **276 passés** (+3 PostgreSQL), typecheck OK.
  - **D-086** (« Oui, aligne-le ») : générateur aligné sur sa méthode. Course/marche, lignes droites, qualité du court au long, test 5 km, rappel d’allure, puis veille ; risques en minutes ; consignes types. `npm test` : **280 passés**.
  - **D-087** (« mixer les deux ») : 7 zones de CoachOS avec ses repères (Z2 endurance, Z3 endurance active, Z4 seuil, Z5 allure 5 km, Z6 VMA, Z7 vitesse) ; ses documents traduits un cran plus haut à l’import. `npm test` : **281 passés**.
  - **D-088** (« sans le corps ») : « Peux-tu faire tes séances à 100 % ? » dans le retour ; le coach voit « Pas à 100 % » en tête de file, avec un filtre. Migration `20261120090000` appliquée en local. `npm test` : **282 passés**.
- 20 novembre, « continue sans moi » :
  - **D-089** : suivi automatique « En parler avec l’élève » (urgent) quand il n’est pas à 100 % ; il se clôt par un message du coach. Repère « Pas à 100 % » dans Élèves.
  - **D-090** : test 5 km : l’élève saisit son chrono ; le coach voit la VMA estimée et décide (résultat de référence, nouvelle VMA). Non vérifié dans le navigateur (pas de séance « Test 5 km » dans la démo).
  - **D-091** : consignes générales d’un programme importé, gardées et ajoutées à la première séance appliquée.
  - **D-092** : le résumé de la semaine signale d’abord un élève qui n’est pas à 100 %. `npm test` : **286 passés**.
  - **D-096, D-097 (21 novembre) : CoachOS modulaire, endurance et musculation.** Lot M1-M2 fait :
    - sport Musculation, exercices dans la séance (répétitions, charge, repos, séries) ;
    - onglet Séances › Exercices (34 exercices de départ, vidéo par lien ou fichier filmé) ;
    - constructeur et écriture en texte ;
    - lecture élève avec « Voir comment faire ».
    - Migration `20261121090000` appliquée. `npm test` : **300 passés**.
    - **D-098 : M3 fait.** « ▶ Suivre la séance pas à pas » : une étape par écran, vidéo, série en cours, repos chronométré automatique, reprise après coupure. `npm test` : **302 passés**.
    - **D-099 : deux options de vidéo.** La vidéo du coach d’abord, sinon une vidéo de base CoachOS (fondateur, IA ou mélange), avec son origine affichée. Le coach peut la refuser. Catalogue vide : vidéos à produire par le fondateur ([VIDEOS_DE_BASE.md](VIDEOS_DE_BASE.md)). Migration `20261121100000` appliquée. `npm test` : **304 passés**.
    - **D-100 : M4 fait.** Séries et charges notées pendant « Suivre », reprises dans le retour, comparées au prévu (coach et élève), progression des charges par exercice. Migration `20261121110000` appliquée. Correction e0df365 (pages de séance en erreur depuis D-099). `npm test` : **309 passés**.
    - **D-101** : page « Programme » refondue, programme en premier (graphique du volume par phase, semaines dépliables, création, réglages repliés).
    - **D-102 : M5 fait, lot M terminé.** Modules d’après les sports encadrés (rien de coché = tout), onglet Exercices et sports proposés en conséquence, séance mixte « + Renforcement » et « renfo » en texte. `npm test` : **312 passés**.
    - **D-103 : relances pré-rédigées.** Planning › « Relances » : statut lisible (silencieux, à risque, à surveiller, en rythme), message prêt, relu et envoyé par le coach, puis en attente de réponse 3 jours. `npm test` : **319 passés**.
    - **D-104 :** statut d’adhésion dans Élèves ; Paramètres › Mes relances (modèles à trous, aperçu). Migration `20261121120000` appliquée. `npm test` : **322 passés**.
    - **D-105 à D-107 (retours du fondateur)** : programme en lignes de semaine avec séances en cases, regroupé par blocs, semaines allégées marquées. Tremplin de 3 semaines puis décharge avant le développement. `npm test` : **324 passés**.
    - **D-108 (retour du fondateur en recette)** : bilan multisport (sport principal et autres sports), questions adaptées à la musculation. Migration `20261121130000` appliquée. `npm test` : **327 passés**.
    - **D-109 à D-112 (recette du fondateur, suite)** : « L’après-midi » ; lieu de musculation puis matériel selon le lieu ; exercices proposés selon le matériel de l’élève ; « la dernière fois » par exercice. Mise en ligne préparée : build OK, e-mails par Resend activables, guide [MISE_EN_LIGNE.md](MISE_EN_LIGNE.md). `npm test` : **337 passés**.
    - **D-113, D-114 (22 novembre) : CoachOS est en ligne.** https://coach-os-xi-kohl.vercel.app (Vercel, fonctions à Dublin) sur la base Supabase « CoachOS » (Irlande, 42 migrations appliquées). Contrôle de santé `/api/health` : `{"ok":true,"db":"ok"}` ; l’aperçu d’invitation interroge la base. Vidéos servies par morceaux de 4 Mo, envoi limité à 4 Mo (limite Vercel). Reste côté fondateur : compte coach en ligne, Resend pour les e-mails, « Confirm email » à couper. `npm test` : **343 passés** (3 ignorés : Docker).
    - **D-115 (23 novembre, en autonomie) : données personnelles.** Page publique `/confidentialite` (texte versionné, à relire), liens depuis inscription, connexion, invitation, profils. « Mes données » (Profil de l’élève, Paramètres du coach) : export JSON immédiat sous RLS, demande d’effacement à 30 jours avec tâche pour le propriétaire. Fiche élève › « Données de X » : effacement définitif par le propriétaire, exhaustif d’après le catalogue, compte supprimé s’il n’a plus d’espace. Migration `20261123000000` appliquée en local, **à appliquer en ligne par le fondateur**. `npm test` : **354 passés**.
    - **D-116 (23 novembre) : en-têtes de sécurité** sur toutes les réponses hors développement (cadre interdit, https imposé, capteurs réservés à l’app) ; **sauvegarde** `npm run db:backup` (schéma et données de la base en ligne dans `backups/`, hors Git).
    - **D-117 (23 novembre) : pages d’erreur en français** (`error.tsx`, `global-error.tsx`) avec référence du journal et « Réessayer ».
    - **D-118 (23 novembre) : rappels push sur l’appareil** (Web Push, clés VAPID, table `push_subscriptions`, migration `20261123010000` appliquée en local, **à appliquer en ligne**). Notifications › « Rappels sur cet appareil ». Rappel à la création d’une notification, sans contenu de message. `npm test` : **363 passés**.
    - **D-119 (23 novembre) : `/api/health` liste les services branchés** (e-mail, rappels, IA, contact) sans secret ; procédure SMTP Supabase (Resend) pour « Mot de passe oublié » en ligne dans MISE_EN_LIGNE.
    - Le paiement attend la validation du parcours des deux rôles (CLAUDE.md) et l’accord du fondateur.
  - **Analyse produit (21 novembre)** : [docs/17_ANALYSE_PRODUIT.md](../17_ANALYSE_PRODUIT.md), en réponse au cadrage « OS du coach sportif hybride ». Recommandations : rester sur le coach de course à pied indépendant ; geler les nouvelles fonctions ; mettre en ligne ; pilote de 4 semaines avec les athlètes du fondateur ; brief du jour et mode simple. 8 questions à trancher par le fondateur, aucune décision prise sans lui.
  - **D-095** : téléphone sur le même Wi-Fi : http://192.168.65.68:3000 (adresse « Network » du serveur), réseaux privés autorisés en développement.
  - **D-094** : « Ajouter des blocs à ma bibliothèque » (au lieu de « garder ») ; saisie rapide renommée « Écrire la séance en texte », avec principe expliqué, aperçu bloc par bloc et exemples.
  - **D-093** : base de séances = Foulée (instruction du fondateur). Fractions courtes Foulée (30"/30", 200 m, 300 m) en Z6 ; bouton « Mettre à jour Foulée » pour les séances déjà importées et non modifiées. Démo mise à jour ; espace du fondateur en attente de son clic. `npm test` : **288 passés**.
  - Migrations appliquées en local : `20261120100000`, `20261120110000`, `20261120120000`. `npm test` : **285 passés** (+3 PostgreSQL), typecheck OK.
- Prochaines tranches : tout ce qui reste demande le fondateur.
  - Recette, dont l’import avec sa vraie base, l’essai FIT sur la Fenix 8 et l’installation sur téléphone.
  - Crédit IA ; accès Garmin.
  - Commercial, après validation du parcours.
  - Possibles sans lui : rappels push (clés et service d’envoi à choisir).

Non prouvé : import du fichier FIT sur une vraie montre ; enregistrement au micro réel (autorisation du micro non automatisable ici) ; visite et glisser-déposer sur vrai téléphone (toucher), lecteur d’écran sur la bulle et l’annonce des déplacements, visite coach à 375 px.

À faire, dans l’ordre (D-032) :
1. Recette des lots G et H par le fondateur (Planning, Élèves, fiche).
2. Recette par le fondateur des nouveautés de la nuit et du matin, dont **l’essai du fichier FIT sur la Fenix 8** (GUIDE_RECETTE).
3. Ensuite :
   - rapprochement de plusieurs activités (CE-X-03) et propositions de semaine (CE-P-05) : faits (D-064, D-056).
3. **Lot G** (détail) : CE-G-01 à CE-G-08 (groupes sur `teams` étendu par migration additive, niveaux par sport `athlete_sport_levels`, vue d’ensemble, groupe filtré avec contexte conservé, fiche élève centrale, notes privées `coach_notes`, objectifs `goals`).
3. Lot H, puis S, B, E, G2, P ; export FIT (CE-X-01) possible en parallèle.

**Pour le fondateur** :
- Crédit Anthropic pour l’IA ; le budget mensuel est de 10 $ par espace par défaut.
- **Cocher « Musculation » (et « Course à pied ») dans Paramètres › sports encadrés** : ton espace n’a que « Trail » coché, la musculation y est donc masquée (D-102).
- **Fait le 23 novembre** : migrations D-115 et D-118 appliquées en ligne, clés VAPID dans Vercel, code poussé ; compte coach du fondateur créé en ligne ; Resend réglé avec l’adresse de test `onboarding@resend.dev` (n’envoie qu’à l’adresse du fondateur) ; `/api/health` en ligne : base ok, `push: true`, `email: resend`, `ai: simulation`, `contact: false`.
- **Avant d’inviter de vrais élèves : un nom de domaine** (une dizaine d’euros par an), vérifié dans Resend (Domains › Add Domain, enregistrements DNS), puis `EMAIL_FROM` = `CoachOS <coach@ton-domaine>` et le réglage SMTP de Supabase pour « Mot de passe oublié ».
- **À relire** : https://coach-os-xi-kohl.vercel.app/confidentialite. C’est un brouillon exact techniquement, mais c’est toi qui l’assumes devant tes élèves. Facultatif : `COACHOS_CONTACT_EMAIL` dans Vercel.
- **Rappels sur ton iPhone** : app installée sur l’écran d’accueil, puis Notifications › « Activer les rappels sur cet appareil » (section « Rappels sur le téléphone » du guide de recette). Dis-moi si un rappel arrive.
- **Sauvegarde** : une première fois, Docker ouvert, `npm run db:backup` dans le Terminal ; dis-moi le résultat.
- **Mise en ligne faite (D-114)** : https://coach-os-xi-kohl.vercel.app. Reste à faire par toi, dans l’ordre : créer ton compte coach en ligne (section « Recette en ligne » du [GUIDE_RECETTE.md](GUIDE_RECETTE.md)) ; régler Resend (`RESEND_API_KEY`, `EMAIL_FROM`) pour que les invitations partent ; couper « Confirm email » dans Supabase › Authentication ; régénérer tes codes de récupération Vercel (ils sont apparus sur une capture) et supprimer cette capture.
- Vidéos de base des 34 exercices : à filmer ou produire (guide [VIDEOS_DE_BASE.md](VIDEOS_DE_BASE.md)), puis à me transmettre.
- Base de séances : celle de Foulée fait foi (D-093), plus de tableur attendu. Dans Bibliothèque, clique « 🏃 Mettre à jour Foulée (23) » pour passer tes fractions courtes en Z6. Tes programmes sont reçus et lus (D-085).
- Accès Garmin reporté (D-026).

## 24 novembre 2026 · déplacé d’ETAT.md (allègement, économie de jetons)

## Refonte complète (D-123, instruction du 23 novembre, soir)

Relevé du fondateur vérifié sur le code : `globals.css` 1 406 lignes, 90 couleurs en dur hors jetons (154 occurrences au total), 14 dans les composants, 109 styles en ligne, 7 composants dans `ui.tsx` sur 70 fichiers de composants, 38 pictogrammes emoji dans les écrans, pas de choix de thème (clair ou sombre suivent seulement le système), pas de page publique ; la police est chargée depuis D-121. Socle réel : 44 migrations, 67 tables, 48 politiques RLS, 24 fichiers de commandes, 12 de lectures, 82 routes API, 57 pages, 67 fichiers de test, 33 425 lignes TypeScript ; aucun worker (la table `jobs` n’est utilisée par aucun code), un seul paquet (`domain`), aucune application mobile : docs/07 décrit une cible, pas le code.

**Fait** : étape 1, filet de sécurité (D-125 : boucle coach → élève → coach et droits dans un vrai navigateur, `npm run test:e2e`, aussi dans l’Action GitHub) ; étape 2, cible ([docs/18_REFONTE.md](../18_REFONTE.md)) ; étape 3, trois directions visuelles sur le canevas « CoachOS · trois directions » (D-126, recommandation : A · Chrono).

**Choix du fondateur (D-128)** : direction A · Chrono, avec clair, sombre ou automatique, deux densités pour le coach et la couleur du coach chez l’élève. Carte et changements additifs du socle validés.

**Refonte en cours sur la branche `refonte`** (rien de visible en ligne tant qu’un espace n’est pas entièrement refait ; aperçus Vercel coupés pour cette branche) :
- fait (vérifié au navigateur, tests, typecheck, construction et parcours de bout en bout verts) : design system dans `apps/web/design/` et page interne `/systeme` (D-128, D-129) ; cadre de l’espace élève ; Aujourd’hui (D-129), détail d’une séance (D-130), Programme semaine et mois (D-131), retour détaillé (D-132), Suivre la séance (D-133), Progression (D-134), Échanges, liste et fil (D-135), Profil avec Clair / Sombre / Automatique (D-136), Notifications (D-137), bilan d’arrivée, présentation du coach, invitation et visite guidée (D-138 à D-141) ; passage à 1440 px et au clavier fait ;
- **lien d’invitation à copier en ligne** (D-149, poussé sur `main` le 23 novembre) : inviter un élève par SMS ou WhatsApp sans e-mail ; puis, sur `main` aussi, e-mail pas encore activé dit clairement (D-152), prénom et nom à l’inscription et sport principal jamais coché d’office au bilan (D-153), contrôlé en ligne ; tout rapatrié sur `refonte` ;
- **l’espace élève refait est en ligne** depuis le 23 novembre 2026 (Pull Request n° 1 fusionnée par le fondateur, `c5f0930`) : version en ligne contrôlée (état du serveur, base joignable ; invitation en Chrono avec ses polices ; page interne `/systeme` invisible en production, 404) ;
- **l’espace coach refait est en ligne** depuis le 24 novembre 2026 (Pull Request n° 2 fusionnée par le fondateur, `52af909`, aucune migration) : version en ligne contrôlée le 24 novembre (état du serveur, base joignable ; connexion, inscription avec Prénom et Nom, Confidentialité et page indisponible en Chrono, sans débordement à 390 et 1440 px ; palette et confidentialité refusées sans session, 401 ; écriture sans origine refusée, 403 ; `/systeme` invisible, 404). Pas vérifié en ligne : les pages du coach une fois connecté (aucune session ouverte dans mon navigateur). Fait : le cadre (cinq destinations, sous-onglets, menu du compte, visite guidée, D-143), l’Accueil (brief du jour, à faire, relances, semaine, D-144), la Boîte de réception (retours au clavier, messages, notifications, D-145), le Calendrier (semaine d’un élève, À préparer, séances de groupe, D-146), l’éditeur de séance (D-147), les groupes (D-148, pas encore vus au navigateur), la liste des élèves avec l’ajout et l’invitation (D-150), la fiche d’un élève en onglets (D-151), la Bibliothèque (séances types, semaines types, blocs, imports, exercices, méthode, D-154), les Paramètres en onglets avec l’apparence du coach, Mon compte (D-155) et les pages hors espace : connexion, inscription, mot de passe, choix et création d’espace, erreurs, confidentialité (D-156), le programme d’un objectif avec sa régénération (D-157), et les gestes du calendrier : glisser, copier, coller, retirer, annuler (D-158). Nettoyage fait (D-159 : feuille globale de 1 406 à 507 lignes, composants morts retirés). Palette ⌘K faite (D-160). Plus tard : sélection multiple au calendrier, calendrier double.
- règle : `main` ne reçoit que des corrections ou un espace entièrement refait et vérifié ; la branche se fusionne espace par espace.

**Fait aussi le 24 novembre** : cardio sur machine en paliers, demandé par le fondateur (D-164 ; tapis, elliptique, vélo, rameur… ; niveau, vitesse, pente, cadence, watts ; suivi palier par palier ; aucune migration ; en ligne depuis la Pull Request n° 4, avec la restauration D-163). Pour sa séance « Cardio » de Hanae : Modifier › sur chaque étape, « Cardio sur machine : passer en paliers ».
**Fait aussi** : un exercice, ce sont des séries (D-165 : une carte par exercice, séries, durée ou répétitions, récupération ; « Circuit » ; séries en temps enchaînées comme une minuterie).
**Fait aussi** : suivre sa séance avec chronomètre de séance, pause, bips 3-2-1 et voix qui annonce chaque étape, durée reprise dans le retour (D-166).
0. **Fait** : direction choisie (A · Chrono, D-128).
0 ter. **Fait** : espace coach refait mis en ligne (Pull Request n° 2, 24 novembre).
0 quater. **Fait** : limitation des abus en ligne (migration et Pull Request n° 3, 24 novembre).

## 7 décembre 2026 · déplacé d’ETAT.md (raccourcissement, D-277)

Texte d’ETAT.md tel qu’il était le 7 décembre 2026 (D-161 à D-276), de « Où en est CoachOS » à « Pour le fondateur » inclus, déplacé ici mot pour mot ; seuls les titres ont descendu d’un niveau. Les numéros des points « Pour le fondateur » (0, 00 bis, 1 à 18, 00 septies à 00 duovicies) sont ceux que le nouvel ETAT.md cite comme « ancien point ». Cet état est figé : plusieurs « à fusionner » qu’on y lit sont dépassés, les Pull Requests n° 1 à 89 étant toutes fusionnées à cette date.

Première ligne d’alors : Dernière mise à jour : 2026-12-07 (D-161 à D-276 ; D-249 et D-253 = messagerie, en ligne). Reprendre ici : ce fichier suffit pour repartir ; n’ouvrir les autres documents (DECISIONS, COUVERTURE, docs/16…) que pour la section utile à la tranche en cours. Historique : [HISTORIQUE.md](HISTORIQUE.md).

### Où en est CoachOS

**En ligne** : https://coach-os-xi-kohl.vercel.app (Vercel, fonctions à Dublin ; base Supabase « CoachOS » en Irlande, 47 migrations appliquées). Compte coach du fondateur créé en ligne. `GET /api/health` répond `{"ok":true,"db":"ok","services":{"email":"resend","push":true,"ai":"simulation","contact":false}}`.

**Vérifié en ligne (23 novembre)** : base joignable ; page de connexion, inscription et confidentialité ; en-têtes de sécurité ; routes de données personnelles et de rappels déployées et protégées (401 sans session) ; premier e-mail réel d’invitation envoyé par Resend et reçu par le fondateur (adresse de test `onboarding@resend.dev`, qui n’envoie qu’à lui) ; rappels push prêts (clés en place).

**Vérifié en local seulement (Supabase local, données fictives, navigateur)** : la boucle complète coach → élève → coach, les données personnelles (export, demande, effacement), les rappels (abonnement, désabonnement), les finitions D-121.

**Pas prouvé** : la boucle complète en ligne avec un vrai élève (il faut un domaine pour que les e-mails partent vers d’autres adresses) ; réception d’un rappel push sur un téléphone ; suppression d’un compte Auth en ligne ; sauvegarde de la base en ligne (`npm run db:backup`) jamais exécutée (la restauration est essayée en local, D-163) ; migrations automatiques à la construction (variables Vercel à saisir) ; Action GitHub (premier push à venir).

**Chiffres** : `npm test` 719 passés au 1er décembre après les tranches de l’audit d’usage (D-225 à D-228 ; 3 ignorés sans Docker), typecheck, lint et `npm run build` OK, 40 fichiers de parcours de bout en bout (57 parcours, suite complète verte le 1er décembre). `npm test` 677 passés au 1er décembre après fusion de D-212 à D-215 (3 ignorés sans Docker), typecheck, lint et `npm run build` OK, 38 fichiers de parcours de bout en bout (50 parcours). D-216 : chaque parcours referme ses fenêtres ; deux suites complètes d’affilée vertes (47 sur 47 : 19,4 min sur une copie neuve où `next dev` compile chaque page, 8,5 min ensuite), puis 50 sur 50 en 8,2 min après fusion de D-214, D-215 et D-217 (le plus lent à 25 s). D-221 (branche `claude/biblio-calendrier-31b2c8`) : `npm test` 696 passés, typecheck et construction OK ; suite complète 50 sur 53 en 39,7 min sur une machine chargée par d’autres sessions, les 3 en échec (`coach-inconnu`, `favoris`, `theme`) verts relancés seuls, soit 53 parcours sur 53. Revue de sécurité du 23 novembre sans faille haute ou moyenne (D-115).

**Ce que le produit fait** : la matrice [COUVERTURE.md](COUVERTURE.md) (cible coach et élève, D-024) et les décisions D-001 à D-122 dans [DECISIONS.md](DECISIONS.md). En deux lignes : un coach planifie des séances structurées par sport (zones VMA, FTP, CSS), des programmes générés selon sa méthode, des groupes, des tâches, des relances, des bilans ; l’élève lit sa séance sur téléphone (hors ligne, montre, pas à pas en musculation), envoie son retour, échange avec son coach ; les données personnelles ont leur page, leur export et leur effacement.

### Refonte (D-123) et suite

Espace élève (D-129 à D-141) et espace coach (D-143 à D-160) refaits en direction Chrono (D-128) et **en ligne**. On travaille sur la branche `refonte`, fusionnée vers `main` par Pull Request (le fondateur pousse et fusionne). Depuis : droits vérifiés profil par profil (D-161), limitation des abus (D-162, en ligne), sauvegarde et restauration (D-163), cardio en paliers (D-164, en ligne), exercice en séries et circuit (D-165), suivre sa séance avec chronomètre, pause, bips et voix (D-166) ; tout est en ligne depuis la Pull Request n° 5 (24 novembre). Puis suivi finalisé (D-167, en ligne par la Pull Request n° 6) : circuits enchaînés, mise en place de 5 s, reprise après rechargement ou « Quitter », « À suivre », déroulé. Puis suivre malgré les péripéties (D-172, en ligne par la Pull Request n° 8) : écran entre deux exercices où l’élève lance quand elle est prête, pause sous le pouce, reprise avec mise en place, dernière série et mi-chemin annoncés. Voix du coach enregistrée et voix de synthèse à son image : plus tard, à sa demande. Détail : [HISTORIQUE.md](HISTORIQUE.md) et [DECISIONS.md](DECISIONS.md).

### Chantiers en cours (D-120)

1. **Confiance.** Fait : en-têtes de sécurité, pages d’erreur, contrôle de santé avec services, sauvegarde complétée de l’historique des migrations et restauration essayée en local, avec `npm run db:restore` qui ne peut rien écraser (D-116, D-163), revue de sécurité du lot données personnelles, contrôles automatiques (Action GitHub), migrations à la construction Vercel, tests de bout en bout dans un vrai navigateur (D-125 ; quatre parcours : boucle coach → élève → coach, bilan, gestes du calendrier, palette), droits en base vérifiés table par table et profil par profil, sans fuite (D-127, D-161), limitation des abus sur la connexion, l’inscription, le mot de passe et l’invitation (D-162, en ligne et contrôlé le 24 novembre), suivi des erreurs en production en ligne, éteint tant que `SENTRY_DSN` manque (D-168, Pull Request n° 8 ; `/api/health` répond `"errors":false`, contrôlé le 26 novembre). Vidéos filmées dans le stockage de fichiers Supabase, 50 Mio au lieu de 4 Mo en ligne (D-173, code en ligne par la Pull Request n° 10 ; sa migration n’a en réalité été appliquée en ligne que le 25 novembre au soir, avec celle de D-175). Chantier Confiance terminé côté code.
2. **Le coach inconnu.** Fait et en ligne (D-169, Pull Request n° 8) : trois coachs fictifs joués de l’inscription au premier retour traité ; « Ajouter plusieurs élèves » (liste collée de Google Docs ou d’un tableur, groupes compris, liens à copier), « Premiers pas » sur l’Accueil, brief du jour complété, mode simple ; six accrocs corrigés. Reste : un vrai coach chronométré sans aide ; invitations groupées par e-mail (après le domaine). Retouches du fondateur (D-170) : déplacer un palier cardio, note d’exercice lisible. Installation sur le téléphone guidée pas à pas pour l’élève (D-171).
3. **De quoi vendre.** Fait et **en ligne** (D-174, D-175, Pull Request n° 12, 25 novembre) : page publique sur « / », page Offres (prix réglables par `COACHOS_OFFERS`, aucun prix publié tant que l’interrupteur `COACHOS_BILLING` est éteint), conditions d’utilisation et mentions légales en brouillon, liens au pied des pages hors espace. Puis essai gratuit de 30 jours et limite d’élèves actifs par offre, contrôlée à l’acceptation d’invitation, rubrique Paramètres › Abonnement (D-175, migration `20261125000000` appliquée en ligne par le fondateur le 25 novembre). Reste : abonnement en mode test derrière l’interrupteur, aide intégrée, mesure du temps gagné sans identité d’élève.

**Audit d’usage et ses sept tranches (D-225 à D-228, en ligne par la Pull Request n° 56, 1er décembre, sans migration)** : [AUDIT_USAGE.md](AUDIT_USAGE.md) (21 scènes jouées à 390 et 1440 px, dix changements classés) puis les tranches T1 à T7 : Profil de l’élève dès l’arrivée et Aujourd’hui dans l’ordre (D-225), un seul vocabulaire Faite · En partie · Pas faite et « Retours » (D-225), Accueil et Élèves du coach avec la liste d’abord, calendrier et bibliothèque compacts (D-226, `accueil-compact` fusionnée), séance écrite en texte reliée au catalogue avec « Les ranger » et « Enregistrer et publier » (D-227), « Suivre » sans onglets et sous le pouce, « Mon espace » en tête des Paramètres (D-228). Non fait, à dessein : la case « Douleur » (D-084, D-088).

**Après l’essai des tranches (D-229, D-230, en ligne par la Pull Request n° 58, 2 décembre, sans migration)** : D-229, « Machine prise ? » sur l’échauffement, le retour au calme ou un cardio propose une autre machine (tapis, elliptique, vélo, rameur, escalier, SkiErg, sans machine), affichée sur l’écran et reprise dans le retour ; D-230, finitions de l’audit : fuseaux horaires en clair (26 pays, « Autre fuseau… »), pastille « Intensité non précisée » retirée d’Aujourd’hui, `/groups` renvoie vers Calendrier › Groupes, « Semaine dernière » masquée sans résumé.

**Branche `fluidite`** : le bilan produit (16 commits, sans migration) est en ligne par la Pull Request n° 14 (26 novembre ; `/api/health` répond `"db":"ok"`). D-178 (trois retouches) est en ligne par la Pull Request n° 15 (26 novembre).

**Chantier IA (D-187, D-189 à D-193, en ligne par la Pull Request n° 22, 27 novembre)** : IA-0 faite (D-187, sans migration) : socle commun `apps/web/server/ai/` (client, modèle par `COACHOS_AI_MODEL`, budget sur tous les tours, cache, repli, simulation), quatre outils en lecture bornés à l’espace, interrupteur par espace et modèle dans Paramètres › IA, Anthropic sous-traitant dans la notice (v2, à faire relire). IA-1 faite (D-189) : « Dicter ou écrire avec l’IA » dans l’éditeur de séance, proposition en notation relue ligne par ligne, insérée en brouillon. IA-2 faite (D-190) : « Ma méthode en quelques mots » (six champs versionnés) et « Proposer depuis ma bibliothèque », méthode lue par l’IA. IA-3 faite (D-191) : « Programme avec l’IA » pour un élève ou un groupe, relu par le serveur, enregistré en brouillon. IA-4 faite (D-192) : « Demander » sur l’Accueil et dans la palette ⌘K, réponses avec sources et brouillons seulement. IA-5 faite (D-193) : photo ou PDF recopié pour l’import, « Proposer les consignes » d’un exercice. **Chantier IA terminé côté code.** La migration `20261127010000_ai_dictation.sql` est appliquée en ligne (27 novembre). Appel réel à Claude non vérifié (pas de clé). **Prochaine action** : Pull Request de la branche IA (migration déjà en ligne), puis essai réel avec la clé (point 11) ; ensuite « De quoi vendre » (abonnement Stripe).

**Exercices sur machine (D-179, branche `machines-videos`, en ligne (Pull Request n° 16), sans migration)** : bibliothèque des machines (31 machines, 68 exercices, étiquette et vue Basic-Fit), animations dessinées (trois pilotes, « À relire »), fiche de l’exercice dans la séance et en mode « Suivre », notation `4×10 presse 60kg R2'`, séances de la semaine gardées hors ligne. Les 68 exercices ont leur animation, toutes validées par le fondateur le 26 novembre (« Oui, tout validé »). Essai ChatGPT fait, non admis (machine déformée). Suite : Pull Request vers `main` ; numéros des machines Basic-Fit à relever. Détail : [VIDEOS_MACHINES.md](VIDEOS_MACHINES.md).

**À la salle (D-180 à D-182, en ligne (Pull Request n° 16), sans migration)** : tirer vers le bas pour actualiser dans l’app installée (D-180) ; « Machines » dans l’éditeur de séance avec la salle Basic-Fit, exercices touchés dans l’ordre et reliés à la bibliothèque (D-181) ; « Machine prise ? Changer » pendant le suivi : autre ordre, remplacement, exercice en plus, repris dans le retour (D-182). 

**Retours du 26 novembre (D-185, branche `machines-videos`, sans migration, en ligne (Pull Request n° 18))** : logo chrono (CoachOS gardé) ; recherche de machine réparée sur Safari, sans accents et dans n’importe quel ordre ; « Monter / Descendre » retiré des blocs (on glisse la poignée). Contrôlé le 26 novembre : `/api/health` répond `"db":"ok"`, le manifeste en ligne a la couleur `#0E1116` et l’icône servie est le chrono. D-184 est en ligne (Pull Request n° 17).

**Réduire un exercice écrit (D-186, sans migration, en ligne (Pull Request n° 19))** : retour du fondateur ; dans l’éditeur de séance, chevron « Réduire » par carte avec un résumé sur deux lignes, repli automatique à l’ajout, « Tout réduire / Tout déplier » ; libellé D-184 corrigé (« Varier d’une série à l’autre ») ; 23 parcours sur 23 vérifiés par la session qui l’a fait. Contrôlé le 26 novembre : `/api/health` répond `"db":"ok"`.

**Abonnement Stripe en mode test (D-188, en ligne par la Pull Request n° 21, 27 novembre ; migration `20261127000000` appliquée en ligne par le fondateur avant la fusion, avec `--include-all` car celle de l’IA était passée avant)** : choix de l’offre, page de paiement et portail Stripe, événements signés, 14 jours de grâce, lecture seule et export ; éteint en production. Vérifié au navigateur avec un faux Stripe local ; reste l’essai avec la vraie clé de test (point 9).

**Centre d’aide (D-194, en ligne par la Pull Request n° 24, 28 novembre, sans migration ; `/api/health` répond `"db":"ok"`)** : 15 articles coach, 7 élève, recherche, ⌘K, liens « Aide » sur Élèves et dans l’éditeur, point d’interrogation de l’élève. Suite de « De quoi vendre » ensuite : mesure du temps gagné sans identité d’élève.

**Échauffement sur machine cardio (D-196, retour du fondateur du 28 novembre, sans migration, en ligne par la Pull Request n° 25 ; `/api/health` répond `"db":"ok"` et `"ai":"claude"`)** : en musculation, « échauffement 10' vélo RPE3 », « 10' tapis 6km/h 5% » ou « 10' marche » deviennent un cardio sur machine, échauffement en tête et retour au calme en fin ; consignes de l’IA program-v2 et dictation-v2 ; l’élève lit « Échauffement » dans la fiche et dans « Suivre ».

**Interrupteur clair ou sombre (D-198, retour du fondateur du 28 novembre, sans migration, en ligne par la Pull Request n° 26 ; `/api/health` répond `"db":"ok"`)** : « Mode sombre » dans le menu du compte du coach, lune ou soleil dans l’en-tête de l’élève ; article d’aide pour chacun.

**Bibliothèque repensée (D-197, D-199, D-201, D-203, D-204, demande du fondateur du 28 novembre, en ligne par la Pull Request n° 28, 29 novembre ; migration `20261128100000_favorites.sql` appliquée en ligne avant la fusion)** : plan en quatre tranches dans [BIBLIOTHEQUE.md](BIBLIOTHEQUE.md), accepté par le fondateur. Fait : nom de l’exercice lisible, recherche d’exercices sans accents, exercice écrit à la main rangé sans quitter la séance (D-197) ; **un seul sélecteur d’exercices** en musculation (D-199) : « Exercice » ouvre mes exercices et les machines ensemble, récents, pastilles par groupe, exercices touchés dans l’ordre, création sur place, aperçu ; **« Partir d’une de mes séances »** en tête d’une nouvelle séance, pour un élève ou un groupe, et **« Bloc tout prêt »** à la place des deux menus de modèles (D-201) ; **favoris** (D-203) : étoile sur les exercices et les séances types, en tête de la bibliothèque et des deux panneaux. **Bibliothèque rangée** (D-204) : une seule recherche pour mes exercices et les machines, pastilles par groupe ; sports et catégories des séances types visibles d’emblée. **Le plan est terminé et en ligne.** Contrôlé le 29 novembre après le déploiement : `/api/health` répond `"db":"ok"`, les deux routes de favoris répondent 401 sans session, « / », `/login` et `/offres` répondent 200. Pas prouvé : la bibliothèque essayée en ligne par le fondateur avec son compte, ni sur un vrai iPhone. Les parcours de bout en bout acceptent `E2E_PORT` quand le port 3100 est pris par une autre copie de travail.

**Finition de la bibliothèque (D-205, demande du fondateur du 30 novembre, sans migration, en ligne par la Pull Request n° 30, 30 novembre)** : une petite image pour chaque exercice (dessin de la machine, sinon pictogramme du groupe) dans le sélecteur, la carte de la séance et la bibliothèque ; « Changer » à côté du nom dans la carte ; machines repliées tant qu’on ne cherche rien ; sommaire sur la page Séances types. Suite possible, sur demande : dessins propres aux 34 exercices de départ (animations à relire).

**Journée réelle (D-202, plan D-200 étape 2, sans migration, branche `fluidite-quotidienne`, attend sa Pull Request)** : répondre à un retour le traite et passe au suivant ; « à préparer » ne regarde que les 7 jours après aujourd’hui ; Accueil corrigé (majuscule, « Dans les 7 jours ») ; plus de case « Intensité — libre ».

**IA-6 : réponse proposée à un retour (D-206, demande du fondateur du 30 novembre, sans migration, en ligne par la Pull Request n° 30, 30 novembre ; contrôlé : `/api/health` `"db":"ok"`, les deux routes répondent 401 sans session)** : sur la page d’un retour, « Proposer une réponse (IA) » écrit un brouillon à relire dans le ton du coach, avec « À vérifier » et « Piste pour toi » pour lui seul ; le coach corrige et envoie, ou écarte. L’issue de chaque proposition est comptée dans Paramètres › IA (première mesure du temps gagné). Suite proposée : la semaine suivante proposée d’après les retours, puis l’IA dans le sélecteur d’exercices (« Décris ta séance »).

**Conseils de position et gainage (D-209, demande du fondateur du 30 novembre, en ligne par la Pull Request n° 31, 30 novembre ; migration additive `20261130100000_exercise_tips.sql` appliquée)** : deux ou trois conseils de position (« dos plaqué au dossier », « expire en poussant ») pour chacun des 152 exercices du catalogue (départ, machines, nouveaux), en encadré « Position » sur la fiche de l’élève et visibles d’emblée en mode « Suivre » ; le coach les réécrit ou les efface dans sa bibliothèque, ses consignes ne sont jamais touchées. 50 exercices de gainage et au poids du corps ajoutés (muscles, niveau, consignes), trouvés sans accents dans le sélecteur (« Catalogue CoachOS ») et dans Bibliothèque › Exercices. Vérifié : tests, typecheck, construction, parcours (coach 1440, élève 390), migration en ligne (« Finished supabase db push. »). Non vérifié : l’écran en ligne.

**Un dessin pour chaque exercice de musculation (D-207, demande du fondateur du 30 novembre, sans migration, en ligne par la Pull Request n° 32, 30 novembre)** : les 34 exercices de départ (squat, fentes, pompes, gainage, kettlebell…) ont leur dessin, avec le moteur des machines ; vignettes recadrées sur la silhouette. Ils sont « À relire » : les élèves ne voient leur animation qu’après validation du fondateur (point 14). Seuls les exercices créés par le coach gardent le pictogramme de leur groupe. **Les navigateurs de test de Playwright ont disparu du Mac le 30 novembre** (sans doute un nettoyage des caches) : parcours de bout en bout non rejoués pour cette tranche, à réinstaller (`npx playwright install chromium`, sur accord du fondateur).

**Kilos sur machine (D-208, retours du fondateur du 30 novembre, sans migration, en ligne par la Pull Request n° 32, 30 novembre)** : charge en boutons visibles ; l’élève note ses kilos réels pendant « Suivre » (repris d’une série à l’autre, « comme la dernière fois ») ; « Faite » les emporte ; courbe par exercice dans Progression.

**Suivre à la salle (D-210, retours du fondateur du 30 novembre, sans migration, en ligne par la Pull Request n° 34, 30 novembre ; déploiement Vercel terminé, `/api/health` ok)** : bip 5 s avant la fin d’une récup ; repos libre proposé entre deux séries enchaînées sans repos (« C’est reparti » quand l’élève veut, ou « Me prévenir dans 1 min ») ; le nom d’un exercice ne porte plus ni répétitions ni kilos (lecture remise en ordre, éditeur qui range la dose dans ses champs, consignes IA v3).

**« Une idée, un souci ? » (D-211, plan D-200 étape 2, en ligne par la Pull Request n° 36, 30 novembre ; migration additive `20261130200000_product_feedback.sql` appliquée ; déploiement Vercel terminé, `/api/health` ok)** : coachs (menu du compte, ⌘K, Aide) et élèves (Aide) écrivent à l’équipe CoachOS ; le message garde la page d’origine, l’espace, le rôle vérifié et l’appareil ; le fondateur les lit sur `/fondateur` (variable `COACHOS_FOUNDER_EMAILS`) et reçoit un e-mail par message.

**Journée réelle jouée (D-212, plan D-200 étape 2, sans migration, en ligne par la Pull Request n° 39, 1er décembre ; `/api/health` ok)** : boucle coach (1440 px) et élève (390 px) jouée en démonstration ; « En partie » et « Pas faite » disent pourquoi en un toucher (et ce qui a changé), lisible dès la file du coach ; réponses rapides selon l’état (plus de « Bravo ! » sous une séance pas faite) ; sport habituel proposé pour une nouvelle séance sans bilan ; « plus aucun retour à traiter » après le dernier. Ses deux réponses sont faites (D-215, ci-dessous).

**Sensation et prénom (D-215, choix du fondateur après D-212, sans migration, en ligne par la Pull Request n° 43, 1er décembre ; `/api/health` ok)** : sans VMA ni FTP, chaque zone d’une séance porte sa sensation (« tu parles par bouts de phrase ») ; l’élève lit « Marine · Atelier Endurance » dans ses échanges.

**« Mon cycle » (D-213, demande du fondateur du 1er décembre, en ligne par la Pull Request n° 38, 1er décembre ; migration additive `20261201200000_athlete_day_flags.sql` appliquée avant la fusion)** : recherche et options dans [CYCLE.md](CYCLE.md), choix du fondateur « Sur son téléphone ». L’élève suit son cycle dans Programme › « Mon cycle » (règles, ressenti, prévision, ses jours difficiles à côté de ses séances, signal doux vers un médecin) ; le carnet reste dans le navigateur de son téléphone. Si elle le décide, son coach voit « Pas de grosse séance » ces jours-là (calendrier, éditeur, séance de groupe), jamais la raison. Politique de confidentialité v4 (à faire relire). Vérifié : tests, typecheck, construction, 45 parcours ; contrôlé en ligne le 1er décembre après le déploiement : `/api/health` répond `"db":"ok"`, la politique affiche la version 4, la route des jours signalés répond 401 sans session et « Mon cycle » renvoie vers la connexion. Non vérifié : l’essai réel sur un iPhone.

**Séances écrites sans RPE (D-233, choix du fondateur du 2 décembre, sans migration, en ligne par la Pull Request n° 65 ; contrôlé : contrôles GitHub verts, suite complète des parcours comprise, Vercel déployé, `/api/health` ok ; Vercel n’avait pas lancé la mise en ligne après la fusion, cause inconnue : lancée à la main par « Create Deployment » sur `main`)** : en endurance, zones pour les intermédiaires et les confirmés, mots pour les débutants (très facile à vite = Z1 à Z7) ; en musculation « effort 7/10 » ; « marche » et « trot » lus sans guillemets ; l’IA suit le niveau ; l’élève lit « récupération 1 min · marche ». 726 tests, typecheck, lint, construction, parcours `ecriture-sans-rpe` verts ; suite complète 57 sur 58 (`bibliotheque-apercu` instable, hors tranche). À essayer par le fondateur : redemander à l’IA le programme de sa capture.

**Séances types par niveau et séances CoachOS (D-214, demande du fondateur du 1er décembre, sans migration, **en ligne** par la Pull Request n° 42, 1er décembre ; contrôlé après le déploiement : `/api/health` répond `"ok":true`, la route de copie `POST /templates/coachos` répond 401 sans session et 403 depuis une autre origine)** : niveau (Débutant, Intermédiaire, Confirmé ou tous) sur chaque séance type ; « Ajouter aussi à mes séances types » en enregistrant la séance d’un élève, niveau de l’élève proposé ; « Partir d’une séance type » avec deux onglets (mes séances, séances CoachOS), filtre par niveau réglé sur l’élève ; 50 séances CoachOS de musculation en lecture seule (full body, haut/bas, push-pull-legs, split, force, hypertrophie, circuits, coureurs, gainage), utilisables telles quelles ou copiées pour être modifiées. Deux défauts de lecture de la notation corrigés (« Hip thrust », note après une tenue en secondes). **Correction du 2 décembre (sans migration, en ligne par la Pull Request n° 60 ; contrôlé : Vercel déployé, `/api/health` ok, contrôles GitHub verts, suite complète des parcours comprise)** : sources et repères des séances CoachOS rectifiés, consignes trop affirmatives adoucies (deux séances coureur, gainage du dos), niveau du coach suivi par le générateur de programme et testé. 720 tests, typecheck, lint, construction et les parcours `seances-coachos`, `seance-type` et `boucle` verts. Les copies et séances déjà créées gardent l’ancien texte. **Ajustement du 2 décembre (sans migration, en ligne par la Pull Request n° 62 ; contrôlé : Vercel déployé, `/api/health` ok, contrôles GitHub verts, suite complète des parcours comprise)** : « Initiation à la force » passe de 4 × 6 à 3 × 8 (choix du fondateur), test ajouté ; 720 tests, typecheck, lint, construction, parcours `seances-coachos` et `seance-type` verts ; séance vue côté coach et côté élève à 1440 et 390 px.

**Lien d’invitation unique (D-217, demande du fondateur du 1er décembre, branche `claude/lien-invitation`, migration appliquée en ligne le 1er décembre, **en ligne** par la Pull Request n° 47, 1er décembre ; contrôlé : `/rejoindre` répond 200, `/api/health` `"db":"ok"`, la route d’arrivée répond 401 sans session)** : Élèves › « Ton lien d’invitation » : un seul lien par espace, à copier ou partager (WhatsApp, feuille de partage du téléphone). L’élève l’ouvre, crée son compte (adresse et mot de passe) ou se connecte, coche la politique de confidentialité et arrive chez son coach, sans rien à saisir pour le coach ; pas de doublon s’il rouvre le lien ; « Mettre en pause » ou « Changer de lien » ; le coach est prévenu (notification, Accueil, étiquette « Arrivé·e par ton lien »). Le compte est créé vérifié : ni le domaine ni « Confirm email » ne bloquent. L’invitation élève par élève reste. Migration additive `20261201300000_join_links.sql`. Vérifié : 688 tests, typecheck, construction, parcours `lien-espace` et 10 voisins ; coach et élève vus à 1440 et 390 px. Non vérifié : en ligne.

**Prévenir le coach à chaque arrivée (D-218, retour du fondateur du 1er décembre, sans migration, **en ligne** par la Pull Request n° 49, 1er décembre ; `/api/health` `"db":"ok"`)** : l’e-mail et le rappel d’une arrivée par le lien partent tout de suite (ils attendaient l’action suivante d’un autre) ; l’arrivée part aussi par e-mail ; la carte du lien dit comment activer les rappels sur le téléphone.

**Graphique de progression par sport (D-220, retour du fondateur du 1er décembre, sans migration, **en ligne** par la Pull Request n° 52, 1er décembre ; `/api/health` `"db":"ok"`)** : carte « Ton activité » façon Strava en tête de Progression (élève) et « Activité par sport » dans le dossier de l’élève (coach) : puces de sport, 4 semaines, 3 mois ou 1 an, barres par semaine, total et écart à date, détail de la semaine touchée. Vérifié en local (démo, 390 et 1440 px, clair et sombre) ; choix du fondateur appliqués par **D-224** (branche `claude/progression-sports-separes`, à fusionner) : trail, triathlon et duathlon ont chacun leur puce, séries par défaut en musculation ; dénivelé attendu avec Strava et Garmin.

**Accueil du coach plus court (D-219, retours du fondateur du 1er décembre, branche `accueil-compact`, sans migration)** : une ligne de gestes (« Ajouter un élève », « Tâche », « Rendez-vous », « Demander à l’IA »), un seul panneau ouvert à la fois. « Ajouter un élève » ouvre le lien d’invitation prêt à copier. « À faire » montre une ligne par tâche avec son action principale ; un toucher déplie le détail. L’assistant s’appelle CoachOS (« Demander à CoachOS ») et reste replié jusqu’à ce qu’on l’ouvre. Vérifié : tests, typecheck, construction, parcours ; coach à 1440 et 390 px.

**Retours du fondateur du 1er décembre encore à traiter, une conversation chacun** :
- élève : le personnage de présentation saute pendant une transition ; le guide d’installation iPhone montre « … » au lieu du bon bouton ; la voix du suivi (celle du fondateur, et la voix enregistrée du coach) ;
- élève : graphique dans « Progression », avec le choix du sport, inspiré de Strava ;
- coach : bibliothèque (ouvrir une séance, voir ses exercices, la modifier, la renommer, déplacer un exercice) et calendrier (glisser une séance vers un autre jour).
La notification d’arrivée par le lien est réglée par D-218.

**Score d’endurance (D-238, branche `score-endurance`, commit local, à pousser et fusionner, sans migration)** : carte en haut de Progression chez l’élève et dans le dossier du coach ; un chiffre sur 100, un mot, l’écart sur 4 semaines, une petite courbe. Basé sur le programme suivi, sans RPE ni montre. Vérifié : 755 tests, typecheck, construction, 63 parcours sur 63, droits testés. Vu élève et coach à 390 et 1440 px, clair et sombre, sur données fictives. Prochaine action : le fondateur l’essaie et dit s’il veut aussi le voir sur Aujourd’hui.

**Programme avec l’IA, demande longue (D-239, en ligne par la Pull Request n° 69, sans migration)** : la demande du coach passe à 10 000 caractères ; un texte long de l’IA ne fait plus rejeter le programme ; message clair et champ fautif journalisé.

**Programme avec l’IA, modifier (D-240, en ligne par la Pull Request n° 70, sans migration)** : sous le brouillon, « Modifier avec l’IA » donne des informations en plus ou demande des changements ; l’IA repart du programme relu (retouches comprises) et rend la version suivante.

**Programme avec l’IA, vue d’ensemble (D-241, en ligne par la Pull Request n° 71, écran seulement)** : totaux et volume par semaine en tête, une ligne par séance (jour, titre, durée), détail et correction en touchant la séance.

**Programme avec l’IA, ligne non lue (D-242, en ligne par la Pull Request n° 72)** : une ligne non lue reste dans la séance, « à corriger », et bloque l’enregistrement ; consigne après une répétition et « 3×10' Z4 R2' » lus ; consigne de l’IA `program-v7`.

**Programme avec l’IA, couleurs d’intensité (D-243, en ligne par la Pull Request n° 73, écran seulement)** : barres de semaine empilées endurance, spécifique, intense, renforcement, avec pourcentages écrits par semaine.

**Objectif de l’élève et « Créer son programme » (D-244 à D-247, branche `claude/objectif-eleve`, migration `20261204100000_goal_guided.sql` à appliquer avant la fusion)** : objectif guidé (général, ou précis et daté avec distance et chrono visé) dans le bilan et le profil ; « Analyser l’objectif » par l’IA à la demande ; écran « Créer son programme » avec trois façons (à la main, bibliothèque, IA préremplie) ; « Dicter » sur les demandes à l’IA. Vérifié : 766 tests, typecheck, lint, droits (analyse : autre espace, élève, élève non affecté), parcours `objectif-programme` (élève à 390, coach à 1440 et 390, photos vues), `ia-programme`, `import-chez-eleve`, `boucle`, `coach-inconnu`, `invitation-lien`, `aa-fluidite`. Non vérifié : dictée vocale (pas de micro ici), construction (Vercel la fait). Prochaine action : le fondateur applique la migration, fusionne, puis essaie avec un élève.

**Donner un programme à un élève (D-237, retour du fondateur du 3 décembre, en ligne, fusion directe dans main à la demande du fondateur, commit ba77eaf, sans migration)** : choix de l’élève au bout de l’import, et bouton « Donner à un élève » dans la bibliothèque. L’import par photos a réussi en ligne chez le fondateur. Vérifié : 738 tests, types, construction, 63 parcours, 1440 et 390 px ; contrôles GitHub (exécution 140), Vercel et santé verts. Non vérifié : écran en ligne et iPhone.

**Contrôles GitHub (D-236, en place, Pull Request n° 68, sans effet sur le site)** : parcours limités à 35 minutes au lieu de 20 ; l’exécution sur main après la n° 67 a été coupée à 20 minutes, sans échec connu.

**Boutons − et + pour l’élève (D-235, en ligne, Pull Request n° 67)** : répétitions et kilos, pendant la séance et dans le retour.

**Import direct chez un élève (D-234, demande du fondateur du 2 décembre, sans migration, en ligne, Pull Request n° 67)** : depuis le calendrier ou la fiche, date de départ, brouillons, puis « Publier » en une fois. Un jour écrit ouvre toujours une séance. **Prochaine action** : la Pull Request, puis un essai sur un vrai élève.

**Import d’un programme depuis plusieurs fichiers (D-232, demande du fondateur du 2 décembre, en ligne, Pull Request n° 64, sans migration)** : photos, captures, PDF, Word, Excel, texte ou zip, plusieurs à la fois, choisis, glissés ou collés ; aperçu et brouillons inchangés. Vérifié en simulation et au navigateur (coach, 1440 et 390 px) ; droits testés (élève et autre espace refusés). Le fondateur a essayé une semaine d’un vrai programme en ligne le 2 décembre : « ça marche », puis le programme entier publié. Non vérifié : photo HEIC.

**Boutons « − » et « + » dans l’éditeur de séance (D-231, retour du fondateur du 2 décembre, en ligne, Pull Request n° 64, sans migration)** : les flèches du navigateur, invisibles sur téléphone, laissent place à de vrais boutons autour de chaque nombre.

**« Mon temps » : le temps gagné mesuré (D-264, plan D-200 étape 3, branche `claude/temps-gagne`, migration `20261207800000_coach_time.sql` appliquée en ligne le 7 décembre)** : un chronomètre du temps actif (onglet visible, pause après 2 min sans geste) sur trois gestes : écrire une nouvelle séance (à la main, séance type, IA), traiter un retour depuis sa page (à la main, réponse IA envoyée), créer un programme (IA, import, selon la méthode). Le coach donne une fois son temps « sans CoachOS » par geste ; Paramètres › Mon temps (et ⌘K) montre le temps gagné du mois, le temps passé, et chaque geste par façon ; `/fondateur` montre les médianes de tous les coachs, sans nom. Aucun élève ni contenu, rien vers l’IA ; politique v6. Le travail en pause du 2 décembre (`focused-faraday-22115b`, comptes du journal × minutes devinées) est remplacé et peut être supprimé. Vérifié : 809 tests (3 ignorés sans Docker), typecheck, lint, construction ; droits testés (élève et coach d’un autre espace refusés, chacun ne relit que ses mesures, matrice des droits) ; parcours `mon-temps` (coach à 1440 et 390 px, photos vues) ; suite complète 74 sur 75, `journee-reelle` vert relancé seul (son « sport habituel » dépend des séances créées avant lui par d’autres parcours, hors tranche). Après fusion de `main` (Pull Request n° 80 puis Strava, n° 81, 7 décembre) : 852 tests, typecheck, construction, parcours `mon-temps`, `strava`, `repondre-traiter` verts (avant Strava : `journee-reelle`, `mes-zones`) ; la branche contient les quatre migrations déjà en ligne, la sienne vient après ; politique de confidentialité v6. Migration en ligne : « Finished supabase db push. » lu par le fondateur le 7 décembre. Non vérifié : `/fondateur` au navigateur (données testées). Prochaine action : le fondateur fusionne la Pull Request (point 00 quaterdecies), puis essaie avec ses vrais gestes et donne ses temps d’avant.

**Plan en vigueur (D-200, validé par le fondateur le 28 novembre)** : utilisable d’abord, vendre ensuite. (1) l’IA essayée sur de vrais usages ; (2) boucle quotidienne sans friction et bouton « Une idée, un souci ? » ; (3) mesure du temps gagné ; (4) notifications, puis Strava et Garmin quand la société existe ; (5) trois à cinq coachs testeurs gratuits ; (6) seulement ensuite paiement, domaine, textes légaux, prix. L’IA réelle répond en ligne depuis le 28 novembre (`"ai":"claude"`).

**Messagerie comme Messenger (D-249, branche `claude/messagerie`, migration `20261206100000`, appliquée en ligne par le fondateur le 6 décembre)** : retour de séance en bulle de l’élève, répondre à un message ou à un retour (survol, balayage, appui long), citation qui ramène au message, réactions emoji, « Vu ». Puis D-253 (sans migration) : ouvrir ou lire une conversation marque ses notifications lues ; un retour traité aussi. Prochaine action : le fondateur fusionne la Pull Request (point 00 decies), puis contrôle `/api/health`.

**« Fait » sur un appel automatique (D-248, branche `tache-faite`, sans migration)** : l’appel de bienvenue et « En parler avec l’élève » se disent faits d’un toucher. Le parcours `journee-reelle` repasse au vert sur `dossier-semaine` (6 décembre).

**Programmes jusqu’à 52 semaines, guillemets, « Publier » (D-250 à D-252, branche `tache-faite`, sans migration)** : l’IA écrit les programmes longs par tranches de 12 semaines ; les notes acceptent "…" et “…” ; après l’enregistrement, « Publier les N séances ». À essayer en ligne avec la vraie IA sur un programme de 20 semaines ou plus.

**Cartes de tâches (D-254, branche `cartes-taches`, sans migration)** : toucher ouvre la tâche ; « Fait », « Plus tard », « Annuler » à droite. Restent, demandés par le fondateur : séance ajoutée par l’élève, course au calendrier, glisser une séance côté élève, créer un programme depuis la semaine de l’élève.

**Séance ajoutée par l’élève (D-255, branche `seance-eleve`, migration `20261206200000` à appliquer en ligne AVANT la fusion)** : l’élève dit le sport fait hors programme ; le coach la voit marquée.

**Semaine dans le dossier, courses, élève qui déplace, nouveau programme (D-256 à D-259, branche `dossier-semaine`, contient D-255 ; migrations `20261206200000` et `20261206210000` à appliquer en ligne AVANT la fusion)** : la vue d’ensemble s’ouvre sur la grille de la semaine ; « Ajouter une course » en trois champs (objectif daté), affichée sur son jour ; l’élève glisse ses séances d’un jour à l’autre, le coach voit « Déplacée par l’élève » ; « Nouveau programme » depuis la semaine de l’élève (D-259). Toutes les demandes du fondateur de cette conversation sont faites.

**Méthode CoachOS pour l’IA de programme (D-261), bilan plus complet (D-262) et « Mes zones » (D-263), branche `claude/methode-ia`, à jour avec `main`, en ligne depuis le 7 décembre (Pull Request n° 79)** : la méthode de Foulée (annexe H du dossier de transmission, `~/Downloads/FOULEE_DOSSIER_TRANSMISSION.md`) et METHODE_FONDATEUR.md deviennent celle de l’IA. Le code calcule un squelette pour un élève en endurance : phases, volume visé, séance longue, qualités, test. La hausse dépend du passé, choix du fondateur : +10 % pour un débutant, beaucoup plus vite pour un ancien pratiquant. L’IA (`program-v9`) écrit dans ce cadre, le serveur signale les écarts sans bloquer, et l’écran montre phase et volume visé par semaine. **Plan validé en trois tranches** : T1 faite ici ; **T2 : bilan plus complet, inspiré du questionnaire de Foulée** (§2.3 et §6.4 du dossier : situation actuelle, passé, chrono ou repère récent, objectif, temps disponible), adapté à chaque sport (course et trail : chrono ; vélo : FTP ou test ; natation : 400 m ; triathlon : chaque sport ; musculation à part), avec des zones estimées d’après le bilan (migration additive : source et date du repère) ; **T3 : « Mes zones » de l’élève** (5 zones pour débutant et intermédiaire, 7 pour confirmé, comme Foulée) et les tests qui les précisent (6 minutes, 5 km, 20 minutes vélo, 400 m nage), résultat validé par le coach en un clic. **T2 faite (D-262)** : le bilan demande en plus le temps des 4 dernières semaines, un repère récent par sport (chrono ou test de 6 minutes, FTP, 400 m ; chaque discipline en triathlon et duathlon) et son ancienneté, le temps du week-end, le goût pour le fractionné, l’investissement, et des épreuves datées propres à chaque sport (cyclosportive, contre-la-montre, 1 500 m, eau libre, triathlon S à XL, duathlon S et M). Les repères estimés (VMA, FTP, CSS) sont proposés au coach dans « Repères d’entraînement », qui les garde d’un geste ; la méthode s’en sert (départ, pas de test de départ, investissement, séance longue du week-end, affûtage selon la durée d’épreuve) et l’IA les lit. Vérifié : voir D-262. **T3 faite (D-263)** : page « Mes zones » de l’élève (Progression › « Voir mes zones »), 5 ou 7 zones selon le niveau, traduites en allure, watts ou allure de nage, et sans repère le test pas à pas ; tests de 6 minutes, 5 km, 20 minutes à vélo, 400 m puis 200 m reconnus au titre, mesure demandée dans le retour, validée par le coach d’un clic (« Mettre la FTP à 228 W ») ; chaque repère garde son origine et sa date. Vérifié : voir D-263. Les trois tranches du plan sont faites et en ligne ; prochaine action : les essais du fondateur (point 00 duodecies).

**Strava relié par l’élève (D-260, branche `claude/strava`, migration `20261207520000_strava.sql` appliquée en ligne par le fondateur le 7 décembre)** : Profil › « Relier mon compte Strava » ; dans « Mon retour », « Depuis Strava » propose la sortie du jour (règles de Foulée) et remplit durée, distance et dénivelé ; le coach lit « Choisie dans son compte Strava » ; « Délier Strava ». Éteint en ligne tant que l’application Strava n’existe pas (variables `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`) ; faux Strava en démonstration. Rien de Strava vers l’IA. Vérifié : 833 tests, typecheck, lint, construction, parcours `e2e/strava.spec.ts` (élève 390 et 1440 px, coach 1440 et 390 px, droits) ; suite complète verte avant la fusion de main du 7 décembre, puis `strava`, `boucle`, `seance-eleve`, `eleve-glisser`, `dossier-semaine`, `mes-zones`, `bilan-complet` et `methode-programme` après les fusions. Non vérifié : un vrai compte Strava (application à créer par le fondateur). Montre : voie Garmin Connect retenue, en attente de l’accès Garmin (point 00 terdecies). Étude complète : règles Strava du 1er juin 2026 et accès Garmin rouvert le 21 octobre 2026, dans D-260.

**Prochaine tranche** : traiter d’abord les retours du fondateur sur l’IA (point 0 ci-dessous), les premiers messages « Une idée, un souci ? » Sinon, étape 3 du plan D-200 : mesure du temps gagné (sans identité d’élève).

**Bibliothèque et calendrier plus directs (D-221, branche `claude/biblio-calendrier-31b2c8`, sans migration, Pull Request n° 53 ouverte, construction Vercel verte)** : clic sur une séance de la bibliothèque → aperçu lisible, « Renommer » sur place, exercices réordonnés à la poignée (doigt, souris, clavier) ; calendrier : glisser au doigt (appui d’un instant), « Déplacer au… » en un toucher, « Publier » juste après le déplacement d’une séance publiée. Prochaine action : le fondateur fusionne la Pull Request n° 53, puis contrôle `/api/health`.

**« Retour » à tout moment (D-265, branche `retour-distance`, sans migration)** : demande du fondateur du 7 décembre. La flèche « Retour » est désormais sur chaque écran des deux espaces, pages principales comprises ; côté coach sur ordinateur, « Retour » se tient en tête de la barre latérale ; Mon compte et les textes légaux l’ont dès qu’on vient de CoachOS. Elle suit le chemin parcouru dans l’application, et sans chemin (notification, page rechargée) monte à la page parente. Vérifié : voir D-265. Prochaine action : fusion par le fondateur (point 00 quaterdecies), après celle de « Mon temps » si elle passe d’abord (je remets alors la branche à jour).

**Distance juste, VMA déduite (D-266, même branche `retour-distance`, sans migration)** : retour du fondateur sur la séance de Laura (« 1,6 km » pour 54 minutes de course). La VMA des estimations vient désormais de ce que l’élève a transmis : VMA du coach, sinon meilleur résultat de l’année, repère du bilan, allure de ses sorties réalisées ; sinon « au moins » au lieu d’un faux « environ ». La fiche du coach dit d’où vient le chiffre. Vérifié : voir D-266.

**Publier les brouillons : une séance, la semaine, tout le programme (D-269, branche `claude/publier-brouillons`, sans migration)** : retours du fondateur du 7 décembre (fiche d’Eva, calendrier). Sur la fiche (vue d’ensemble) comme au calendrier, au-dessus de la semaine : « Publier la semaine (N brouillons) » et « Publier tout le programme (N brouillons) », chacun avec une confirmation (combien, pour qui, quelles dates, liste par jour ou par semaine) ; une séance seule par ⋯ › « Publier pour … ». L’élève reçoit une seule notification par lot ; la route `publishBatch` accepte 400 séances au lieu de 50. Entre les flèches de semaine, la semaine affichée est écrite (« Dans 3 semaines ») et « Revenir à cette semaine » vient à part (calendrier, fiche, semaine d’un groupe). Vérifié : 859 tests, typecheck, lint, construction, droits, parcours `publier-brouillons` (coach à 390 et 1440 px, élève à 390 px) et neuf parcours voisins. Non vérifié : en ligne. Prochaine action : le fondateur fusionne (point 00 quindecies).

**« Renseigner la VMA » de quatre façons (D-270, branche `claude/vma-renseigner`, qui contient `retour-distance` et `main` ; migration additive `20261207900000_vma_sources.sql` à appliquer en ligne AVANT la fusion)** : demande du fondateur du 7 décembre (la tâche n’offrait que « Plus tard »). « Renseigner » sur la tâche (dossier de l’élève et Accueil) et dans « Repères d’entraînement » : prévoir un test (brouillon « Test 6 minutes » ou « Test 5 km » au premier jour libre, puis « Publier le test »), une course récente (VMA et formule, avis de l’IA sur cette seule course), ses entraînements (sorties transmises, calcul de D-266, rien vers l’IA), à la main. Rien sans « Mettre la VMA à … » ; la VMA garde origine, date et justification ; la tâche se ferme. Vérifié : voir D-270.

**Accueil du coach en tuiles (D-271, en ligne par la Pull Request n° 86, 7 décembre, sans migration)** : le brief en tuiles chiffrées, « Ajouter » en une rangée de quatre tuiles au téléphone, « Demander à CoachOS » en barre, Relances vide sur une ligne. Avis du fondateur : « c’est top ».

**Messages et retours dans la même boîte (D-272, en ligne par la Pull Request n° 87, 7 décembre, sans migration)** : demande du fondateur du 7 décembre. Navigation « Messages » (plus « Retours ») ; l’élève dont un retour attend en tête de la liste ; dans sa conversation, « Répondre » (qui traite), « Traité », « Détail » sous chaque retour non traité ; la file reste par « Traiter les retours à la suite » ; une seule tuile « Messages » sur l’Accueil. Vérifié : 888 tests (3 ignorés sans Docker), typecheck, lint, les 61 fichiers de parcours en trois lots : 86 passés, 1 échec passager (`messagerie`, passé ensuite trois fois, dont une dans le même lot rejoué). Non vérifié : construction (Vercel). Prochaine action : le fondateur fusionne et essaie avec un vrai retour ; suite possible, sur demande : filtre « À traiter » dans la liste, réponses rapides et réponse de l’IA directement dans la conversation.

**Vocal lisible sur iPhone, réponses et IA sous le retour (D-273, en ligne par la Pull Request n° 88, 7 décembre, sans migration)** : la route du vocal répond aux plages d’octets (Safari l’exige) ; le lecteur dit quand il ne peut pas lire ; « Répondre » sous un retour ouvre les phrases toutes faites, la réponse de l’IA et le texte libre. Non vérifié : lecture sur un vrai iPhone ; suite complète des parcours.

**Ma méthode, du général au particulier (D-275, branche `claude/methode-niveaux`, Pull Request n° 89 à fusionner, sans migration)** : méthode générale et grands principes, puis les quatre niveaux, puis les sports ; « Partir d’un exemple » ; l’IA les lit. Non vérifié : suite complète des parcours, effet avec la vraie IA.

**Élève, « Séance faite ? » et Strava en un geste (D-276, branche `claude/retour-strava-visible`, Pull Request n° 90 à fusionner, écran seulement)** : sous la durée de la séance, « Depuis Strava » (si relié) et « J’ai fait ma séance » ; « Depuis Strava » ouvre le retour sur « Faite » avec la liste des sorties. Ma méthode (D-275) est en ligne par la Pull Request n° 89.

**Calendrier (D-274, demandé le 7 décembre, passé après « Ma méthode » à la demande du fondateur ; à reprendre)** :
1. **Choix d’entrée** : commencé sur la branche `claude/calendrier-choix` (poussée, sans Pull Request, sans tests) : onglet « Le mien » (`/calendar/moi` : rendez-vous, créneaux, échéances, séances publiées et courses de tous les élèves, jour par jour), sélecteur « Calendrier de » (moi, un élève, un groupe) sur les trois pages. Reste : test des droits de `coachWeekOverview`, parcours à 390 et 1440 px, photos, décision, Pull Request ; la branche part d’avant D-275 (à rebaser sur `main`).
2. **Google Agenda dans les deux sens** (choix du fondateur : « le chantier long, c’est plus efficace »), côté coach et côté élève. À prévoir : application Google à créer par le fondateur (comme Strava) ; en mode « Testing », 100 testeurs au plus et autorisation à refaire tous les 7 jours ; pour la vraie vie, validation par Google (portée d’agenda dite sensible), qui demande un site, une page de confidentialité et un domaine vérifié. Code à écrire comme Strava (D-260) : jetons chiffrés et correspondance séance ↔ événement (migration additive), faux Google pour les parcours, interrupteur éteint tant que les clés manquent.

### Pour le fondateur

Liste unique, dans l’ordre d’utilité. Pour chaque point : ce que c’est, pourquoi, ce que ça débloque, le temps, les clics. Tout le reste avance sans toi.

00 duovicies. **Élève : « Séance faite ? » et Strava en un geste (D-276)** · 2 minutes · sans migration.
   - Fusion : https://github.com/melottej7/CoachOS/pull/90 › **« Merge pull request »** › **« Confirm merge »**.
   - À essayer avec ton compte élève de test : la séance du jour › sous la durée, **« Depuis Strava »** › choisis ta sortie › « Envoyer ». Si la liste est vide, dis-moi le jour et l’heure de ta sortie Strava.

00 unvicies. **En ligne depuis le 7 décembre (Pull Request n° 89) : Ma méthode, du général au particulier (D-275)** · il ne reste qu’à la remplir.
   - À essayer : Bibliothèque › Ma méthode › **« Partir d’un exemple »** › corrige avec tes mots › ajoute tes sports › **« Enregistrer »**.
   - Dis-moi si tu veux aussi un tableau niveau × sport, ou si niveau d’un côté et sport de l’autre te suffit.

00 vicies. **En ligne depuis le 7 décembre (Pull Request n° 88) : vocal lisible sur iPhone, réponses et IA sous le retour (D-273)** · il ne reste qu’à essayer.
   - À essayer sur ton iPhone : la conversation d’Eva › le vocal de 0:42. S’il ne joue toujours pas, le lecteur l’écrit dessous : dis-le-moi, avec le téléphone d’Eva (iPhone ou Android).

00 novodecies. **En ligne depuis le 7 décembre (Pull Request n° 87) : messages et retours dans la même boîte (D-272)** · il ne reste qu’à essayer.
   - Fusion : **faite le 7 décembre** (Pull Request n° 87).

00 octodecies. **En ligne depuis le 7 décembre (Pull Request n° 86) : Accueil du coach en tuiles (D-271)** · il ne reste qu’à essayer.
   - Fusion : **faite le 7 décembre** (Pull Request n° 86).
   - À essayer sur ton téléphone : l’Accueil. En haut, une tuile par chose à traiter ; sous « Ajouter », Élève, Séance, Tâche, RDV ; puis la barre « Demander à CoachOS ».

00 septdecies. **« Renseigner la VMA » de quatre façons (D-270), qui fait passer aussi « Retour » et la distance juste (D-265 à D-268, point 00 sexdecies)** · 5 minutes · **la migration d’abord, la fusion ensuite** (sinon enregistrer une VMA casse en ligne).
   - Avant toi : la branche `claude/vma-renseigner` (Pull Request n° 84) contient `retour-distance` en entier (Pull Request n° 85) et `main` (donc « Publier les brouillons », n° 83) ; conflits levés et poussée le 7 décembre.
   - Migration (Terminal) : `cd ~/Downloads/CoachOS/.claude/worktrees/vma-renseigner && npx supabase db push --remote --yes` ; seule `20261207900000_vma_sources.sql` doit être listée ; attends « Finished supabase db push. ».
   - Fusion : **faite le 7 décembre** (Pull Request n° 84, lue dans `main` ; elle a fait passer D-265 à D-268 en même temps).
   - Ensuite : la Pull Request n° 85 (`retour-distance`) n’a plus rien à apporter. GitHub la marque normalement fusionnée d’elle-même ; sinon, ouvre-la › **« Close pull request »**.
   - À essayer : Accueil ou dossier d’Eva › « Renseigner la VMA · Eva delbecque » › **« Renseigner »** ; essaie « Course récente » (10 km en 45:00 donne 15,7 km/h et sa formule, « Demander l’avis de l’IA » en option), « Ses entraînements », « Prévoir un test » ou « À la main ». « Mettre la VMA à … » ferme la tâche ; Progression › Repères d’entraînement dit d’où vient le chiffre.

00 sexdecies. **« Retour » sur chaque écran (D-265), distance juste grâce à la VMA déduite (D-266), nom du bloc cardio rempli (D-267), séance dictée à l’IA qui ne tombe plus en erreur (D-268)** · 2 minutes · sans migration, rien à faire dans le Terminal.
   - Fusion : **avec la Pull Request n° 84** (`claude/vma-renseigner`, point 00 septdecies), qui contient cette branche ; la n° 85 est alors à fermer si GitHub ne la marque pas fusionnée.
   - À essayer sur ton téléphone : ouvre Élèves, puis un élève, puis Mon compte ; la flèche en haut à gauche te ramène pas à pas jusqu’à l’Accueil. Sur ordinateur, « Retour » est en haut de la barre de gauche. Puis rouvre la séance de Laura : si elle a un résultat, un bilan avec chrono ou des sorties avec distance, la durée et la distance comptent toute la séance, et la ligne sous les chiffres dit d’où vient sa VMA ; sinon « au moins ». Le plus juste reste de fixer sa VMA dans son dossier. Enfin, ajoute un bloc « Cardio » : le nom « Vélo elliptique » est déjà écrit, et suit la machine que tu choisis. Et redis ta phrase « 4 machines pour les jambes et 2 exos abdos en gainage » à « Dicter ou écrire avec l’IA » : elle propose six exercices avec séries et récupération, à relire avant d’insérer.

00 quindecies. **En ligne depuis le 7 décembre (Pull Request n° 83) : publier les brouillons d’un élève d’un coup (D-269)** · 2 minutes · il ne reste qu’à essayer.
   - Fusion : **faite le 7 décembre** (Pull Request n° 83).
   - À essayer en ligne : la fiche d’Eva › Vue d’ensemble › au-dessus de sa semaine, **« Publier la semaine (4 brouillons) »** › relis la liste › **« Publier 4 séances »**. Puis **« Publier tout le programme »** pour le reste. Pour une seule séance : ⋯ sur la séance › **« Publier pour Eva… »** › **« Publier »**.
   - Entre les flèches de semaine, tu lis maintenant la semaine affichée (« 28 déc. – 3 janv. 2027 · Dans 3 semaines ») ; le bouton s’appelle **« Revenir à cette semaine »**.

00 quaterdecies. **En ligne depuis le 7 décembre (Pull Request n° 82) : « Mon temps », le temps que CoachOS te fait gagner (D-264)** · 2 minutes · il ne reste qu’à essayer.
   - Migration : **faite le 7 décembre** (`20261207800000_coach_time.sql`, « Finished supabase db push. » lu dans le Terminal).
   - Fusion : **faite le 7 décembre** (Pull Request n° 82).
   - À essayer en ligne : écris une séance, traite un retour, puis Paramètres › **Mon temps** › pour chaque geste, ton temps sans CoachOS en minutes › « Enregistrer ». Le temps gagné du mois s’affiche. Sur `/fondateur`, en bas : « Temps des coachs ».

00 terdecies. **Strava et montre Garmin (D-260)** · fusionné le 7 décembre (Pull Request n° 81), le reste à ton rythme.
   - Fusion : **faite le 7 décembre** (Pull Request n° 81).
   - Migration : **faite le 7 décembre** (`20261207520000_strava.sql` seule listée, puis « Finished supabase db push. » lu dans le Terminal).
   - Créer l’application Strava (quand tu veux l’essayer avec un vrai compte) : https://www.strava.com/settings/api › Application Name `CoachOS` (le mot « Strava » est interdit dans le nom) › Category `Training` › Website `https://coach-os-xi-kohl.vercel.app` › Authorization Callback Domain `coach-os-xi-kohl.vercel.app` (sans https ni chemin) › une icône › coche l’accord d’API (c’est toi qui l’acceptes) › **« Create »**. Copie **Client ID** et **Client Secret** (« show ») dans Vercel › Environment Variables : `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` (**Sensitive**) › **« Redeploy »**. Contrôle : `/api/health` affiche `"strava":"live"`. Si Strava demande un abonnement payant, dis-le-moi avant de payer.
   - Strava limite l’application à quelques athlètes (10 au plus sans son accord) et interdit de faire payer un service qui en dépend : avant de vendre ou de dépasser 10 élèves reliés, envoie l’e-mail préparé à developers@strava.com (texte dans les notes de cette conversation ; je te le redonne sur demande).
   - Montre Garmin : décide au nom de qui demander l’accès Garmin (ta société, ou toi comme indépendant avec numéro d’entreprise). Il faut aussi un site public et la page de confidentialité (le nom de domaine du point 4 aide). Dis-moi le nom : je te guide sur le formulaire de Garmin ce jour-là. Ensuite, la séance publiée arrivera seule sur la montre par l’app Garmin Connect.
   - À essayer en démonstration dès maintenant (localhost:3000/demo, Camille) : Profil › « Relier mon compte Strava » › « Autoriser » (faux Strava) › une séance du jour › « Mon retour » › « Depuis Strava ».

00 duodecies. **En ligne depuis le 7 décembre (Pull Request n° 79) : méthode de Foulée dans l’IA de programme, bilan plus complet et « Mes zones » (D-261 à D-263)** · 5 minutes · il ne reste qu’à essayer.
   - Migration et fusion : **faites le 7 décembre** (migrations `20261206400000` et `20261207100000`, Pull Request n° 79) ; la branche `claude/methode-ia` peut être supprimée.
   - À essayer (bilan) : un élève en triathlon ou en vélo › Profil › « Mettre à jour mon bilan » : les nouvelles questions (temps récent, repère récent, week-end, fractionné, investissement) ; puis, côté coach, sa fiche › Progression › « Garder ces repères estimés ».
   - À essayer : un élève en course avec un objectif daté › « Créer son programme » › « Préparer avec l’IA » › 12 semaines. Chaque semaine affiche sa phase (Tremplin, Semaine allégée, Spécifique, Affûtage) et le volume visé ; ouvre « Méthode CoachOS : les repères de ce programme ».
   - À essayer (zones) : un élève › Progression › « Voir mes zones ». Puis crée-lui une séance de vélo titrée « Test 20 minutes (FTP) » (ou « Test 6 minutes », « Test 400 m puis 200 m (CSS) ») ; il note sa mesure dans son retour, et dans Retours tu cliques « Mettre la FTP à … ».
   - Dis-moi si la hausse te paraît juste pour tes élèves, quelles alertes « Méthode · … » te semblent utiles ou de trop, et si 5 zones pour les débutants te conviennent.

00 undecies. **En ligne depuis le 7 décembre (Pull Request n° 77) : D-248, D-250 à D-252, D-254 à D-259** · 2 minutes sur ton téléphone · il ne reste qu’à essayer.
   - Une seule branche à publier : `dossier-semaine` (elle contient aussi `tache-faite`, `cartes-taches` et `seance-eleve`, devenues inutiles).
   - Migration : **faite le 7 décembre** (`20261206200000` et `20261206210000` listées puis « Finished supabase db push. » ; relancée depuis `dossier-semaine` : « Remote database is up to date. »).
   - Fusion : **faite le 7 décembre** (Pull Request n° 77) ; les branches `tache-faite`, `cartes-taches`, `seance-eleve` et `dossier-semaine` peuvent être supprimées.
   - À essayer en ligne : Accueil (cartes de tâches), dossier d’un élève (sa semaine), calendrier (« Ajouter une course », « Nouveau programme »), côté élève Programme (glisser une séance), un programme IA de 20 semaines.

00 decies. **Messagerie comme Messenger (D-249)** · 5 minutes · **la migration d’abord, la fusion ensuite** (sinon les conversations cassent en ligne).
   - Migration : **faite le 6 décembre** (`20261206100000_message_replies_reactions.sql`, « Finished supabase db push. » lu dans le Terminal).
   - Ensuite seulement : fusionne la Pull Request de la branche `claude/messagerie`.
   - À essayer sur ton téléphone : Échanges › balaie une bulle vers le centre (ou appui long › « Répondre ») ; appui long › ❤️ ; sur ordinateur, survole une bulle. Puis ouvre une conversation depuis Messages (pas depuis la cloche) : ses notifications passent en lu (D-253).

00 nonies. **Objectif de l’élève et « Créer son programme » (D-244 à D-247)** · 5 minutes · **la migration d’abord, la fusion ensuite** (sinon la page de profil casse en ligne).
   - Migration : sur ton ordinateur, dossier du projet à jour (`git pull`), puis dans le Terminal `npx supabase db push --remote` ; attends « Finished supabase db push. » (`20261204100000_goal_guided.sql`).
   - Ensuite seulement : fusionne la Pull Request de la branche `claude/objectif-eleve`.
   - À essayer : un élève › « Créer son programme » › « Analyser l’objectif » › « Préparer avec l’IA » ; « Dicter » sur la demande.

00 octies. **Retouches de la nuit en ligne (D-229, D-230, Pull Request n° 58, 2 décembre)** · 2 minutes sur ton téléphone · à essayer : dans « Suivre », sur l’échauffement, « Machine prise ? Changer » › « Une autre machine ? » › Rameur ; et « Ajouter un élève » › le fuseau en clair (« Belgique · Bruxelles »).

00 septies. **Audit d’usage : sept tranches en ligne (D-225 à D-228, Pull Request n° 56, 1er décembre)** · 5 minutes sur ton téléphone · à essayer : Aujourd’hui (la séance avant « Faite ? »), l’avatar (Profil avec « Ton bilan », Apparence, Se déconnecter), une séance écrite en texte avec « presse » et « tirage » puis « Les ranger » et « Enregistrer et publier », « Suivre » (plus d’onglets, pause et Suivant en bas), Élèves (la liste d’abord). Dis-moi ce qui accroche : chaque point a sa décision (D-225 à D-228) et se retouche sans migration.

00. **Lien d’invitation (D-217)** · migration et Pull Request n° 47 **faites le 1er décembre** · reste à l’essayer (10 minutes) · débloque : tes élèves s’inscrivent eux-mêmes avec un seul lien, **sans attendre le nom de domaine** (ton amie du point 4 peut s’inscrire dès la mise en ligne).
   - Migration : **faite le 1er décembre** (`20261201300000_join_links.sql`, « Finished supabase db push. » lu dans le Terminal).
   - À essayer en ligne : Élèves › « Créer mon lien d’invitation » › « Copier le lien » ; ouvre-le sur ton téléphone en navigation privée et inscris-toi avec une autre adresse ; tu dois voir la notification et la ligne sur ton Accueil, puis retirer cet élève d’essai.
   - En local seulement (si tu essaies sur localhost:3000) : Docker ouvert, puis `npm run supabase:migrate`.

00 bis bis. **Alerte sur ton téléphone à chaque nouvel élève (D-218)** · 3 minutes, c’est en ligne (Pull Request n° 49) · iPhone : CoachOS installée sur l’écran d’accueil et ouverte depuis son icône › 🔔 Notifications › **« Activer les rappels sur cet appareil »** › accepte. Sans cela, tu es prévenu dans CoachOS et par e-mail seulement. Puis inscris un élève d’essai par ton lien : l’alerte doit arriver dans la minute.

00 quater. **Fusionner puis essayer D-221 (aperçu de la bibliothèque, glisser au doigt)** · 1 minute + 5 minutes · https://github.com/melottej7/CoachOS/pull/53 › **« Merge pull request »** › **« Confirm merge »** (aucune migration) ; après la mise en ligne : Bibliothèque › touche le nom d’une séance : l’aperçu s’ouvre ; crayon = renommer ; poignée ⠿ = changer l’ordre. Calendrier, sur ton iPhone : appuie un instant sur une séance, puis glisse-la sur un autre jour ; ou ⋯ › « Déplacer au… ». Dis-moi si l’appui long est trop court ou trop long.
00 sexies. **Graphique de progression (D-220, D-224)** · tes réponses sont appliquées (trail, triathlon et duathlon séparés, séries d’abord en musculation) · à faire : fusionner la Pull Request « Graphique : un sport par puce », puis regarder Progression › « Ton activité » sur ton téléphone. Le dénivelé viendra avec Strava et Garmin.

00 ter. **Relire les séances CoachOS** · 20 minutes, c’est en ligne (D-214) · Bibliothèque › Séances types › « Séances CoachOS » › filtre un niveau et une méthode à la fois. Dis-moi les séances à retoucher (exercice, séries, repos, consignes) ou une méthode qui manque : je corrige le texte, aucune base à toucher.

00 quater. **Enregistrer ta voix pour le suivi (D-223)** · 10 minutes au calme · fiche [VOIX_A_ENREGISTRER.md](VOIX_A_ENREGISTRER.md) : 28 phrases courtes, une seule prise au Dictaphone, trois secondes de silence entre deux phrases, puis AirDrop vers le Mac et dis-moi le nom du fichier. Je découpe, tu écoutes avant la mise en ligne. Dis-moi aussi si la liste te va : c’est la même que les coachs enregistreront (Paramètres › Ma voix, à construire après ton accord ; il faudra une migration).

00 quinquies. **Revoir la visite et le guide iPhone (D-222)** · 3 minutes, après la mise en ligne · Profil › « Revoir la visite » : la bulle ne doit plus sauter entre deux étapes. Puis la carte « Installe CoachOS » sur ton iPhone : le premier bouton à toucher est le rond « ··· » à droite de l’adresse ; si ton Safari montre une barre d’icônes, touche le second dessin.

0. **Essayer l’IA sur tes vrais usages** · 20 minutes, en ligne · plan D-200, étape 1 · (a) dicte une vraie séance (éditeur de séance › « Dicter ou écrire avec l’IA ») ; (b) demande un vrai programme (dossier d’un élève › « Programme avec l’IA ») ; (c) importe un ancien programme en photo ou PDF (Bibliothèque › « Importer » › « Un programme entier » › « Depuis une photo ou un PDF »). Pour chaque essai, envoie-moi une photo d’écran de ce qui ne va pas : je corrige avant tout le reste. Coût : quelques centimes par dictée, 30 centimes à 1 $ par programme.

00 bis. **Cocher les machines de ton club Basic-Fit** · 15 minutes à la salle · [MACHINES_A_COCHER.md](MACHINES_A_COCHER.md) › coche ce que tu vois, note le numéro de chaque machine et son nom écrit en anglais ; photographie (de côté, plaque visible) celles que tu ne reconnais pas. Débloque : la vue Basic-Fit avec les bons numéros. Pour filmer au club, il faut d’abord l’accord écrit de Basic-Fit (règlement intérieur).
0. **Envoyer une vidéo filmée, en ligne** · 3 minutes, c’est en ligne (D-173) · sur ton téléphone, Bibliothèque › Exercices › un exercice › « Ajouter ma vidéo (filmée au téléphone) » › filme 30 secondes à une minute. À vérifier : la barre d’avancement, « Vidéo enregistrée. », la vidéo qui se lit dans l’aperçu, puis chez un élève dans sa séance. Dis-moi ce qui accroche.
0 bis. **« Confirm email » dans Supabase** · 2 minutes · utile seulement pour l’inscription d’un **nouveau coach** (D-020, D-114) ; tes élèves invités n’en dépendent pas : leur compte est créé déjà vérifié par l’invitation (D-153). Supabase › ton projet › **Authentication** › **Sign In / Providers** › **Email** › décoche **« Confirm email »** › **« Save »**. Sinon, avant le domaine, un nouveau coach ne recevrait jamais l’e-mail de confirmation.
1. **Rendre les mises en ligne autonomes** · 10 minutes · moitié faite le 27 novembre : le Terminal du Mac a une clé GitHub dans le trousseau (jeton « CoachOS Mac », un an), `git push` marche depuis le Terminal (y compris depuis le téléphone) ; l’agent ne pousse que sur demande explicite. Reste la partie Supabase et Vercel ci-dessous, pour que les migrations s’appliquent seules. débloque : je pousse le code moi-même et les migrations s’appliquent seules ; tu n’as plus rien à faire pour une mise en ligne. Aujourd’hui, `git push` depuis ma session échoue (« could not read Username for github.com ») : seul GitHub Desktop a tes identifiants.
   - GitHub : en haut à droite, ton avatar › **Settings** › tout en bas **« Developer settings »** › **« Personal access tokens »** › **« Fine-grained tokens »** › **« Generate new token »** › nom `CoachOS Mac` › expiration 1 an › Repository access : **« Only select repositories »** › `CoachOS` › Permissions › **Contents : Read and write** › **« Generate token »** › copie-le (il ne s’affiche qu’une fois).
   - Terminal (onglet de l’app) : colle cette commande en remplaçant `LE_JETON` par le jeton copié, puis Entrée. Je ne vois jamais le jeton ; il reste dans le trousseau du Mac.
     `printf 'protocol=https\nhost=github.com\nusername=melottej7\npassword=LE_JETON\n' | git credential-osxkeychain store`
   - Supabase : en bas à gauche, clique ton avatar › **« Account preferences »** › **« Access Tokens »** › **« Generate new token »** › nom `Vercel` › **« Generate token »** › copie-le (il ne s’affiche qu’une fois).
   - Vercel : projet coach-os › **Settings › Environment Variables** › **« Add »** trois fois : `SUPABASE_ACCESS_TOKEN` (la valeur copiée, **Sensitive**) ; `SUPABASE_DB_PASSWORD` (le mot de passe de ta base, app Mots de passe « CoachOS base », **Sensitive**) ; `SUPABASE_PROJECT_ID` = `mugtpcvxvdkpjixrqvna`. **« Save »** à chaque fois.
   - Dis-moi « variables Vercel faites » : au prochain déploiement, le journal de construction affichera « base en ligne à jour ».
2. **Être prévenu si l’app tombe** · 5 minutes · débloque : une alerte par e-mail en cas de panne, sans que personne regarde.
   - https://uptimerobot.com › **« Register for FREE »** › confirme ton adresse › **« + New monitor »** › Monitor type **HTTP(s)** › URL `https://coach-os-xi-kohl.vercel.app/api/health` › Friendly name `CoachOS` › Interval **5 minutes** › **« Create monitor »**.
3. **Suivi des erreurs en production** · 10 minutes · débloque : chaque erreur en ligne arrive dans Sentry avec sa référence (celle affichée sur la page « Un problème est survenu »), sans donnée personnelle. L’intégration est prête (D-168) ; elle s’active dès que la variable existe, après la prochaine mise en ligne.
   - https://sentry.io › **« Get started »** (compte gratuit) › à l’inscription, choisis la région de données **« European Union »** (tes élèves sont en Europe) › **« Create project »** › plateforme **Next.js** › nom `coachos` › sur la page suivante, copie la ligne `dsn: "https://…"` (seulement l’adresse entre guillemets). Ignore l’assistant d’installation proposé par Sentry : rien à installer.
   - Vercel › Environment Variables › **« Add »** : `SENTRY_DSN` = cette adresse › **« Save »** › Deployments › le dernier › **« Redeploy »**.
   - Contrôle : https://coach-os-xi-kohl.vercel.app/api/health doit afficher `"errors":true`.
4. **Un nom de domaine** (devenu urgent : une amie à coacher en musculation attend son invitation ; sans domaine, l’invitation est refusée à l’envoi) · 15 minutes · environ 12 € par an · débloque : les invitations et notifications arrivent chez tes élèves, « Mot de passe oublié » fonctionne pour eux, la page publique porte ton nom.
   - Choisis le nom (c’est toi qui décides) et achète-le chez un registraire (OVH, Gandi, Combell…). Dis-le-moi : je te guide ensuite pour Resend (Domains › Add Domain, trois enregistrements DNS à copier chez le registraire) et pour le réglage SMTP de Supabase (guide [MISE_EN_LIGNE.md](MISE_EN_LIGNE.md)).
5. **Sauvegarde, une première fois** · 2 minutes · débloque : une copie de la base sur ton Mac. La restauration est prête et essayée en local (D-163).
   - Docker ouvert (baleine immobile), puis dans le Terminal : `npm run db:backup`. Il écrit trois fichiers (schéma, données, historique des migrations) et finit par « Sauvegarde écrite dans backups/ ». Dis-moi ce qui s’affiche. Les fichiers sont dans `backups/`, jamais envoyés sur GitHub ; efface ceux de plus de 30 jours.
   - Plus tard, quand de vrais élèves payeront : Supabase Pro (25 $ par mois) pour des sauvegardes automatiques restaurables en un clic. Décision et paiement : toi.
6. **Un vrai élève volontaire** · après le point 4 · débloque : la preuve de la boucle complète en ligne (invitation reçue, compte, séance, retour, revue). C’est une vraie personne : je ne l’invite jamais à ta place.
7. **Relire les pages légales** · 20 minutes, après la mise en ligne de D-174 · `/confidentialite`, `/conditions` et `/mentions-legales`. Textes exacts techniquement, marqués « à faire relire par un professionnel » dans nos documents ; c’est toi qui les assumes. Deux choix à toi : le droit applicable (supposé belge) et l’identité de l’éditeur. Vercel › Environment Variables › **« Add »** : `COACHOS_LEGAL_PUBLISHER` = `Ton nom ou ta société | ton adresse | ton numéro d’entreprise` (séparés par « | ») ; facultatif `COACHOS_CONTACT_EMAIL` = ton adresse de contact.
7 quater. **Le prix et le nom** · quand tu veux · les offres affichent « 0 € pendant la phase pilote » ; aucun prix n’est publié tant que tu ne l’as pas décidé. Pour essayer d’autres prix sans toucher au code : Vercel › `COACHOS_OFFERS` = `[{"id":"starter","price":25}]` par exemple.
7 ter. **Essayer l’installation guidée sur ton téléphone** · 3 minutes, c’est en ligne (D-171) · avec un compte élève, ouvre CoachOS dans Safari (ou Chrome) › « Aujourd’hui » › carte « Installe CoachOS sur ton téléphone ». À vérifier : l’appareil reconnu, des étapes qui correspondent exactement à tes menus, l’icône qui s’ouvre en plein écran. Dis-moi tout libellé qui diffère.
7 bis. **Essayer « Suivre la séance » sur ton téléphone** · 5 minutes, c’est en ligne (D-172) · une séance du jour avec deux exercices › « Suivre la séance » › « C’est parti ». À vérifier : les bips (s’ils ne sonnent pas, le bouton silencieux sur le côté de l’iPhone est sans doute activé), la voix, l’écran qui reste allumé, le bouton pause en bas en plein exercice puis « Reprendre », l’écran entre deux exercices, « Quitter » puis « Reprendre la séance ». Dis-moi ce qui accroche.
8. **Rappels sur ton iPhone** · 3 minutes · CoachOS installée sur l’écran d’accueil, ouverte depuis l’icône › 🔔 Notifications › **« Activer les rappels sur cet appareil »** › accepte. Puis publie-toi une séance depuis le Mac : dis-moi si le rappel arrive.
9. **Paiement en mode test** · 20 minutes, après la fusion de D-188 · rien ne sera facturé : l’interrupteur reste éteint en production jusqu’à ta décision.
   - https://stripe.com › crée ton compte › interrupteur **« Mode test »** en haut à droite.
   - **Developers › API keys** › copie la **clé secrète de test** (`sk_test_…`) › Vercel › **Settings › Environment Variables** › `STRIPE_SECRET_KEY` (**Sensitive**).
   - **Developers › Webhooks › « Add endpoint »** › adresse `https://coach-os-xi-kohl.vercel.app/api/billing/stripe` › événements `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed` › copie le **Signing secret** (`whsec_…`) dans Vercel `STRIPE_WEBHOOK_SECRET` (**Sensitive**).
   - **Settings › Billing › Customer portal** › **« Activate »** (mode test).
   - Dis-moi « Stripe test prêt » : on essaiera ensemble sur un espace de test, carte `4242 4242 4242 4242`. Le prix final et le nom du produit sont à toi (hypothèses : 29/59/99 € HT par mois).
10. **Hygiène des comptes** · 5 minutes · Vercel › Account Settings › Authentication › **« Regenerate »** les codes de récupération (apparus sur une capture) et supprime cette capture. GitHub › ton avatar › **Settings** › **« Developer settings »** › **« Personal access tokens »** › **« Fine-grained tokens »** › le jeton collé dans la conversation (il commence par `github_pat_11CUYS`) › **« Delete »** : il a circulé en clair, il ne doit plus servir.
11. **Clé Anthropic** · fait le 28 novembre (clé « CoachOS en ligne » dans Vercel, `/api/health` répond `"ai":"claude"` ; coût réel visible sur platform.claude.com). **Facultatif** : vidéos de base des 34 exercices ([VIDEOS_DE_BASE.md](VIDEOS_DE_BASE.md)) ; cocher « Musculation » dans Paramètres › sports encadrés de ton espace si tu veux la musculation.
12. **Migration de la dictée IA** · **fait le 27 novembre** : `20261127010000_ai_dictation.sql` appliquée en ligne (« Finished supabase db push. »). La migration de l’abonnement (`20261127000000`) devra donc passer avec `npx supabase db push --remote --include-all`.
13. **Migration des favoris** · **fait le 29 novembre** : `20261128100000_favorites.sql` appliquée en ligne par le fondateur (« Finished supabase db push. », lu dans le Terminal). Un premier essai avait échoué à la connexion (« password authentication failed for user cli_login_postgres »), sans rien appliquer ; relancée avec `--yes`, elle est passée. Contrôlé ensuite : `/api/health` répond `"db":"ok"`. La commande part du dossier de la branche (`.claude/worktrees/bibliotheque`), où les réglages de liaison Supabase ont été copiés.
14. **Relire les 34 dessins d’exercices** · 10 minutes · Bibliothèque › Exercices : chaque exercice de départ porte « Animation à relire » ; ouvre-le pour voir son animation. Dis-moi « tout validé » ou ceux à corriger : seuls les dessins validés sont montrés à tes élèves dans leur séance (comme pour les machines le 26 novembre).
15. **Pull Request « dessins et kilos » (D-207 et D-208)** · **fait le 30 novembre** (Pull Request n° 32).
16. **Pull Request « Suivre à la salle » (D-210)** · **fait le 30 novembre** (Pull Request n° 34). À essayer sur ton téléphone : l’écran « Repos » entre deux séries sans repos prévu, et le double bip 5 s avant la fin d’une récup (volume allumé). La branche `charge-machine` ne sert plus : ferme sa Pull Request si tu l’avais ouverte.
17. **« Une idée, un souci ? » (D-211)** · **fait le 30 novembre** (migration, variable, Pull Request n° 36). À essayer : envoie-toi « Une idée » depuis ton menu du compte, puis ouvre « Idées et soucis reçus » (même menu) ; tu dois aussi le recevoir par e-mail. Si l’entrée n’apparaît pas, la variable `COACHOS_FOUNDER_EMAILS` n’a pas été prise : Vercel › Deployments › le dernier › Redeploy.
18. **« Mon cycle » (D-213)** · **fait le 1er décembre** (migration `20261201200000_athlete_day_flags.sql` lue « Finished supabase db push. », Pull Request n° 38). Reste :
   - Essayer sur ton téléphone avec un compte élève : Programme › « Mon cycle » › règle le carnet › coche « Signaler mes jours difficiles à mon coach » ; côté coach, Calendrier › cet élève : les jours portent « Pas de grosse séance ».
   - À ajouter à la relecture du point 7 : la section « Aucune donnée de santé chez CoachOS » de `/confidentialite` (v4) et la question de [CYCLE.md](CYCLE.md) : un repère qui revient chaque mois peut-il révéler indirectement une donnée de santé (arrêt C-184/20) ?
   - En local seulement (si tu essaies sur localhost:3000) : Docker ouvert, puis `npm run supabase:migrate`.
