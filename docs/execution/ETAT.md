# État d’exécution

Dernière mise à jour : 2026-12-30 (D-277 : ce fichier a été raccourci ; décisions : DECISIONS.md jusqu’à D-282, puis un fichier par décision dans [decisions/](decisions/README.md)). Reprendre ici : ce fichier suffit pour repartir ; n’ouvrir les autres documents (DECISIONS, COUVERTURE, docs/16…) que pour la section utile à la tranche en cours. Historique : [HISTORIQUE.md](HISTORIQUE.md).

**Tenue de ce fichier (D-277).** Il ne garde que l’état courant : ce qui est ouvert, ce qui attend le fondateur, la prochaine action. Une tranche en ligne se résume en une ligne dans « Fait et en ligne » ; son détail vit dans DECISIONS.md. Un point du fondateur fait ou essayé se retire. Viser moins de 25 Ko jusqu’à « Pour le fondateur » inclus ; au-delà, déplacer mot pour mot l’ancien texte dans HISTORIQUE.md.

## Où en est CoachOS

**En ligne** : https://coach-os-xi-kohl.vercel.app (Vercel, fonctions à Dublin ; base Supabase « CoachOS » en Irlande). Compte coach du fondateur en ligne ; d’après ses retours du 7 décembre, de vrais élèves y ont leurs séances. `GET /api/health` répond, le 7 décembre au soir : `{"ok":true,"db":"ok","services":{"email":"resend","push":true,"ai":"claude","contact":false,"errors":false,"strava":"live"}}`. Donc : l’IA réelle répond, Strava est relié (application créée par le fondateur), le suivi des erreurs (Sentry) est encore éteint.

**Code** : les Pull Requests n° 1 à 91 sont fusionnées dans `main`. 63 fichiers dans `supabase/migrations/` ; la dernière, `20261207900000_vma_sources.sql`, est notée appliquée en ligne le 7 décembre (commit resté sur le Mac, non vérifié ici).

**Contrôles GitHub** : sur `main`, « Parcours de bout en bout » échouait à chaque exécution du 7 décembre à cause d’un seul parcours, `journee-reelle` (« sport habituel » de Noah faussé par les séances que d’autres parcours lui ajoutent avant). Corrigé par D-278 (Pull Request du point A1) : à contrôler au vert sur `main` après la fusion. Restent deux parcours instables, qui passent au second essai et ne font pas échouer le contrôle : `theme` (« Mode sombre ») et `vocal-lecture`.

**Derniers chiffres relevés** : 893 tests, typecheck et lint (D-275, 7 décembre) ; 63 fichiers de parcours dans `e2e/` ; dernière suite complète jouée en local : 86 passés et 1 échec passager, rejoué vert (D-272). Revue de sécurité du 23 novembre sans faille haute ou moyenne (D-115).

**Pas prouvé** : la boucle complète contrôlée par nous en ligne avec un vrai élève ; un rappel push reçu sur un téléphone ; la suppression d’un compte Auth en ligne ; les migrations automatiques à la construction (variables Vercel à saisir, point B3) ; le vocal lu sur un vrai iPhone (D-273) ; « Depuis Strava » avec un vrai compte Strava (D-276). Première sauvegarde de la base en ligne faite le 3 décembre (fichiers vus dans `backups/` sur le Mac le 7 décembre).

**Ce que le produit fait** : la matrice [COUVERTURE.md](COUVERTURE.md) (cible coach et élève, D-024) et les décisions dans [DECISIONS.md](DECISIONS.md). En deux lignes : un coach planifie des séances structurées par sport (zones VMA, FTP, CSS), des programmes générés selon sa méthode, des groupes, des tâches, des relances, des bilans ; l’élève lit sa séance sur téléphone (hors ligne, montre, pas à pas en musculation), envoie son retour, échange avec son coach ; les données personnelles ont leur page, leur export et leur effacement.

## Fait et en ligne (index)

Une ligne par sujet. Le détail de chaque décision est dans DECISIONS.md (numéros D-xxx) ou dans `decisions/` (nom de fichier) ; l’ancien texte de ce fichier est dans HISTORIQUE.md, « 7 décembre 2026 · déplacé d’ETAT.md ».

