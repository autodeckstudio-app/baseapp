"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../../../../lib/auth-context";
import type { Records } from "../../../../lib/customer-records";
import { studioToday } from "../../../../lib/format";
import { goBackOrTo } from "../../../../lib/go-back";
import { getCustomerRecords, keepCustomersApart, removeTestRecords, restoreTestRecords } from "../../../../lib/test-records-service";
import { Note } from "../../../../experience/office-kit";
import { RecordsView } from "../../../../experience/RecordsView";

export default function RecordsPage() {
  const { claims } = useAdminAuth();
  const router = useRouter();
  const [data, setData] = useState<Records | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => getCustomerRecords().then((d) => { setData(d); setFailed(false); }, () => setFailed(true)), []);
  useEffect(() => { if (claims) void load(); }, [claims, load]);
  if (!data) return failed ? <Note title="The records could not load">Refresh to try again.</Note> : <p role="status" className="of-soft">Loading all records</p>;
  return (
    <RecordsView data={data} today={studioToday()} onBack={() => goBackOrTo(router, "/customers")}
      onCheck={(p) => removeTestRecords(p)}
      onRemove={async (p, key) => { await removeTestRecords(p, key); await load(); }}
      onBringBack={async (id) => { await restoreTestRecords(id); await load(); }}
      onSeparate={async (joinId) => { await keepCustomersApart({ joinId }); await load(); }} />
  );
}
