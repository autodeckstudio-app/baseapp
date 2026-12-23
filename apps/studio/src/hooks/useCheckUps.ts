import { useEffect, useReducer } from "react";
import type { CheckUpOutbox } from "../lib/check-up-outbox";
import { checkUpsFor } from "../lib/check-up-store";
import { useAuth } from "./useAuth";

/** This person's check-ups on this phone. Re-renders when one is saved, sent or refused. */
export function useCheckUps(): CheckUpOutbox | null {
  const auth = useAuth();
  const uid = auth.status === "ready" ? auth.user.uid : null;
  const box = uid ? checkUpsFor(uid) : null;
  const [, changed] = useReducer((n: number) => n + 1, 0);
  useEffect(() => box?.subscribe(changed), [box]);
  return box;
}
