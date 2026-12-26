/** One text message in the chat on a job, between the customer and the studio. Text only. */
export interface JobMessage {
  id: string;
  tenantId: string;
  studioId: string;
  jobId: string;
  customerId: string;
  sender: "customer" | "studio";
  /** Studio first name shown to the customer. Null for customer messages. */
  senderName: string | null;
  text: string;
  createdAt: string; // ISO
}
