"use client";
import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

export type ThreadMessage = { id: string; from: "customer" | "office"; text: string; createdAt: string; officeReadAt: string | null };
export type InboxMessage = ThreadMessage & { customerId: string; customerName: string };
export type Conversation = { customerId: string; customerName: string; last: InboxMessage; unread: number };

export async function loadThread(customerId: string): Promise<ThreadMessage[]> {
  const r = await httpsCallable<{ customerId: string }, { messages: ThreadMessage[] }>(functions, "listOfficeMessages")({ customerId });
  return r.data.messages;
}
export async function loadInbox(): Promise<InboxMessage[]> {
  const r = await httpsCallable<Record<string, never>, { inbox: InboxMessage[] }>(functions, "listOfficeMessages")({});
  return r.data.inbox;
}
export async function markRead(customerId: string): Promise<void> {
  await httpsCallable(functions, "markOfficeMessagesRead")({ customerId });
}

/** One row per customer, newest conversation first, with how many of their messages are unread. */
export function conversations(inbox: InboxMessage[]): Conversation[] {
  const by = new Map<string, Conversation>();
  for (const m of inbox) {
    const c = by.get(m.customerId);
    if (!c) by.set(m.customerId, { customerId: m.customerId, customerName: m.customerName, last: m, unread: m.officeReadAt ? 0 : 1 });
    else { if (m.createdAt > c.last.createdAt) c.last = m; if (!m.officeReadAt) c.unread++; }
  }
  return [...by.values()].sort((a, b) => b.last.createdAt.localeCompare(a.last.createdAt));
}
