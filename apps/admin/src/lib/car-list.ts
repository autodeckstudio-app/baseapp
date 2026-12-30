"use client";

import { httpsCallable } from "firebase/functions";
import type { CarAddition, CarPaint, CarRequest } from "@autodeck/core";
import { connectCarList, loadCarList } from "@autodeck/ui/car-list";
import { functions } from "./firebase";

connectCarList(async () => (await httpsCallable<unknown, { added: CarAddition[] }>(functions, "getCarList", { timeout: 15000 })({})).data.added);
export { loadCarList };

/** Typed cars and colours waiting to join the list. */
export const getCarRequests = async (): Promise<CarRequest[]> => (await httpsCallable<unknown, { requests: CarRequest[] }>(functions, "getCarRequests")({})).data.requests;
/** The studio picture waiting to be shared; a short-lived private address. */
export const sharedCarUrl = async (id: string): Promise<string> => (await httpsCallable<unknown, { url: string }>(functions, "getPrivateFileUrl")({ kind: "sharedCar", id })).data.url;
export type CarDecision = { id: string } & ({ decision: "ignore" } | { decision: "add_picture" } | { decision: "add_car"; make: string; model: string; sizeKey: string } | { decision: "add_colour"; colour: string; paint: CarPaint });
export async function decideCarRequest(answer: CarDecision): Promise<void> {
  await httpsCallable<CarDecision, unknown>(functions, "decideCarRequest")(answer);
  void loadCarList(true);
}
