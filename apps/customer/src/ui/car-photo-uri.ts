// The address of a car's own photo. It is private, so every read asks the server first.
import { useEffect, useState } from "react";
import type { Vehicle } from "@autodeck/core";
import { resolveVehiclePhotoUrl } from "../lib/vehicle-service";
import { currentPhoto, photoKey } from "./photo-state";

export type PhotoCar = Pick<Vehicle, "photoUrl" | "category"> & { updatedAt?: string };

/** The car's own photo URL (cache-busted per save), or null while loading / when there is none. */
export function useVehiclePhotoUri(car: PhotoCar | null | undefined, nonce = 0): { uri: string | null; failed: boolean } {
  const [resolved, setResolved] = useState<{ key: string; uri: string } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const path = car?.photoUrl ?? null;
  const version = car?.updatedAt ?? null;
  const key = photoKey(path, version);
  useEffect(() => {
    let alive = true;
    setResolved(null);
    setFailedKey(null);
    // The resolver's security checks stay untouched: a rejection only flips THIS
    // path/version to a truthful failure, never a retry loop or a bypass.
    if (path) void resolveVehiclePhotoUrl(path, version, nonce>0).then((u) => { if (alive) setResolved({ key, uri: u }); }).catch(() => {
      if (typeof __DEV__ !== "undefined" && __DEV__) console.warn("CarThumb: saved photo could not be read", { path });
      if (alive) setFailedKey(key);
    });
    return () => { alive = false; };
  }, [path, version, key, nonce]);
  // Effects run after paint. Never return the prior car/version for even one frame.
  return { uri: currentPhoto(resolved, key), failed: failedKey === key };
}
