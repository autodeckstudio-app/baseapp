import type { NotificationEntityType, NotificationType } from "@autodeck/core";

export interface NotificationDraft {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  entityType: NotificationEntityType | null;
  entityId: string | null;
  // When set, used as the notification document id so a retried source event cannot create a second one.
  dedupeKey?: string;
}
