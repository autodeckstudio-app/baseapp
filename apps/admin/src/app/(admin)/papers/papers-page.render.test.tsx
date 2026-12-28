import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
const claims = { tenantId: "t", role: "admin", studioId: null };
vi.mock("../../../lib/auth-context", () => ({ useAdminAuth: () => ({ claims, user: null }) }));
vi.mock("../../../lib/firebase", () => ({ db: {}, functions: {} }));
vi.mock("../../../lib/test-records-service", () => ({ takeOut: vi.fn() }));
vi.mock("../../../lib/papers-service", () => ({ resolvePaperEvidence: vi.fn(), listenToPapers: (_t: string, _s: string, _f: string, on: (r: object[]) => void) => { on(["ok", "gone", "slow"].map((id) => ({ id: `p-${id}`, vehicleId: id }))); return () => undefined; } }));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, _c: string, id: string) => id,
  getDoc: async (id: string) => { if (id !== "ok") throw Object.assign(new Error(id), { code: id === "gone" ? "permission-denied" : "unavailable" }); return { id, exists: () => true, data: () => ({ model: "Seltos" }) }; },
}));
const seen = vi.fn();
vi.mock("../../../experience/PapersView", () => ({ PapersView: (p: object) => { seen(p); return null; } }));
import PapersPage from "./page";

it("a car that is gone never hides the others, and one that could not be read is not called gone", async () => {
  vi.stubGlobal("window", { location: { search: "" } });
  let r!: ReactTestRenderer;
  await act(async () => { r = create(<PapersPage />); });
  const p = seen.mock.lastCall![0] as { vehiclesById: Map<string, { model: string }>; orphans: Set<string> };
  expect([...p.vehiclesById.keys()]).toEqual(["ok"]);
  expect([...p.orphans]).toEqual(["p-gone"]);
  await act(async () => { r.unmount(); });
});
