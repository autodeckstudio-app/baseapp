"use client";

import { useEffect, useMemo, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { FIRST_STUDIO_ID, liveRecords } from "@autodeck/core";
import type { PaperVerification, Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { db } from "../../../lib/firebase";
import { listenToPapers, findVehicleByPlate, submitPaper, reviewPaper, resolvePaperEvidence, updatePaper } from "../../../lib/papers-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { takeOut } from "../../../lib/test-records-service";
import { PapersView } from "../../../experience/PapersView";

type StatusFilter = "PENDING" | "VERIFIED" | "REJECTED";

export default function PapersPage() {
  const { claims, user } = useAdminAuth();
  const [filter, setFilter] = useState<StatusFilter>("PENDING");
  const [focusedPaper, setFocusedPaper] = useState<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("status");
    if (status === "VERIFIED" || status === "REJECTED" || status === "PENDING") setFilter(status);
    setFocusedPaper(params.get("paper"));
  }, []);
  const [papers, setPapers] = useState<PaperVerification[]>([]);
  const [vehiclesById, setVehiclesById] = useState<Map<string, Vehicle>>(new Map());
  // Cars that were asked for and are not there any more.
  const [goneCars, setGoneCars] = useState<ReadonlySet<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;

  useEffect(() => {
    if (!claims) return;
    setLoading(true);
    const unsub = listenToPapers(
      claims.tenantId,
      studioId,
      filter,
      (rows) => { setPapers(rows); setLoading(false); },
      () => { setError("Couldn't load papers."); setLoading(false); },
    );
    return unsub;
  }, [claims, studioId, filter]);

  // The cars these papers belong to, read one by one: a list read is refused whole as soon as one car in it is gone.
  // A car that is gone answers "permission-denied" (its rule has no record to look at). Any other failure proves nothing.
  useEffect(() => {
    if (!claims) return undefined;
    const wanted = [...new Set(papers.map((x) => x.vehicleId))].filter((id) => !vehiclesById.has(id) && !goneCars.has(id));
    if (!wanted.length) return undefined;
    let here = true;
    void Promise.all(wanted.map((id) => getDoc(doc(db, COLLECTIONS.vehicles(), id)).then(
      (snap) => ({ id, car: snap.exists() ? liveRecords<Vehicle>([snap])[0] ?? null : null }),
      (err: { code?: string }) => (err.code === "permission-denied" ? { id, car: null } : null),
    ))).then((all) => {
      const read = all.flatMap((x) => (x ? [x] : []));
      if (!here || !read.length) return;
      setVehiclesById((old) => new Map([...old, ...read.flatMap((x) => (x.car ? [[x.id, x.car] as const] : []))]));
      setGoneCars((old) => new Set([...old, ...read.flatMap((x) => (x.car ? [] : [x.id]))]));
    });
    return () => { here = false; };
  }, [claims, papers, vehiclesById, goneCars]);

  async function run(action: () => Promise<unknown>, ok: string, fail: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await action();
      setMessage(ok);
      return true;
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : fail);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const resolvePlate = useMemo(
    () => async (plate: string) => (claims ? findVehicleByPlate(claims.tenantId, plate) : null),
    [claims],
  );

  return (
    <PapersView key={`${user?.uid ?? ""}:${claims?.tenantId ?? ""}:${claims?.role ?? ""}:${claims?.studioId ?? ""}:${filter}`}
      filter={filter}
      papers={focusedPaper ? papers.filter((paper) => paper.id === focusedPaper) : papers}
      vehiclesById={vehiclesById}
      orphans={new Set(papers.filter((x) => goneCars.has(x.vehicleId)).map((x) => x.id))}
      onRemove={(paperIds) => run(() => takeOut({ paperIds }), "Removed. Customers, All records brings it back.", "Couldn't remove that.")}
      loading={loading}
      busy={busy}
      error={error}
      message={message}
      onOpenEvidence={resolvePaperEvidence}
      onFilter={(value) => { setFocusedPaper(null); setFilter(value); }}
      onResolvePlate={resolvePlate}
      onSubmit={(input) =>
        void run(
          () =>
            submitPaper({
              studioId,
              vehicleId: input.vehicleId,
              kind: input.kind,
              reference: input.reference,
              ...(input.expiresOn ? { expiresOn: input.expiresOn } : {}),
              ...(input.notes ? { notes: input.notes } : {}),
            }),
          "Added. Look at the original, then accept it.",
          "Couldn't add the paper.",
        )
      }
      onReview={(paper, decision, reason, inspectedPlate) =>
        run(
          () => reviewPaper({ paperId: paper.id, decision, ...(decision === "VERIFIED" ? { ...(inspectedPlate ? { inspectedPlate } : {}), originalInspected: true } : {}), ...(reason ? { rejectionReason: reason } : {}) }),
          decision === "VERIFIED" ? "Accepted. The customer is told." : "The customer is told why.",
          "Couldn't save that.",
        )
      }
      onUpdate={(paper, patch) =>
        run(
          () => updatePaper({ paperId: paper.id, ...patch }),
          paper.status === "PENDING" ? "Saved." : "Saved. It is back in To check.",
          "Couldn't save that.",
        )
      }
    />
  );
}
