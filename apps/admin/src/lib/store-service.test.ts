import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ calls: [] as string[], info: {} as unknown }));
vi.mock("./firebase", () => ({ functions: {} }));
vi.mock("firebase/functions", () => ({
  httpsCallable: (_: unknown, name: string) => async () => {
    h.calls.push(name);
    return { data: name === "getBackendInfo" ? h.info : name === "listStoreOrders" ? { orders: [] } : { settings: { open: false, deliveryPaise: 0 }, products: [] } };
  },
}));

import { listStoreOrders, listStoreProducts } from "./store-service";
import { resetBackendInfo } from "./backend-info";

describe("store screens and the store launch switch", () => {
  beforeEach(() => {
    h.calls = [];
    resetBackendInfo();
  });

  it("sends no store request when the backend says the store is off, and shows the server's words", async () => {
    h.info = { apiVersion: 1, minClientApiVersion: 1, features: { store: false, staffDocuments: false } };
    await expect(listStoreOrders()).rejects.toMatchObject({ message: "The store is not open yet.", code: "functions/failed-precondition" });
    await expect(listStoreProducts()).rejects.toThrow("The store is not open yet.");
    expect(h.calls).toEqual(["getBackendInfo"]);
  });

  it("asks as before when the backend is older and does not say", async () => {
    h.info = { apiVersion: 1, minClientApiVersion: 1 };
    await expect(listStoreOrders()).resolves.toEqual({ orders: [] });
    expect(h.calls).toEqual(["getBackendInfo", "listStoreOrders"]);
  });
});
