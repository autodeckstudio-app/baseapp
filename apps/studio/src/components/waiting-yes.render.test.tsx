// Cars here for several services have no job until the customer says yes, so Today must show them or nobody looks.
import { afterEach, expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
const h = vi.hoisted(() => ({ read: vi.fn(), push: vi.fn() }));
vi.mock("expo-router", () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock("../hooks/useCars", () => ({ useCars: () => ({}) }));
vi.mock("../lib/visit-intake-service", () => ({ readVisitIntakePage: (i: unknown) => h.read(i) }));
import { WaitingYes, waitingFor } from "./WaitingYes";

const row = { id: "i", vehicleId: "v", vehicleLabel: "Hyundai Creta", totalAmount: 30000, expiresAt: null, newQuoteRequestedAt: null, lines: [{ id: "a", name: "Brake pads" }, { id: "b", name: "Regular Wash" }] };
const show = async () => { let el!: ReactTestRenderer; await act(async () => { el = create(<WaitingYes tenantId="t" studioId="s" />); }); return el; };
afterEach(() => { h.read.mockReset(); });

it("shows the car, its work and who has to act; nothing at all when no car waits", async () => {
  h.read.mockResolvedValue({ intakes: [row] });
  const el = await show(), out = JSON.stringify(el.toJSON());
  for (const words of ["Waiting for a yes", "Hyundai Creta", "Brake pads, Regular Wash", "Customer decides"]) expect(out).toContain(words);
  h.read.mockResolvedValue({ intakes: [] });
  expect((await show()).toJSON()).toBeNull();
});
it("a failed read is said, never shown as no cars", async () => {
  h.read.mockRejectedValue(new Error("offline"));
  expect(JSON.stringify((await show()).toJSON())).toContain("did not load");
});
it("says whose turn it is", () => {
  expect(waitingFor({ ...row, totalAmount: null }, 0)).toBe("Office writes the price");
  expect(waitingFor({ ...row, newQuoteRequestedAt: "2026-12-24T00:00:00Z" }, 0)).toBe("Office writes the price");
  expect(waitingFor({ ...row, expiresAt: "2026-12-24T00:00:00Z" }, Date.parse("2026-12-25"))).toBe("Price ran out");
});
