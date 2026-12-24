"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuditView, type AuditShow } from "../../../experience/AuditView";
import { useAudit } from "../../../lib/use-audit";

function AuditContent() {
  const params = useSearchParams();
  const [show, setShow] = useState<AuditShow>("all");
  useEffect(() => { if (params.get("show") === "prices") setShow("prices"); }, [params]);
  const { entries, priceRows, error, who, labels } = useAudit(show === "prices");
  return <AuditView show={show} onShow={setShow} entries={entries} prices={priceRows} error={error} who={who} labels={labels} />;
}

/** useSearchParams requires a Suspense boundary or the whole page de-opts. */
export default function AuditPage() {
  return <Suspense fallback={<p className="of-soft">Loading</p>}><AuditContent /></Suspense>;
}
