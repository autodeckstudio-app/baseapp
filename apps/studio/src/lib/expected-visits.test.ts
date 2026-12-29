import { expect, it, vi } from "vitest";
vi.mock("firebase/functions", () => ({ httpsCallable: vi.fn() }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "id" }));
vi.mock("./firebase", () => ({ functions: {} }));
import { walkinFromVisit } from "./expected-visits";

const row = (problem: string) => ({ customerId: "c", vehicleId: "v", lines: [{ serviceId: "a" }, { serviceId: "b" }], problem }) as never;
it("what the customer told us goes with the car", () => {
  expect(walkinFromVisit(row(" A noise when I brake ")).params).toEqual({ customerId: "c", vehicleId: "v", services: "a,b", note: "A noise when I brake" });
  expect(walkinFromVisit(row("")).params).not.toHaveProperty("note");
  expect(walkinFromVisit(row("x".repeat(900))).params.note).toHaveLength(500);
});
