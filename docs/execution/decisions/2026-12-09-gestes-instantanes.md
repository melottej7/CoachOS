# Gestes instantanés · 2026-12-09

- **Problème ou demande.** Le fondateur trouve l’appli lente après une action : le message envoyé n’apparaissait qu’après la page relue, et entre l’accord du serveur et la page relue, les boutons se rallumaient sur l’ancien écran.
- **Décision.** Message (coach et élève) : la bulle « Envoi… » et le champ vide dès le toucher ; en cas d’échec, la bulle part et le texte revient dans le champ. « Faite », « En partie », « Pas faite » : « C’est envoyé à ton coach » dès l’accord du serveur. Boutons des actions du coach (`useAction`) et « Traité » : en attente jusqu’à la page relue.
- **Vérifié.** En local, avec 3 ms simulées par échange : bulle à 42 ms au lieu d’environ 380 ms ; confirmation de « Faite » à 184 ms, page relue à 333 ms ; parcours messagerie, messages à traiter et fluidité au vert ; typecheck. **Non vérifié :** en ligne et sur un vrai téléphone.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Gestes instantanés** : message affiché dès l’envoi, retour de séance confirmé tout de suite, boutons en attente jusqu’à la page relue (décision 2026-12-09-gestes-instantanes).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
