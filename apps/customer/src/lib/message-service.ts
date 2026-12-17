import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

// App messages with the studio office, both ways. The office's replies also arrive as alerts.
export type ThreadMessage = { id: string; from: "customer" | "office"; text: string; createdAt: string };

export async function getMyMessages(): Promise<ThreadMessage[]> {
  const r = await httpsCallable<Record<string, never>, { messages: ThreadMessage[] }>(functions, "getMyMessages")({});
  return r.data.messages;
}
export async function sendOfficeMessage(text: string): Promise<void> {
  await httpsCallable<{ text: string }, { id: string }>(functions, "sendOfficeMessage")({ text: text.trim() });
}
/** Matches the server: 2 to 500 characters after trimming. */
export const messageReady = (text: string): boolean => { const n = text.trim().length; return n >= 2 && n <= 500; };
