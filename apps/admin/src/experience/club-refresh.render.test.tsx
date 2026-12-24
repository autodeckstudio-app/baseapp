import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ snapshot: null as null | ((s: unknown) => void), sends: [] as unknown[], tenant: "t", used: 1 }));
vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
vi.mock("../lib/auth-context", () => ({ useAdminAuth: () => ({ claims: { tenantId: h.tenant, role: "admin" } }) }));
vi.mock("../lib/use-labels", () => ({ useLabels: () => ({ c: "Synthetic member" }) }));
vi.mock("next/navigation", () => { const params = new URLSearchParams("show=club"), router = { replace: () => undefined }; return { useSearchParams: () => params, useRouter: () => router }; });
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: unknown }) => <a {...(p as object)}>{children as never}</a> }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
vi.mock("firebase/firestore", () => ({
  collection: (...a: unknown[]) => a, query: (...a: unknown[]) => a, where: (...a: unknown[]) => a, doc: (...a: unknown[]) => a,
  getDocs: async () => ({ docs: [] }), getDoc: vi.fn(), onSnapshot: (_q: unknown, cb: (s: unknown) => void) => { h.snapshot = cb; return () => undefined; },
}));
const member = (more = {}) => ({ id: "m", tenantId: "t", customerId: "c", planId: "p", tier: "platinum", status: "active", endDate: "2099-01-01", washesUsed: 0, washesTotal: 8, refreshesTotal: 1, refreshesUsed: h.used, createdAt: "2026-12-01", ...more });
const snap = (more = {}) => act(async () => { h.snapshot!({ docs: [{ data: () => member(more) }] }); });
vi.mock("firebase/functions", () => ({ httpsCallable: (_f: unknown, name: string) => async (args: unknown) => {
  if (name === "getMembershipPlans") return { data: { plans: [] } };
  if (name === "getMembershipUsage") return { data: { usage: [], refreshUsage: [{ id: "r", jobId: "j", usedAt: "2026-11-19", restoredAt: null }] } };
  if (name === "restoreMembershipRefresh") { h.sends.push(args); return { data: {} }; }
  if (name === "listStories") return { data: { stories: [] } };
  return { data: {} };
} }));
import Page from "../app/(admin)/offers/page";
import { RefreshRecords } from "./club-panels";

const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const words = (n: unknown): string => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(words).join("") : n && typeof n === "object" && "props" in n ? words((n as { props: { children?: unknown } }).props.children) : "");
const button = (r: ReactTestRenderer, w: string) => r.root.findAllByType("button").find((b) => words(b.props.children).includes(w))!;
const page = async () => { let r: ReactTestRenderer | undefined; await act(async () => { r = create(<Page />); }); return r as ReactTestRenderer; };
const why = (r: ReactTestRenderer, value: string) => act(async () => { r.root.findAll((n) => n.type === "input" && n.props["aria-label"] === "Why give it back")[0]!.props.onChange({ target: { value } }); });

it("gives an inside clean back only with a reason, and the balance changes only when the record does", async () => {
  h.sends = []; h.used = 1;
  const r = await page(); await snap();
  await act(async () => { button(r, "Synthetic member").props.onClick(); });
  expect(text(r)).toContain("1 of 1 used");
  await act(async () => { button(r, "Give back").props.onClick(); });
  expect(button(r, "Give it back").props.disabled).toBe(true);
  await why(r, " Synthetic duplicate record ");
  await act(async () => { r.root.findAllByType("form").at(-1)!.props.onSubmit({ preventDefault() {} }); });
  expect(h.sends).toEqual([{ membershipId: "m", refreshUsageId: "r", reason: "Synthetic duplicate record" }]);
  expect(text(r)).toContain("Given back."); expect(text(r)).toContain("1 of 1 used");
  h.used = 0; await snap(); expect(text(r)).toContain("0 of 1 used");
});
it("drops a late press after the panel has gone", async () => {
  const restore = vi.fn(async () => undefined), usage = async () => [{ id: "r", jobId: "j", usedAt: "2026-11-19", restoredAt: null }] as never;
  let r: ReactTestRenderer | undefined; await act(async () => { r = create(<RefreshRecords membershipId="m" usage={usage} restore={restore} />); });
  const g = r as ReactTestRenderer;
  await act(async () => { button(g, "Give back").props.onClick(); }); await why(g, "Synthetic");
  const late = g.root.findByType("form").props.onSubmit;
  await act(async () => { g.unmount(); }); await act(async () => { late({ preventDefault() {} }); });
  expect(restore).not.toHaveBeenCalled();
});
it("another business never sees the former one's members, even from a late answer", async () => {
  h.tenant = "t"; const r = await page(); const old = h.snapshot!;
  await snap(); expect(text(r)).toContain("Synthetic member");
  h.tenant = "new"; await act(async () => { r.update(<Page />); });
  await act(async () => { old({ docs: [{ data: () => member({ planId: "PRIVATE" }) }] }); });
  expect(text(r)).not.toContain("Synthetic member");
  await snap({ tenantId: "new" }); expect(text(r)).toContain("Synthetic member"); h.tenant = "t";
});
