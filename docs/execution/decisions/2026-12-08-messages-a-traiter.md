# Messages : filtre « À traiter » et brouillon de l’IA dans la conversation · 2026-12-08

- **Problème ou demande.** Étape 3 du plan concurrentiel (décision 2026-12-08-semaine-effectif) et suite prévue de D-272 : dans Messages, le coach ne pouvait pas isoler ce qui l’attend, et l’IA ne proposait une réponse que sous un retour de séance.
- **Décision.** En tête de la liste, « Tout » ou « À traiter » avec son compte : message de l’élève sans réponse, message non lu, retour de séance en attente. Le choix est gardé d’une page à l’autre (témoin `coachos_messages_filter`, préférence d’affichage). Dans la conversation, quand l’élève a écrit en dernier, « Proposer une réponse (IA) » pose un brouillon dans le champ : le coach corrige et envoie lui-même ; l’issue est notée comme pour un retour (D-206).
- **IA.** Route `POST …/athletes/{aid}/conversations/ai-reply` (contrat OpenAPI à jour) : les huit derniers messages écrits, sans nom ; ni vocal, ni retour, ni activité, donc rien de Strava. Tracée dans `ai_suggestions` sous le module `feedback` (`kind: message`). Aucune migration.
- **Interrupteur (ajout du même jour).** La politique de confidentialité en ligne (version 6) dit que les messages ne partent pas vers l’IA. Le brouillon pour un message est donc éteint en production (`COACHOS_AI_MESSAGE_REPLY`, bouton et route) jusqu’à l’accord du fondateur et une version 7 de la politique. **Accord donné le 8 décembre** (« Allumer et mettre à jour le texte ») : politique passée en version 7 (les huit derniers messages écrits partent quand le coach demande un brouillon ; texte à faire relire par un professionnel) ; le fondateur allume en ajoutant `COACHOS_AI_MESSAGE_REPLY=1` dans Vercel. Le filtre et le brouillon sous un retour de séance ne changent pas.
- **Raison.** TrueCoach et Everfit ont une boîte « à traiter » ; la nôtre ajoute le brouillon selon la méthode du coach, notre avance.
- **Vérifié / non vérifié.** Vérifié : tests du domaine et du serveur (abstention sans appel, sans nom, droits : élève, autre espace, élève inconnu), contrat, typecheck, lint, parcours `messages-a-traiter` à 1440 et 390 px (élève refusé : 404). Non vérifié : l’IA réelle en ligne sur un vrai message.
- **Réexamen.** Un « Merci ! » de l’élève reste « à traiter » tant que le coach n’a pas répondu : si cela gêne, compter une réaction du coach comme une réponse.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Messages** : filtre « À traiter » et brouillon de l’IA dans la conversation (décision 2026-12-08-messages-a-traiter).
- En cours et à suivre : suite du plan concurrentiel : pastilles dans la semaine de l’élève et son dossier, questionnaire de forme (migration).
- Pour le fondateur : ajouter `COACHOS_AI_MESSAGE_REPLY=1` dans Vercel puis redéployer, et essayer « Proposer une réponse (IA) » sur un vrai message d’élève ; faire relire la politique de confidentialité version 7 par un professionnel.
