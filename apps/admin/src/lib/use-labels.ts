"use client";

import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";

/**
 * Reads each document once and keeps what `extract` takes from it; `missing` stands in for one that cannot be read.
 */
export function useRecords<T>(collectionName: string, ids: string[], extract: (data: unknown) => T, missing: (id: string) => T): Record<string, T> {
  const [labels, setLabels] = useState<Record<string, T>>({});

  useEffect(() => {
    const wanted = Array.from(new Set(ids)).filter((id) => id && !(id in labels));
    if (wanted.length === 0) return;
    let cancelled = false;
    void Promise.all(
      wanted.map(async (id) => {
        try {
          const snap = await getDoc(doc(db, collectionName, id));
          return [id, snap.exists() ? extract(snap.data()) : missing(id)] as const;
        } catch {
          return [id, missing(id)] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) return;
      setLabels((prev) => {
        const next = { ...prev };
        for (const [id, label] of entries) next[id] = label;
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [collectionName, ids, labels]);

  return labels;
}

/**
 * Resolves a set of document IDs in a given collection to a display label,
 * caching results across re-renders. Used to turn raw customerId/vehicleId/
 * serviceId references into readable names on dense admin tables without a
 * dedicated Cloud Function - these are simple get()s the admin role is
 * already allowed to make directly.
 */
export function useLabels(collectionName: string, ids: string[], extract: (data: unknown) => string) {
  return useRecords(collectionName, ids, extract, (id) => id);
}
