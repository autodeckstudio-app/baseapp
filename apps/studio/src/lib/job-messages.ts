// Floor chat with the customer of one car. Reads and sends go through Cloud Functions (audit-logged);
// a sent message lands in the same thread the office uses, and the customer gets a push.
import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

export interface ChatMessage { id: string; from: "customer" | "office"; text: string; createdAt: string }
export interface JobThread { customerFirstName: string; onApp: boolean; phone: string | null; messages: ChatMessage[] }

export async function getFloorThread(jobId: string): Promise<JobThread> {
  return (await httpsCallable<{ jobId: string }, JobThread>(functions, "getFloorThread")({ jobId })).data;
}

export async function messageCustomerFromFloor(jobId: string, text: string): Promise<void> {
  await httpsCallable(functions, "messageCustomerFromFloor")({ jobId, text: text.trim() });
}

/** Ready-made lines staff can drop into the box and edit before sending. */
export const QUICK_REPLIES = [
  "Your car is ready. Come any time before 8 pm.",
  "We are running about 30 minutes late. Sorry for the wait.",
  "We found something extra. Please call us when you can.",
  "Work has started on your car.",
] as const;

/** Plain words for a failed read or send. */
export function chatErrorText(err: unknown): string {
  const m = err instanceof Error ? err.message : "";
  if (/visit is closed|another studio|not on the app/i.test(m)) return m.replace(/^.*?: /, "");
  if (/resource-exhausted|too many/i.test(m)) return "Too many messages at once. Wait a minute and try again.";
  return "That did not go through. Check the network and try again.";
}

/** "4:42 pm" today, "15 Dec, 4:42 pm" before. */
export function chatTime(iso: string, now = Date.now()): string {
  const d = new Date(iso);
  const day = (x: Date) => x.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toLowerCase();
  return day(d) === day(new Date(now)) ? time : `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}, ${time}`;
}
