import { expect, it, vi } from "vitest";
vi.mock("../lib/firebase", () => ({ functions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => async () => ({ data: {} }) }));
vi.mock("../lib/auth-context", () => ({ useAdminAuth: () => ({ user: null, claims: null }) }));
import { CONFIRM_WORDS, deleteAll, downloadAll, toCsv, type OldMessage } from "./OldMessagesPanel";

const m = (id: string, text = "hi", extra: Partial<OldMessage> = {}): OldMessage => ({
  id, createdAt: "2026-10-01T10:00:00Z", studioId: "s1", jobId: "j1", customerId: "c1", sender: "customer", senderName: "", text, ...extra,
});

it("downloads every page until the server says there is no next page", async () => {
  const pages = [{ rows: [m("a"), m("b")], next: "b", total: 3 }, { rows: [m("c")], next: null, total: 3 }];
  const seen: unknown[] = [];
  const rows = await downloadAll(async (d) => { seen.push(d); return { data: pages.shift()! }; });
  expect(rows.map((r) => r.id)).toEqual(["a", "b", "c"]);
  expect(seen).toEqual([{}, { startAfter: "b" }]);
});

it("writes a CSV that keeps commas, quotes, new lines and formula-looking text safe", () => {
  const csv = toCsv([m("a", 'He said "ok", then\nleft'), m("b", "=1+1", { senderName: "Ravi" })]);
  const lines = csv.replace(/^\uFEFF/, "").split("\r\n");
  expect(lines[0]).toBe("createdAt,studioId,jobId,customerId,sender,senderName,text,id");
  expect(csv).toContain('"He said ""ok"", then\nleft"');
  expect(csv).toContain(",Ravi,'=1+1,b");
});

it("deletes with the confirm words and the downloaded count until nothing is left", async () => {
  const replies = [{ deleted: 300, remaining: 50 }, { deleted: 50, remaining: 0 }];
  const seen: unknown[] = [];
  const n = await deleteAll(async (d) => { seen.push(d); return { data: replies.shift()! }; }, 350);
  expect(n).toBe(350);
  expect(seen).toEqual([{ confirm: CONFIRM_WORDS, exportedCount: 350 }, { confirm: CONFIRM_WORDS, exportedCount: 350 }]);
});
