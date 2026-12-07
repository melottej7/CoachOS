// Ligne de la liste des discussions ; l’affichage est dans views/messaging/conversation-list (refonte D-135, D-145).

export interface ConversationRow {
  key: string;
  href: string;
  name: string;
  /** D-215 : nom servant aux initiales quand le titre réunit coach et espace (« Marine · Atelier Endurance »). */
  avatarName?: string;
  team: boolean;
  initials: string;
  preview: string;
  when: string | null;
  unread: number;
  /** D-272 : retours de séance à traiter de cet élève (côté coach). */
  pending?: number;
  active: boolean;
}
