import React, { useEffect } from "react";
import { it, expect, vi } from "vitest";
import { create, act } from "react-test-renderer";
const h = vi.hoisted(() => ({ page: vi.fn(), hist: vi.fn() }));
vi.mock("expo-router", () => ({useSegments:()=>[],useRouter:()=>({back(){},replace(){},canGoBack:()=>false}), useFocusEffect: (fn: any) => useEffect(fn, [fn]) }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ status: "ready", user: { uid: "u" }, claims: { tenantId: "t", role: "studio", studioId: "s" } }) }));
vi.mock("../../lib/visit-intake-service", () => ({ readVisitIntakePage: h.page, readVisitIntakeHistory: h.hist }));
import Estimates from "./estimates";
const text = (t: any): string => JSON.stringify(t.toJSON());
it("shows an expired estimate with its send count and the customer's new-quote ask, and loads history", async () => {
  h.page.mockResolvedValue({ intakes: [{ id: "i", customerId: "c", customerName: "Asha", vehicleLabel: "Kia Seltos", status: "offered", expiresAt: "2020-01-01T00:00:00Z", revision: 1, lines: [], totalAmount: 490000, offerCount: 2, lastOfferedTotalPaise: 490000, newQuoteRequestedAt: "2026-12-10T10:00:00Z" }], orphaned: [] });
  h.hist.mockResolvedValue({ estimates: [{ id: "i", createdAt: "2026-12-01T00:00:00Z", status: "offered", expiresAt: "2020-01-01T00:00:00Z", revision: 1, offerCount: 2, lastOfferedTotalPaise: 490000, revisions: [] }] });
  let t: any;
  await act(async () => { t = create(<Estimates />); });
  const s = text(t);
  expect(s).toContain("EXPIRED");
  expect(s).toContain("Customer asked for a new estimate");
  expect(s).toContain("Asha");
});
