"use client";
// Launch plan Phase 2: the retired per-job chat. Owner (superadmin) only. Step 1 downloads every
// old message to a spreadsheet file (CSV). Step 2, offered only after a full download in this
// visit, deletes them. The server checks the role again, refuses to delete more than was
// downloaded, and audit-logs both steps.
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
import { useAdminAuth } from "../lib/auth-context";

export type OldMessage = { id: string; createdAt: string; studioId: string; jobId: string; customerId: string; sender: string; senderName: string; text: string };
type ExportPage = { rows: OldMessage[]; next: string | null; total: number };
type ExportCall = (d: { startAfter?: string }) => Promise<{ data: ExportPage }>;
type DeleteCall = (d: { confirm: string; exportedCount: number }) => Promise<{ data: { deleted: number; remaining: number } }>;

export const CONFIRM_WORDS = "DELETE OLD MESSAGES";
const COLUMNS: Array<keyof OldMessage> = ["createdAt", "studioId", "jobId", "customerId", "sender", "senderName", "text", "id"];

export async function downloadAll(call: ExportCall): Promise<OldMessage[]> {
  const rows: OldMessage[] = [];
  let startAfter: string | undefined;
  for (let page = 0; page < 1000; page++) {
    const r = (await call(startAfter ? { startAfter } : {})).data;
    rows.push(...r.rows);
    if (!r.next) return rows;
    startAfter = r.next;
  }
  throw new Error("too many pages");
}

/** CSV that opens cleanly in Excel or Google Sheets. Cells that start with = + - @ are prefixed so they stay text. */
export function toCsv(rows: OldMessage[]): string {
  const cell = (v: string) => {
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "\uFEFF" + [COLUMNS.join(","), ...rows.map((r) => COLUMNS.map((c) => cell(r[c] ?? "")).join(","))].join("\r\n") + "\r\n";
}

export async function deleteAll(call: DeleteCall, exportedCount: number): Promise<number> {
  let total = 0;
  for (let page = 0; page < 1000; page++) {
    const r = (await call({ confirm: CONFIRM_WORDS, exportedCount })).data;
    total += r.deleted;
    if (r.remaining === 0 || r.deleted === 0) return total;
  }
  return total;
}

function saveFile(csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = `autodeck-old-messages-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}

export function OldMessagesPanel({
  exportCall = httpsCallable(functions, "exportOldMessages") as unknown as ExportCall,
  deleteCall = httpsCallable(functions, "deleteOldMessages") as unknown as DeleteCall,
}: { exportCall?: ExportCall; deleteCall?: DeleteCall }) {
  const { user, claims } = useAdminAuth();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState<number | null>(null);
  const [typed, setTyped] = useState("");
  if (!user || claims?.role !== "superadmin") return null;

  async function download() {
    if (busy) return;
    setBusy(true);
    setNote("Preparing the file…");
    try {
      const rows = await downloadAll(exportCall);
      if (rows.length === 0) {
        setNote("There are no old messages. Nothing to download or delete.");
        setDownloaded(null);
      } else {
        saveFile(toCsv(rows));
        setDownloaded(rows.length);
        setNote(`Downloaded ${rows.length} old messages. Keep the file safe before deleting.`);
      }
    } catch {
      setNote("Couldn't download. Nothing was changed; try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy || downloaded === null || typed.trim() !== CONFIRM_WORDS) return;
    setBusy(true);
    setNote("Deleting old messages…");
    try {
      const n = await deleteAll(deleteCall, downloaded);
      setNote(`Done. ${n} old messages deleted.`);
      setDownloaded(null);
      setTyped("");
    } catch {
      setNote("Couldn't finish deleting. Download the file again, then delete again.");
      setDownloaded(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ax-panel" aria-labelledby="old-messages-title">
      <h2 id="old-messages-title" className="ax-title">Old job messages</h2>
      <p>The chat on jobs was switched off. First download the old messages as a spreadsheet file, then delete them.</p>
      <button type="button" className="ax-button" disabled={busy} onClick={() => void download()}>
        {busy && downloaded === null ? "Working…" : "1. Download old messages"}
      </button>
      {downloaded !== null ? (
        <div>
          <label htmlFor="old-messages-confirm">To delete all {downloaded} messages, type {CONFIRM_WORDS}</label>
          <input id="old-messages-confirm" className="ax-input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          <button type="button" className="ax-button" disabled={busy || typed.trim() !== CONFIRM_WORDS} onClick={() => void remove()}>
            2. Delete old messages
          </button>
        </div>
      ) : null}
      {note ? <p role="status">{note}</p> : null}
    </section>
  );
}
