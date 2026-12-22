import { z } from "zod";

export const markNotificationReadSchema = z.object({
  notificationId: z.string().min(1),
}).strict();

// getCustomerNotifications: the office reads one customer's alerts on that customer's Admin page
// (launch plan Phase 2: staff no longer read other people's notifications directly).
export const getCustomerNotificationsSchema = z.object({ customerId: z.string().min(1).max(200) }).strict();
const customerNotificationRowSchema = z.object({
  id: z.string(), tenantId: z.string(), userId: z.string(), type: z.string(), title: z.string(), body: z.string(),
  entityType: z.string().nullable(), entityId: z.string().nullable(), createdAt: z.string(), readAt: z.string().nullable(),
}).strict();
export const getCustomerNotificationsResponseSchema = z.object({ notifications: z.array(customerNotificationRowSchema) }).strict();
export type GetCustomerNotificationsResponse = z.infer<typeof getCustomerNotificationsResponseSchema>;
