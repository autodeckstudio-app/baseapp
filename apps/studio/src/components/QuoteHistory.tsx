// History for a car and for a customer (plan steps 2 and 3): every quote on the same car or by the same
// customer, whatever its stage, so the studio sees the whole story before writing a new one.
import { useState } from "react";
import { ListRow, Panel } from "./floor-kit";
import { QUOTE_PHASE_LABEL, askedWork, type QuoteJourney } from "@autodeck/core";

export type HistoryQuote = Pick<QuoteJourney, "id" | "phase" | "scope" | "offer">;
export type HistoryKey = { vehicleId: string } | { customerId: string };

const rupees = (paise: number) => `\u20b9${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Loads on demand: one list at a time, so the screen asks the server only for what staff opened. */
export function QuoteHistory({
  quote,
  busy,
  load,
}: {
  quote: Pick<QuoteJourney, "id" | "scope" | "customerId">;
  busy: boolean;
  load: (key: HistoryKey) => Promise<HistoryQuote[]>;
}) {
  const [open, setOpen] = useState<"car" | "customer" | null>(null);
  const [rows, setRows] = useState<HistoryQuote[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function show(kind: "car" | "customer") {
    if (open === kind) { setOpen(null); return; }
    setOpen(kind); setLoading(true); setError("");
    try {
      setRows(await load(kind === "car" ? { vehicleId: quote.scope.vehicleId } : { customerId: quote.customerId }));
    } catch { setError("Did not load. Try again."); }
    finally { setLoading(false); }
  }
  const list = (kind: "car" | "customer", title: string, none: string) => (
    <>
      <ListRow title={title} end={open === kind ? "Hide" : "See"} label={title} onPress={busy || loading ? undefined : () => void show(kind)} />
      {open !== kind ? null : loading ? <ListRow title="Loading" /> : error ? <ListRow title={error} /> : rows.length ? rows.map((r) => <ListRow key={r.id} title={askedWork(r.scope.coverage).work} sub={[QUOTE_PHASE_LABEL[r.phase], r.id === quote.id ? "this one" : ""].filter(Boolean).join(", ")} end={r.offer ? rupees(r.offer.totalPaise) : undefined} tone="ink" />) : <ListRow title={none} />}
    </>
  );
  return (
    <Panel>
      {list("car", "Earlier prices for this car", "None for this car yet")}
      {list("customer", "Earlier prices for this customer", "None for this customer yet")}
    </Panel>
  );
}
