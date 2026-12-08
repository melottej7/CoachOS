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
  /** Côté coach : le dernier message du fil vient de l’élève, il attend une réponse (filtre « À traiter »). */
  awaiting?: boolean;
  active: boolean;
}

/** Témoin du filtre de Messages côté coach (« todo » ou « all »), écrit par la liste et lu au serveur par `MessagesLayout`. Préférence d’affichage, sans donnée personnelle. */
export const MESSAGES_FILTER_COOKIE = 'coachos_messages_filter';
