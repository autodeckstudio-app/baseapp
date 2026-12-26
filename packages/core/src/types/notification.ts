// Customer-facing notification record. Written exclusively by the
// onAuditLogCreated trigger (functions/src/functions/notification/) â the
// AuditLog is the sole authoritative event source (Phase 2C architecture
// audit). No client ever writes this collection.
export type NotificationType =
  | "job_delayed"
  | "booking_confirmed"
  | "booking_cancelled"
  | "booking_rescheduled"
  | "booking_missed"
  | "vehicle_received"
  | "quality_check"
  | "vehicle_delivered"
  | "job_started"
  | "job_completed"
  | "payment_successful"
  | "payment_failed"
  | "refund_sent"
  | "invoice_issued"
  | "membership_activated"
  | "membership_expired"
  | "gift_earned"
  | "approval_requested"
  | "approval_approved"
  | "approval_rejected"
  | "pickup_confirmed"
  | "pickup_declined"
  | "winback"
  | "expiry_reminder"
  | "booking_reminder"
  | "job_message"
  | "job_message_staff"
  | "quote_ready"
  | "quote_approved"
  | "quote_declined"
  | "office_message"
  | "price_changed"
  | "service_changed"
  | "order_update"
  | "price_alert_staff"
  | "quote_alert_staff"
  | "floor_alert_staff"
  | "money_to_collect_staff"
  | "reschedule_declined"
  | "paper_verified"
  | "paper_rejected"
  | "protection_verified"
  | "store_order_update"
  | "listing_approved"
  | "listing_rejected";

// Entities the customer app can navigate to from a notification. Job/Payment
// source events are resolved down to their owning Booking at write time
// (the customer app has no standalone job or payment detail screen).
export type NotificationEntityType = "VisitIntake" | "Booking" | "Invoice" | "Membership" | "Gift" | "Approval" | "Job" | "Message" | "Quote" | "StoreOrder" | "Vehicle" | "Listing";

export interface Notification {
  id: string; // == auditLogId â deterministic idempotency key (see spec)
  tenantId: string;
  userId: string; // recipient â Firebase Auth uid (customerId)
  auditLogId: string; // source event; doubles as this doc's idempotency key
  type: NotificationType;
  title: string;
  body: string;
  entityType: NotificationEntityType | null;
  entityId: string | null;
  createdAt: string;
  readAt: string | null;
  /** The customer has no app: the Office still has to send these words (customer-words.ts). */
  toTell?: boolean;
  toldAt?: string;
  toldBy?: string;
}


/** The kinds of customer alert a customer can switch off in Settings. */
export type NotificationTopic = "visits" | "reminders" | "quotes" | "offers";
export type NotificationTopicPrefs = Record<NotificationTopic, boolean>;
export const NOTIFICATION_TOPICS: readonly NotificationTopic[] = ["visits", "reminders", "quotes", "offers"];

/**
 * Which Settings switch controls a notification. Staff alerts return null:
 * they are never filtered by customer preferences. A type missing from this
 * map is a visit update, so a new type is never silently dropped.
 */
export function notificationTopic(type: NotificationType): NotificationTopic | null {
  switch (type) {
    case "job_message_staff":
    case "price_alert_staff":
    case "quote_alert_staff":
    case "floor_alert_staff":
    case "money_to_collect_staff":
      return null;
    case "expiry_reminder":
    case "booking_reminder":
    case "membership_expired":
    case "gift_earned":
      return "reminders";
    case "payment_successful":
    case "payment_failed":
    case "refund_sent":
    case "invoice_issued":
    case "approval_requested":
    case "approval_approved":
    case "approval_rejected":
    case "quote_ready":
    case "quote_approved":
    case "quote_declined":
    case "price_changed":
    case "membership_activated":
      return "quotes";
    case "winback":
      return "offers";
    default:
      return "visits";
  }
}

/** True when the customer still wants a phone alert for this notification. */
export function wantsPushFor(
  prefs: { push?: boolean; topics?: Partial<NotificationTopicPrefs> } | null | undefined,
  type: NotificationType,
): boolean {
  const topic = notificationTopic(type);
  if (topic === null) return true;
  if (prefs?.push === false) return false;
  return prefs?.topics?.[topic] !== false;
}
