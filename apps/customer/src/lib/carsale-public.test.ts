import { expect, it, vi } from "vitest";
vi.mock("expo/fetch", () => ({ fetch: vi.fn() }));
vi.mock("./firebase", () => ({ auth: { currentUser: null, authStateReady: async () => undefined }, functions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => async () => ({ data: { listings: [{ id: "a", status: "live", source: "studio", photoUrls: [], photoUrl: "https://x.test/a" }, { id: "b", status: "live", source: "studio", photoUrls: [], photoUrl: null }] } }) }));
import { getCarListings } from "./carsale-service";

it("a visitor who has not signed in sees the photo the office chose", async () => {
  expect((await getCarListings()).map((l) => l.photoUrls)).toEqual([["https://x.test/a"], []]);
});
