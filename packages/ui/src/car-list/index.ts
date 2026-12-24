// The cars and colours the office added to the shared list. Each app connects its own server call once, at the root;
// a car form reads the list when it opens. Until it is in, or without a network, the built-in list works alone.
import { useEffect, useState } from "react";
import { setAddedCars, type CarAddition } from "@autodeck/core";

let read: (() => Promise<CarAddition[]>) | null = null;
let loading: Promise<void> | null = null;

export function connectCarList(reader: () => Promise<CarAddition[]>): void { read = reader; }

export function loadCarList(again = false): Promise<void> {
  if (again) loading = null;
  const from = read;
  if (!from) return Promise.resolve();
  loading ??= (async () => setAddedCars(await from()))().catch(() => { loading = null; });
  return loading;
}

/** Draws the form again once the added cars are in. */
export function useCarList(): void {
  const [, ready] = useState(false);
  useEffect(() => { let live = true; void loadCarList().then(() => { if (live) ready(true); }); return () => { live = false; }; }, []);
}