- **Socle et confiance** : sécurité, droits vérifiés table par table, limitation des abus, sauvegarde et restauration, données personnelles, contrôles GitHub (D-115, D-116, D-125, D-127, D-161 à D-163, D-168, D-173, D-236).
- **Refonte Chrono**, espaces élève et coach, clair et sombre, palette ⌘K (D-123, D-128 à D-160, D-198) ; téléphone resserré, volume en tête de la progression, en-tête du dossier élève sur deux lignes (D-282, 2026-12-07-telephone-dossier-eleve) ; page Élèves au téléphone, l’essentiel d’abord : un « Ajouter », lien d’invitation en une ligne, options dans « ⋯ » (2026-12-09-essentiel-telephone-eleves) ; calendrier coach au téléphone, la semaine au premier écran, gestes secondaires repliés en une ligne (2026-12-09-essentiel-telephone-calendrier) ; dossier élève au téléphone, la semaine plus haut, tâche et appel repliés (2026-12-09-essentiel-telephone-dossier) ; notifications : réglages en haut repliés en une ligne, historique limité avec « Voir plus » (2026-12-09-notifications-reglages-en-haut) ; Aujourd’hui élève : progression en tête, séance en aperçu avec « Faite » (2026-12-09-aujourdhui-progression-apercu) ; accueil coach au téléphone, brief et premiers pas resserrés (2026-12-09-essentiel-telephone-accueil-coach) ; conseils, paramètres et progression resserrés au téléphone, catalogue et packs repliés, période et mesure sur une ligne (2026-12-09-essentiel-telephone-parametres-conseils-progression) ; haut de la bibliothèque resserré au téléphone, sommaire sur une ligne (2026-12-09-essentiel-telephone-bibliotheque) ; menu du compte fiable même cliqué avant l’hydratation (2026-12-09-menu-compte-hydratation) ; petits nettoyages au téléphone : plus de pastille « — » vide, séances de groupe sans cadres vides, une seule flèche retour dans une conversation (2026-12-09-petits-nettoyages-telephone).
- **Arrivée d’un coach et de ses élèves** : premiers pas, mode simple, plusieurs élèves d’un coup, installation guidée sur le téléphone (D-169 à D-171) ; lien d’invitation unique et alerte d’arrivée (D-217, D-218) ; visite guidée (D-222).
- **Vendre, éteint en production** : page publique, offres, essai de 30 jours, textes légaux en brouillon (D-174, D-175) ; abonnement Stripe en mode test (D-188).
- **Aide et écoute** : centre d’aide (D-194) ; « Une idée, un souci ? » et page `/fondateur` (D-211) ; « Mon temps », le temps gagné mesuré (D-264).
- **Audit d’usage** et ses retouches (D-225 à D-230) ; « Retour » sur chaque écran (D-265).
- **Audit par l’usage des concurrents** (8 décembre) : portail d’entrée sur un décor de sports fondus, une seule carte (2026-12-08-portail-entree) ; retour de séance plus court, échelles sur une ligne (2026-12-08-retour-compact) ; bilan d’arrivée avec « Suivant » collé en bas et accueil une seule fois (2026-12-08-bilan-bouton-colle) ; séance en barres côté élève (2026-12-08-seance-en-barres) ; bibliothèque CoachOS par douze séances, la suite à la demande (2026-12-08-bibliotheque-douze) ; tableau d’allures par VMA dans le dossier élève (2026-12-08-tableau-allures) ; semaine du coach avec le réalisé (durée, distance) sous le prévu sur chaque carte (2026-12-08-prevu-realise) ; visite guidée remise à jour, puis complète page par page pour l’élève (17 étapes) et pour le coach (Élèves, Messages, Bibliothèque, 19 étapes) (2026-12-08-visite-a-jour, -visite-eleve-complete, -visite-coach-complete) ; bibliothèque à l’ordinateur avec la fiche à droite de la liste (2026-12-08-bibliotheque-fiche-a-cote) ; séance précédente et suivante depuis une séance, élève et coach (2026-12-08-seance-precedente-suivante) ; pages de l’élève sur deux colonnes à l’ordinateur : Aujourd’hui, Programme, Progression et la page d’une séance (2026-12-08-eleve-deux-colonnes, -eleve-pages-larges, -seance-deux-colonnes) ; bilan d’arrivée avec l’allure d’endurance estimée en grand (2026-12-08-bilan-grand-chiffre).
- **Suivre la séance** : chrono, voix, pause, repos, circuits, à la salle, machine prise (D-164 à D-167, D-172, D-180 à D-182, D-210, D-223, D-229).
- **Musculation** : machines et animations, échauffement cardio, dessins, kilos, conseils de position (D-179, D-185, D-196, D-205, D-207 à D-209) ; chaque exercice dans son unité (secondes, mètres) et série lisible pour débutant (Pull Request n° 261, décision 2026-12-13-muscu-unite-et-serie, plan [MUSCULATION.md](MUSCULATION.md)).
- **Bibliothèque** : sélecteur unique, favoris, séances types par niveau, séances CoachOS, aperçu et renommage (D-197, D-199, D-201, D-203, D-204, D-214, D-221) ; fiches complètes de musculation (D-281) ; séances CoachOS d’endurance par sport et objectif (décision 2026-12-07-seances-coachos-endurance) ; 30 éducatifs avec fiche, retrouvés sous la séance (décision 2026-12-07-educatifs-techniques).
- **Écrire une séance** : réduire un exercice, boutons − et +, sans RPE, sensation par zone (D-184, D-186, D-215, D-231, D-233, D-235, D-267).
- **IA** : socle, dictée, « Demander », import en photo ou PDF, réponse proposée à un retour (D-187, D-189 à D-193, D-206, D-268) ; programme avec l’IA : long, modifier, vue d’ensemble, couleurs, 52 semaines (D-239 à D-243, D-250) ; méthode CoachOS lue par l’IA (D-261) ; renfo en endurance et consignes avec « + » (D+) lus sans erreur (Pull Request n° 263, décision 2026-12-21-programme-ia-seances-a-corriger) ; « R2' marche » lu partout, notes sans guillemets rangées en consigne, aucune ligne retirée de la dictée (Pull Request n° 265, décision 2026-12-22-ia-notes-sans-guillemets) ; Ma méthode par niveaux et par sports (D-275).
- **Programmes** : import depuis plusieurs fichiers, direct chez un élève, donner à un élève (D-232, D-234, D-237) ; objectif de l’élève et « Créer son programme » (D-244 à D-247) ; publier une séance, la semaine ou tout le programme (D-252, D-269). **Programmes CoachOS ×10** : 246 programmes dans les dix sports, construits par règles d’entraîneur, filtres Objectif, Niveau et Séances par semaine (2026-12-09-programmes-coachos-x10).
- **Accueil du coach et tâches** : Accueil en tuiles, cartes de tâches, « Fait » sur un appel (D-219, D-226, D-248, D-254, D-271).
- **Dossier de l’élève** : sa semaine, ses courses, séance ajoutée ou déplacée par l’élève, nouveau programme (D-255 à D-259).
- **Messages et retours** dans la même boîte, façon Messenger, vocal, réponses rapides (D-202, D-212, D-249, D-253, D-272, D-273) ; filtre « À traiter » et brouillon de l’IA dans la conversation, ce dernier éteint tant que `COACHOS_AI_MESSAGE_REPLY` n’est pas dans Vercel, politique de confidentialité en version 7 (décision 2026-12-08-messages-a-traiter).
- **Progression et repères** : graphique par sport, score d’endurance (D-220, D-224, D-238) ; bilan plus complet, « Mes zones », tests, VMA déduite et « Renseigner la VMA » (D-262, D-263, D-266, D-270) ; ses façons aussi dans Repères d’entraînement (D-279) ; VMA estimée d’après le chrono du bilan dans « Mes zones » (D-280).
- **« Mon cycle »**, carnet gardé sur le téléphone de l’élève (D-213).
- **Strava relié par l’élève**, « Séance faite ? » et « Depuis Strava » en tête de la séance ; rien de Strava vers l’IA (D-260, D-276).
- **Semaine de l’effectif** : sept pastilles par élève sur la page Élèves, faite, en partie, non faite, sans nouvelle, à venir (décision 2026-12-08-semaine-effectif) ; les mêmes pastilles dans la semaine de l’élève et dans son dossier (décision 2026-12-08-pastilles-semaine-eleve).
- **Retour de séance** : ouvert depuis la conversation, le réalisé d’abord avec « Face au prévu » (écarts, allure face à la cible), le prévu replié (décision 2026-12-08-retour-depuis-messages).
- **Forme et fatigue** : charge des 7 derniers jours contre la moyenne des 28, dans les statistiques de l’élève, sans montre (décision 2026-12-08-forme-fatigue).
- **Zones d’allure course** recalées sur les allures du fondateur (VMA 12,2 : Z1 7:30-6:45 à Z7 4:40-4:20), arrondies à 5 s, une fiche par zone sur téléphone (décision 2026-12-08-zones-allure-course).
- **Point de la semaine** : quatre questions sans donnée de santé (énergie, envie, programme tenable, temps disponible), activé par le coach élève par élève, suivi « en baisse » sur l’Accueil ; migration `20261208100000_weekly_checkins.sql` appliquée en ligne par le fondateur le 8 décembre à 12 h 36 avec `--remote` (décision 2026-12-08-point-de-la-semaine).
- **Audit d’interface des concurrents** (fiches des stores regardées le 8 décembre) : « Refaire la semaine passée » et « Copier sur la suivante » en haut du calendrier, Aujourd’hui en une carte avec son bouton collé en bas, ligne de régularité après le retour (décision 2026-12-08-audit-interface).
- **Pastille « Vue par l’élève »** dans le calendrier du coach : l’élève a ouvert la séance publiée ; migration `20261208200000_workout_seen.sql` appliquée en ligne par le fondateur le 8 décembre à 12 h 36 (décision 2026-12-08-vue-par-eleve).
- **Onglet « Conseils »** : fiches du coach pour ses élèves (39 fiches CoachOS dont « Ta fiche avant course, de J-7 au départ », fiches écrites ou tirées d’un PDF par l’IA), publiées à tous, un groupe ou un élève ; cinquième onglet chez l’élève, Bibliothèque › Conseils chez le coach ; migration `20261208300000_advice_cards.sql` appliquée en ligne par le fondateur le 8 décembre à 17 h 15 avec `--remote` (décision 2026-12-08-conseils).
- **Panne du 8 décembre, 12 h 27 à 12 h 36** : la page Aujourd’hui de l’élève plantait (`db push` sans `--remote` avait visé la base locale) ; corrigée, et règle « toujours `--remote` » ajoutée à CLAUDE.md (décision 2026-12-08-migrations-remote).
- **« + » toujours visible** sur le calendrier du coach au téléphone : « Nouvelle séance » devient un bouton rond collé au-dessus des onglets (décision 2026-12-08-plus-calendrier).
- **« Notifications et rappels »** dans le menu du compte du coach et la palette, même en mode simple, pour activer les rappels sur le téléphone (décision 2026-12-08-notifications-coach-trouvables).
- **Rappels** : le bouton d’activation explique chaque échec (demande fermée, appli pas prête, abonnement refusé) au lieu de rester muet (décision 2026-12-08-rappels-bouton-clair).
- **Rappels push et e-mails** : envoyés avec `after()` après chaque commande, pour qu’ils partent vraiment sur Vercel (décision 2026-12-08-rappels-apres-reponse).
- **Notifications** : « Notifications activées / désactivées » avec « Activer » ou « Désactiver » ; le mot « rappels » disparaît de l’écran (décision 2026-12-09-notifications-libelles).
- **Notifications regroupées** : chaque nouveau message, retour ou bilan prévient le téléphone, même si la notification précédente n’est pas lue (décision 2026-12-12-notifications-regroupees).
- **Notifications** : réglage du téléphone toujours visible, notification d’essai à l’activation et bouton « Tester » qui affiche la raison d’un refus (décision 2026-12-13-notifications-essai).
- **Parcours de bout en bout** en quatre morceaux parallèles (5 à 8 min chacun), verts sur 118 parcours ; une fusion n’annule plus le contrôle de la précédente ; plus de rechargements parasites du serveur d’essai ; simulation de programme tenue au volume des petites semaines (décision 2026-12-08-parcours-en-quatre).
- **Côté coach pour 20 à 100 élèves** (plan du 8 décembre en 12 tranches, Pull Requests n° 157 à 168, sans migration) : « Mon calendrier » résumé par jour avec filtre par groupe ; Accueil avec une seule file « À décider » ; Élèves avec sélection et actions en lot ; semaine d’un groupe ; brief du matin par l’IA ; « Préparer la semaine » pour tout l’effectif ; journal des changements de l’IA, annulables 7 jours ; règles d’autonomie éteintes par défaut, sans niveau « agit seul » (choix du fondateur) ; ajustements après un retour ; packs métier ; assistant qui décale, allège ou retire des séances après validation ; bilan du mois dans la voix du coach ; budget IA par élève actif, 0,50 $ et 10 $ au moins par espace (décisions 2026-12-08-mon-calendrier-resume, -accueil-file-unique, -effectif-actions-en-lot, -semaine-du-groupe, -brief-du-matin, -preparer-la-semaine, -journal-ia, -ajustements-et-regles, -packs-metier, -assistant-qui-agit, -bilan-du-mois, -budget-ia-par-eleve).
- **Packs par spécialité, comme faits par un spécialiste** (8 décembre, Pull Requests n° 171 à 176) : remise en forme, Hyrox et CrossFit (pack « Fitness et entraînement hybride ») ; formats AMRAP, EMOM, For time et Tabata avec chrono de l’élève et score dans le retour ; 40 exercices hybrides ; 62 séances CoachOS hybrides et 36 de course à pied ; 19 programmes CoachOS (remise en forme, Hyrox, CrossFit, musculation, course de 30 minutes au marathon, vélo, triathlon) donnés en brouillons ; IA du programme instruite par spécialité ; migration `20261208400000_specialites_fitness.sql` appliquée en ligne par le fondateur le 8 décembre (décisions 2026-12-08-specialites-fitness, -formats-wod, -catalogue-hybride, -seances-hybrides, -programmes-coachos, -revue-endurance-musculation).
- **Conversations en parallèle** : une décision par fichier dans `decisions/`, ETAT.md mis à jour après fusion par une petite PR, fusion automatique ; `main` exige « Tests, types et construction » (2026-12-07-conflits-entre-conversations).
- **Direction « Épure »** (maquettes validées le 9 décembre : https://claude.ai/artifact/QshQBbNJC6ncw94i2eeu7x) : Inter partout, couleurs plus calmes, plus de petites capitales ; menu du coach clair, tuiles de l’Accueil sans cadre ; séance du jour sans cadre au téléphone, chiffres clés resserrés (décisions 2026-12-09-epure-police-couleurs, 2026-12-09-epure-menu-coach, 2026-12-09-epure-eleve). À revoir au fil des pages : celles qui gardent trop de cadres.
- **Vitesse et fluidité** (9 décembre, Pull Requests n° 185 à 188, sans migration) : une lecture en 3 échanges avec la base au lieu de 5, identité et contexte lus une fois par page, pool de 8 (Accueil coach 121 → 77 échanges) ; onglet allumé au toucher et trait de chargement en haut ; message affiché dès l’envoi, « Faite » confirmé tout de suite, boutons en attente jusqu’à la page relue ; environ 36 % de JavaScript en moins par page (décisions 2026-12-09-vitesse-base, -reponse-au-toucher, -gestes-instantanes, -javascript-allege).
- **En-tête de conversation collé** en haut pendant la lecture, coach et élève ; barre du haut du coach visible au téléphone (décision 2026-12-09-entete-conversation-colle).
- **Aujourd’hui élève, retour rapide compact** (10 décembre, Pull Request n° 215) : Faite / En partie / Pas faite en pastilles sur une ligne ; séance d’hier repliée en une ligne (décision 2026-12-10-retour-rapide-compact).
- **Vercel ne déploie plus que `main`** (9 décembre, Pull Request n° 198) : fin des prévisualisations de branche et de PR, pour rester sous la limite de 100 déploiements par jour du plan gratuit (décision 2026-12-09-deploiements-production-seule).
- **Séance libre de l’élève** : « + » sur Programme et « Ajouter » sur les jours de repos, saisie en quatre touchers avec ressenti ; « Hors programme » chez le coach (calendrier, conversation, retour) (décision 2026-12-10-seance-libre-rapide) ; « J’ai fait une séance » sur Aujourd’hui, qui demande d’abord si c’est une séance du programme (laquelle) ou une autre (décision 2026-12-10-jai-fait-une-seance) ; « Depuis Strava » dans le formulaire, l’activité remplit tout et le coach voit sa provenance (décision 2026-12-10-seance-libre-strava).
- **Blocs d’une séance** : tours de la montre ou de Strava gardés avec l’activité, blocs rapides et leur allure sur le retour du coach, sans IA ; migration `20261210100000_activity_laps.sql` appliquée en ligne par le fondateur le 12 décembre (décision 2026-12-10-blocs-de-seance).
- **Accueil** : la photo des sports du portail d’entrée est aussi en fond du haut de la page d’accueil (12 décembre, Pull Request n° 223, décision 2026-12-12-accueil-photo).
- **Accueil, accroche et téléphone** : titre « Coache plus, en gardant le lien. » choisi par le fondateur ; séance d’exemple dans un téléphone, en barres de zones (12 décembre, Pull Request n° 228, décision 2026-12-12-accueil-accroche-telephone).
- **Calendrier** : choisir d’entrée le mien, celui d’un élève ou d’un groupe, onglet « Le mien » (D-274) ; **Google Agenda dans les deux sens**, coach et élève, interrupteur éteint tant que l’application Google manque (décision 2026-12-12-google-agenda).
- **Retour de séance au téléphone** : réponse dans un champ pleine largeur qui grandit, réponses rapides repliées, un seul champ à l’écran ; détail du retour réordonné (alerte « 100 % », mots de l’élève, chiffres en 2 × 2, source repliée) (13 décembre, Pull Request n° 230, décision 2026-12-13-reponse-et-retour-lisibles).
- **Relief « Doux »** : fond gris chaud, cartes et listes blanches à ombre douce, boutons en relief, séance du jour en carte au téléphone ; jetons d’élévation dans `design/tokens.css` (13 décembre, Pull Request n° 233, décision 2026-12-13-relief-doux). Étendu aux retours à traiter et aux conversations (Pull Request n° 235, décision 2026-12-13-relief-retours-messages).
- **Supprimer une séance** depuis le calendrier coach (⋯ › « Supprimer ») ; publiée, l’élève est prévenu et voit « Annulée » ; séance renseignée protégée ; annulable 10 s (13 décembre, Pull Request n° 237, décision 2026-12-13-supprimer-seance).
- **Accès d’un élève, statuts justes** (audit UX externe, tranche 1) : « Fiche seule », « Invitation en attente » ou « Lien expiré » ; plus de fausse relance, tuile discrète « À inviter » pour les fiches seules ; publier pour un élève pas encore connecté dit « Noé y aura accès en rejoignant ton espace » (13 décembre, Pull Request n° 239, décision 2026-12-13-acces-eleve-statuts).
- **Progression : durée estimée et sortie libre à part** (audit UX, tranche 3 bis) : « Faite » = réalisée ; « 1 prévue faite sur 1 · + 1 sortie libre », « dont 30 min estimées d’après le programme », côté coach « prévue · à confirmer » (13 décembre, Pull Request n° 259, décision 2026-12-13-faite-estimee-sortie-libre).
- **Bibliothèque : « Programme pour Noé » depuis son dossier** (audit UX, tranche 8) : « Préparer pour Noé » au lieu de « Donner à un élève » (13 décembre, Pull Request n° 256, décision 2026-12-13-programme-pour-un-eleve).
- **Correctif : la barre « Publier » ne déborde plus au téléphone** (crayon pour le brouillon) (13 décembre, Pull Request n° 254).
- **Calendrier : « Copier vers le 14–20 déc. »** (audit UX, tranche 7) : « Vérifier » après la copie, « Publier la semaine du … » (13 décembre, Pull Request n° 253, décision 2026-12-13-calendrier-copier-vers).
- **Éditeur : « Publier pour Camille · 30 min » collé en bas** (audit UX, tranche 6) : modèle sous « Autres options » (13 décembre, Pull Request n° 251, décision 2026-12-13-editeur-publier-colle).
- **Aujourd’hui : la phrase du coach et « Voir ma séance »** (audit UX, tranche 5) : bilan en ligne calme « 2 min » (13 décembre, Pull Request n° 249, décision 2026-12-13-aujourdhui-voir-ma-seance).
- **Réponses types qui remplissent le champ** (audit UX, tranche 4) : une réponse rapide ou de l’IA se relit avant envoi, « Envoyer et traiter » (13 décembre, Pull Request n° 247, décision 2026-12-13-reponse-type-sans-envoi).
- **« Ajouter un mot au coach »** (audit UX, tranche 3) : sous le retour envoyé, l’élève ajoute un mot sans repasser par le formulaire ; le retour est rouvert chez le coach (13 décembre, Pull Request n° 244, décision 2026-12-13-ajouter-un-mot).
- **Accueil du coach, la première décision en haut** (audit UX, tranche 2) : le retour le plus lourd cité tel quel avec « Lire et répondre », deux suivis puis « Voir les autres suivis » ; brief et premiers pas repliés au téléphone ; un seul retour s’ouvre directement (13 décembre, Pull Request n° 242, décision 2026-12-13-accueil-premiere-decision).
- **Éditeur de séance, Bibliothèque, Progression d’un élève, Paramètres et écrans de l’élève allégés** (30 décembre, Pull Request n° 273) : un sujet à la fois, détail à la demande ; Bibliothèque 1 920 → 338 mots, Progression d’un élève 635 → 179, Paramètres 256 → 40, Profil 259 → 52 (décisions 2026-12-30-editeur-et-bibliotheque, 2026-12-30-progression-et-parametres, 2026-12-30-ecrans-eleve).
- **Temps de chargement simulés** · Le 30 décembre, cinq passages alternés par écran sur un téléphone simulé de 390 px, entre bdfced1 et eb84c7e. Affichage médian du plus grand élément de la Bibliothèque de 344 à 196 ms, Programme de 168 à 208 ms. Même nombre de gestes pour valider une séance, répondre à un retour et corriger une séance. Voir sur le Mac `.data/mesure/BILAN.html` dans le dossier de travail `optimiser`. À confirmer sur téléphone en 4G.
- **Strava** · En cas de refus lié à l’application, le message précise le problème et le lien de l’élève est conservé. Synchronisation réelle à revérifier avec un compte actif (même Pull Request, décision 2026-12-30-strava-en-pause).
- **Écrans de tous les jours allégés** (30 décembre, Pull Request n° 268) : Aujourd’hui, Accueil, Calendrier, Messages, page d’un retour et « Créer son programme » ; outils de mesure dans `scripts/mesure` (décision 2026-12-30-ecrans-de-tous-les-jours).
- **Dossier d’un élève et page Élèves allégés** (30 décembre, Pull Request n° 271) : une ligne par élève, « Urgent » plus juste, « Relancer » réparé, textes de −26 % à −55 % (décision 2026-12-30-dossier-et-eleves).
- **Bilan approfondi « Pour aller plus loin »** (n° 271) : parcours, objectif et quotidien, facultatif, élève ou entretien ; « À creuser » en tête de l’onglet Bilan ; courses en vue au calendrier d’un geste (décision 2026-12-30-bilan-approfondi).
- **Notifications du téléphone fiabilisées** (n° 271) : chaque alerte sonne, vocaux compris ; abonnement refait seul ; « Tester » dit si l’appareil a reçu ; invitation en un geste à l’accueil (décision 2026-12-30-notifications-fiables).
- **Modifier un message envoyé** (n° 272), coach et élève, « Modifié » dans la bulle ; migration `20261230200000_message_edits.sql` appliquée en ligne le 30 décembre (décision 2026-12-30-modifier-un-message).
- **« Mot de passe oublié » depuis n’importe quel navigateur** (n° 269) et **installation Samsung par Chrome** (n° 270) (décisions 2026-12-30-mot-de-passe-oublie et 2026-12-30-installation-samsung).
- **Programme d’un élève en vue d’ensemble** (30 décembre, Pull Request n° 267) : graphique par semaine et intensité, puis Semaines, Séances, Tout le détail ; depuis le calendrier (« Semaine | Programme ») et le dossier (décision 2026-12-30-programme-vue-ensemble).
- **« ⋯ » en haut du dossier d’un élève** (30 décembre, Pull Request n° 267) : « Retirer de ma liste » ou « Supprimer définitivement… » (décision 2026-12-30-supprimer-un-eleve).

## En cours et à suivre

**Prochaine action** : (000) optimisation demandée le 30 décembre : tous les écrans prévus sont passés, reste la vitesse sur un vrai téléphone en 4G et les écrans que Jérôme trouve encore lourds ; (00) musculation fluide pour débutant, tranche 2 « Quel poids prendre » ([MUSCULATION.md](MUSCULATION.md)) ; (0) audit UX externe du 13 décembre, en tranches (accueil coach, mot au coach, réponses types, Aujourd’hui de l’élève, éditeur, calendrier, programme pour un élève) ; (1) Google Agenda en vrai dès les points B16 et B17 (décision 2026-12-12-google-agenda) ; (2) fait : « Parcours de bout en bout » vert (décision 2026-12-08-parcours-en-quatre) ; (4) refonte 2 de la bibliothèque terminée ([BIBLIOTHEQUE.md](BIBLIOTHEQUE.md)) ; sur demande : dessins des éducatifs, choix d’un éducatif dans l’éditeur, fiches dans « Suivre la séance ». Les demandes du fondateur passent avant.

**Retour du fondateur du 29 décembre encore ouvert** : notifications jamais reçues sur son appareil ; corrigées dans le code, réception sur son téléphone à confirmer (B7).

**L’essentiel d’abord au téléphone (2026-12-09-essentiel-telephone-eleves)** : écrans principaux et petits nettoyages faits ; Jérôme nomme les écrans encore lourds.

**Plan concurrentiel (8 décembre 2026, décision 2026-12-08-semaine-effectif)** : analyse des 10 concurrents directs faite (rapport remis au fondateur). Fait : semaine de l’effectif, forme et fatigue, filtre « À traiter » dans Messages, pastilles dans la semaine de l’élève. « Point de la semaine » fait, en version « sans le corps » choisie par le fondateur le 8 décembre (D-084 reste en vigueur). Audit d’interface fait (décision 2026-12-08-audit-interface), pastille « Vue par l’élève » et « + » du calendrier faits (décisions 2026-12-08-vue-par-eleve, 2026-12-08-plus-calendrier). Suite : montres dès l’accord de Garmin ; sur demande, activer le point pour tout un groupe et rappel push le vendredi.

**Plan en vigueur (D-200, validé par le fondateur le 28 novembre)** : utilisable d’abord, vendre ensuite. Étapes 1 à 3 faites côté code (IA réelle en ligne depuis le 28 novembre, boucle quotidienne et « Une idée, un souci ? », temps gagné mesuré). Étape 4 : Strava relié ; Garmin attend le choix du fondateur (point B10). Étape 5 : trois à cinq coachs testeurs gratuits. Étape 6, seulement ensuite : paiement, domaine, textes légaux, prix.

**Suites possibles, sur demande du fondateur** : allure intervalle par intervalle dans « Face au prévu » (tours des montres et de Strava, migration) ; la semaine suivante proposée d’après les retours, puis l’IA dans le sélecteur d’exercices (D-206) ; Paramètres › Ma voix pour les coachs, avec migration (D-223) ; invitations groupées par e-mail, après le domaine (D-169) ; un vrai coach chronométré sans aide (D-169) ; numéros des machines Basic-Fit (D-179) ; dénivelé avec Strava et Garmin (D-224). Vitesse : `getClaims` au lieu de `getUser` (jeton vérifié sur place, choix de sécurité), préchargements de liens moins coûteux. Non fait, à dessein : la case « Douleur » (D-084, D-088).

**Sur le Mac** : le dossier de travail `focused-faraday-22115b` (premier essai de « Mon temps », 2 décembre) est remplacé par D-264 et peut être supprimé. La branche locale `ajouter-eleve` (D-195, 28 novembre) n’a jamais été envoyée ; son bouton existe dans `main` sous une forme plus récente (D-217, D-271).

## Pour le fondateur

Liste unique. Chaque point tient en une ligne ; la marche à suivre clic par clic est dans [HISTORIQUE.md](HISTORIQUE.md), « 7 décembre 2026 · déplacé d’ETAT.md », au numéro d’origine indiqué entre parenthèses. Demande-la : je te la redonne. Tout le reste avance sans toi.

**A. À fusionner**

- Rien à fusionner : les Pull Requests n° 99 et n° 104 (téléphone) sont en ligne. À essayer sur ton iPhone : Progression côté élève, dossier d’un élève côté coach.

**B. Réglages, une fois chacun**

- B1. **Hygiène des comptes** · 5 minutes (ancien point 10) : régénérer les codes de récupération Vercel apparus sur une capture ; supprimer sur GitHub le jeton qui commence par `github_pat_11CUYS`, il a circulé en clair.
- B2. **Un nom de domaine** · 15 minutes, environ 12 € par an (ancien point 4) : débloque les e-mails vers tes élèves, « Mot de passe oublié » (sans service d’envoi à nous, Supabase annonce 2 e-mails par heure, vers l’équipe du projet seulement), puis Google Agenda et Garmin.
- B3. **Migrations automatiques** · 10 minutes (ancien point 1, devenu prioritaire après la panne du 8 décembre) : trois variables à saisir dans Vercel ; ensuite tu n’as plus rien à faire dans le Terminal pour une mise en ligne.
- B4. **Être prévenu si l’app tombe** · 5 minutes (ancien point 2) : UptimeRobot sur `/api/health`.
- B5. **Suivi des erreurs** · 10 minutes (ancien point 3) : Sentry, région Europe ; `/api/health` répond encore `"errors":false`.
- B6. **« Confirm email » dans Supabase** · 2 minutes (ancien point 0 bis) : utile seulement pour l’inscription d’un nouveau coach avant le domaine.
- B7. **Alertes sur ton téléphone** · 3 minutes (anciens points 8 et 00 bis bis) : CoachOS ouverte depuis son icône › « Reçois les alertes ici » › « Activer », puis dire la phrase affichée.
- B8. **Sauvegarde** · 2 minutes (ancien point 5) : `npm run db:backup` de temps en temps, et effacer les fichiers de plus de 30 jours.
- B9. **Textes légaux, éditeur, prix et nom** · 20 minutes (anciens points 7, 7 quater et 18) : relire `/confidentialite`, `/conditions`, `/mentions-legales` ; à faire relire par un professionnel ; le prix et le nom sont à toi. À trancher aussi, au moment de vendre : « gratuit jusqu’à 3 élèves » à la place de l’essai de 30 jours (rapport « CoachOS face à ses 10 concurrents directs », 8 décembre).
- B18. **Strava coupé** · 10 minutes (retour du 30 décembre) : Strava exige un abonnement actif du compte qui a créé l’application. Ouvrir strava.com/settings/api avec ce compte, reprendre l’abonnement, réactiver l’application si c’est proposé, porter l’accès de 1 à 10 élèves, puis essayer « Depuis Strava » (décision 2026-12-30-strava-en-pause).
- B10. **Strava et Garmin** (ancien point 00 terdecies) : avant de dépasser 10 élèves reliés ou de vendre, envoyer l’e-mail préparé à Strava ; pour Garmin, décider au nom de qui demander l’accès (ta société, ou toi comme indépendant). L’analyse des concurrents du 8 décembre en fait notre retard n° 1 : demander l’accès au programme développeur Garmin dès que possible, le délai ne dépend pas de nous.
- B12. **Allumer le brouillon de l’IA sous un message** · 3 minutes (décision 2026-12-08-messages-a-traiter) : Vercel › Settings › Environment Variables › `COACHOS_AI_MESSAGE_REPLY` = `1` › Redeploy. Puis l’essayer sur un vrai message d’élève. La politique de confidentialité version 7 le décrit : à faire relire avec les autres textes (B9).
- B13. **Essayer le point de la semaine** · 2 minutes : dossier d’un élève › Progression › « Activer le point de la semaine » ; l’élève le voit sur « Aujourd’hui » du vendredi au mardi.
- B14. **Voir « Vue par l’élève »** · 1 minute : ouvre une séance avec ton compte élève de test, puis regarde ton calendrier de coach : la séance porte « Vue par l’élève ».
- B15. **Exiger les parcours de bout en bout** · 2 minutes : GitHub › Settings › Rules › « main protégé » › Require status checks › ajouter « Parcours de bout en bout » (désormais vert en 5 à 8 min).
- B17. **Application Google pour Google Agenda** · 20 minutes, gratuit (migration appliquée en ligne le 30 décembre) : console.cloud.google.com › nouveau projet « CoachOS » › API et services › Bibliothèque › « Google Calendar API » › **Activer** ; Google Auth Platform › Branding (nom CoachOS, ton e-mail) › Audience : **External**, mode **Testing**, tes comptes testeurs › Accès aux données : `calendar.app.created` et `calendar.freebusy` › Clients › **Create client** › Web application › URI de redirection `https://coach-os-xi-kohl.vercel.app/api/google/callback` ; ID et secret dans Vercel (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) › Redeploy. Puis Calendrier › « Le mien » › « Relier Google Agenda ». En mode Testing, relier à nouveau tous les 7 jours ; pour tous, validation Google (demande le domaine, B2).
- B11. **Paiement en mode test** · 20 minutes (ancien point 9) : compte Stripe et deux clés ; étape 6 du plan, pas avant.

**C. Contenus que toi seul peux fournir**

- C1. **Remplir « Ma méthode »** (D-275) : Bibliothèque › Ma méthode › « Partir d’un exemple » › corrige avec tes mots › ajoute tes sports › « Enregistrer ».
- C2. **Tes temps « sans CoachOS »** (D-264) : Paramètres › Mon temps.
- C3. **Ta voix pour le suivi** · 10 minutes (D-223, ancien point 00 quater) : fiche [VOIX_A_ENREGISTRER.md](VOIX_A_ENREGISTRER.md).
- C4. **Les machines de ton club** · 15 minutes à la salle (ancien point 00 bis) : [MACHINES_A_COCHER.md](MACHINES_A_COCHER.md).
- C5. **Relire les 34 dessins d’exercices** (prioritaire : sans eux, squat et pompes n’ont pas d’image chez l’élève) · 10 minutes (ancien point 14) : dis « tout validé » ou ceux à corriger ; tes élèves ne voient que les dessins validés.
- C6. **Relire les séances CoachOS** · 20 minutes (D-214, ancien point 00 ter) ; aussi celles d’endurance (zones et durées), de course à pied, de remise en forme, Hyrox et CrossFit, les 19 programmes CoachOS et les 30 fiches d’éducatifs : Bibliothèque › Séances CoachOS et › Éducatifs.
- C7. Facultatif : vidéos de base des 34 exercices ([VIDEOS_DE_BASE.md](VIDEOS_DE_BASE.md)).
- C9. **Essayer les écrans allégés** · 5 minutes sur ton téléphone : Accueil, Calendrier, dossier d’un élève › Progression, Bibliothèque, Paramètres ; dis ce qui manque ou reste lourd.
- C10. **Bilan approfondi** : remplir « Pour aller plus loin » avec un vrai élève pendant un appel, et dire ce qui manque.
- C11. **Mot de passe et Samsung** : essayer « Mot de passe oublié » avec un compte de test (demande dans l’app, lien dans Safari) ; confirmer l’installation par Chrome sur le Samsung.
- C8. **Relire les 39 fiches conseils** · 15 minutes : Bibliothèque › Conseils › Fiches CoachOS ; en ajouter et publier quelques-unes, et essayer « Depuis un PDF » avec un vrai document.

**D. Questions qui attendent ta réponse**

- Ma méthode (D-275) : veux-tu aussi un tableau niveau × sport, ou niveau d’un côté et sport de l’autre te suffit ?
- Méthode de l’IA (D-261 à D-263) : la hausse te paraît-elle juste pour tes élèves ? Quelles alertes « Méthode · … » sont utiles ou de trop ? 5 zones pour les débutants te conviennent-elles ?
- Score d’endurance (D-238) : veux-tu le voir aussi sur Aujourd’hui ?
- Calendrier (D-221) : l’appui long pour glisser une séance est-il trop court ou trop long ?
- Vocal (D-273) : se lit-il sur ton iPhone ? Sinon, le lecteur l’écrit dessous : dis-le-moi, avec le téléphone de l’élève (iPhone ou Android).
- Voix (D-223) : la liste des 28 phrases te va-t-elle ?

**E. À essayer en ligne, quand tu veux**

Dis-moi ce qui accroche, avec une photo d’écran ; un point essayé se retire de cette liste.

- **Du 10 décembre** : « + » sur Programme avec ton compte élève de test, puis le retour côté coach (« Hors programme ») (décision 2026-12-10-seance-libre-rapide).
- **Du 8 décembre au soir** : Accueil « À décider » et brief du matin ; Élèves › sélection et actions en lot ; « Préparer la semaine » ; Bibliothèque › Programmes CoachOS, à donner à un élève de test ; un élève en Hyrox ou CrossFit avec une séance AMRAP ou EMOM, chrono et score (décisions 2026-12-08 du plan « côté coach » et des packs).
- **Du 8 décembre** : côté élève, Aujourd’hui en une carte et la ligne de régularité après « Faite » ; côté coach, Calendrier › « Copier sur la suivante » (décision 2026-12-08-audit-interface).
- **Du 7 décembre** : « Séance faite ? » puis « Depuis Strava » sous la durée de la séance, avec ton compte élève de test (D-276) ; Messages et retours dans la même boîte (D-272, D-249) ; Accueil en tuiles (D-271) ; « Renseigner la VMA » de quatre façons (D-270), aussi dans Repères d’entraînement (D-279) ; côté élève, Progression › Mes zones affiche la VMA estimée d’après le chrono du bilan (D-280 ; bilan d’avant D-262 : remplir « Ton repère récent ») ; « Retour » sur chaque écran et distance juste (D-265 à D-268) ; publier la semaine ou tout le programme (D-269) ; bilan plus complet, programme par phases et « Mes zones » (D-261 à D-263) ; cartes de tâches, semaine du dossier, course au calendrier, élève qui glisse une séance, programme IA de 20 semaines (D-248 à D-259).
- **Plus anciens** : l’IA sur tes vrais usages : dictée, programme, import en photo ou PDF (ancien point 0) ; objectif de l’élève et « Créer son programme » (D-244 à D-247) ; lien d’invitation avec une autre adresse (D-217) ; aperçu de la bibliothèque et glisser au doigt (D-221) ; graphique de progression par sport (D-220, D-224) ; visite et guide iPhone (D-222) ; audit d’usage et « Machine prise ? » (D-225 à D-230) ; « Mon cycle » (D-213) ; « Une idée, un souci ? » (D-211) ; « Suivre la séance » et le repos entre deux séries (D-172, D-210) ; installation guidée (D-171) ; vidéo filmée au téléphone (D-173).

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

Aperçu « interrupteur commercial allumé » sur données fictives : configuration `coachos-vente` de `.claude/launch.json` (port 3300).

Mode Supabase (connexion réelle). Docker Desktop doit être ouvert, baleine immobile :

```bash
npm run supabase:start   # base 54322, API 54321, e-mails de test http://127.0.0.1:54324
npm run supabase:env     # écrit apps/web/.env.local (conserve les réglages ajoutés à la main : clés VAPID, IA)
npm run supabase:seed    # comptes Auth fictifs + données métier
npm run dev              # http://localhost:3000/login
npm run supabase:migrate # applique les nouvelles migrations à Supabase local
npm run test:pg          # boucle/droits + concurrence sur Supabase. Refuse si la base contient d’autres comptes que le jeu fictif (D-019)
npm run db:backup        # copie schéma, données et historique des migrations de la base EN LIGNE dans backups/ (hors Git)
npm run db:restore -- <horodatage> "<adresse>"  # restaure dans un projet Supabase NEUF ; refuse toute base non vide (D-163)
npm run supabase:stop
```

Sans `apps/web/.env.local`, l’application repasse en mode PGlite + `/demo`. Supabase local démarre avec le stockage de fichiers (D-173) ; une sauvegarde locale des données de recette, prise avant ce redémarrage, est restée hors du dépôt. Comptes fictifs : `marine.roy@`, `camille.laurent@`, `noah.dubois@`, `hugo.petit@`, `lea.moreau@` suivis de `demo.coachos.test`, mot de passe `DEMO_PASSWORD` de `apps/web/server/db/fixtures.ts` (Supabase local uniquement). Le serveur de développement se lance dans un onglet du Terminal. La base locale contient aussi les données de recette du fondateur (comptes paul.coach et emma) : ne jamais la remettre à zéro sans son accord (D-019).

## Écarts et dette connus

- Vocaux (3 Mo) et logos (512 Kio) restent en base, comme les vidéos envoyées avant D-173 (lues comme avant). La sauvegarde de la base n’inclut pas les fichiers du stockage (D-173).
- Mode simple mémorisé par appareil (cookie, comme le thème) : le téléphone et l’ordinateur gardent chacun le leur (D-169).
- Supabase local contient trois comptes fictifs de la tranche D-169 (`julien.trail@`, `sofia.force@`, `camille.petit@` suivis de `demo.coachos.test`, mot de passe `DEMO_PASSWORD`) et leurs 65 fiches.
- Langue : « English » enregistré, interface en français seulement (hors périmètre, D-120).
- Un compte peut être coach et athlète du même espace s’il accepte sa propre invitation : cas non bloqué, à trancher.
- `npm run build` pendant `npm run dev` corrompt le cache du serveur de développement : relancer le serveur ensuite.
- Démo locale : l’espace « Atelier Endurance » contient des fiches de test (« Aperçu Test ») ajoutées pendant les vérifications.

## Où sont les choses

- Contrat : `supabase/migrations/` (SQL, additif), `contracts/openapi.json`, `docs/05_DATABASE.md`, `docs/06_API.md`.
- Domaine (règles pures, testées) : `packages/domain/src/`.
- Serveur : `apps/web/server/commands/` (écritures, droits vérifiés en base), `apps/web/server/repo/` (lectures sous RLS), `apps/web/app/api/v1/` (routes du contrat), `apps/web/server/http.ts` (enveloppes : origine, session, idempotence).
- Écrans : `apps/web/app/coach/[wid]/…`, `apps/web/app/athlete/[wid]/…`, composants dans `apps/web/components/`, styles dans `apps/web/app/globals.css`.
- Mise en ligne : [MISE_EN_LIGNE.md](MISE_EN_LIGNE.md) (variables, réglages, sauvegarde), `.github/workflows/ci.yml` (contrôles), `scripts/migrate-remote.mjs` (migrations à la construction), `apps/web/vercel.json`.
- Recette du fondateur : [GUIDE_RECETTE.md](GUIDE_RECETTE.md).
