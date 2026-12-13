import { useEffect, useState } from "react";
import { clientMustUpdate } from "@autodeck/core";

/**
 * Asks the backend once which app contract it serves (getBackendInfo) and
 * returns true when this build is too old. Any failure, including a backend
 * that does not have getBackendInfo yet, returns false: the gate never
 * blocks an app on its own error.
 */
export function useContractGate(fetchInfo: () => Promise<unknown>): boolean {
  const [mustUpdate, setMustUpdate] = useState(false);
  useEffect(() => {
    let active = true;
    fetchInfo().then((info) => { if (active) setMustUpdate(clientMustUpdate(info)); }, () => undefined);
    return () => { active = false; };
  }, []);
  return mustUpdate;
}
