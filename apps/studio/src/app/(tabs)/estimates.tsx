// Prices already sent to walk-in customers: how many times each went out and what earlier amounts were,
// so a new price never goes above or below what was already offered.
import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { FIRST_STUDIO_ID, intakeOfferLine, intakeStateLabel, type VisitIntakeHistoryRow, type VisitIntakeOfficeRow, type VisitIntakeOrphan } from "@autodeck/core";
import { useAuth } from "../../hooks/useAuth";
import { DeskPage, NotReady } from "../../components/DeskPage";
import { PricesSwitch } from "../../components/PricesSwitch";
import { ListRow, Panel, Quiet, Section } from "../../components/floor-kit";
import { readVisitIntakeHistory, readVisitIntakePage } from "../../lib/visit-intake-service";

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default function SentPrices() {
  const auth = useAuth();
  const studioId = auth.status === "ready" ? (auth.claims.studioId ?? FIRST_STUDIO_ID) : null;
  const [rows, setRows] = useState<VisitIntakeOfficeRow[] | null>(null);
  const [orphans, setOrphans] = useState<VisitIntakeOrphan[]>([]);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<{ customerId: string; rows: VisitIntakeHistoryRow[] | null; error: string } | null>(null);

  const load = useCallback(async () => {
    if (!studioId) return;
    setError("");
    try {
      const page = await readVisitIntakePage({ studioId });
      setRows(page.intakes);
      setOrphans(page.orphaned);
    } catch {
      setError("Check your internet.");
    }
  }, [studioId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function openHistory(customerId: string) {
    if (!studioId) return;
    if (history?.customerId === customerId) { setHistory(null); return; }
    setHistory({ customerId, rows: null, error: "" });
    const show = (next: { rows: VisitIntakeHistoryRow[] | null; error: string }) => setHistory((h) => (h?.customerId === customerId ? { customerId, ...next } : h));
    try { show({ rows: (await readVisitIntakeHistory({ studioId, customerId })).estimates, error: "" }); }
    catch { show({ rows: null, error: "Earlier prices did not load. Try again." }); }
  }

  const now = Date.now();
  return (
    <DeskPage title="Prices" sub="Sent, waiting for a yes" top={<PricesSwitch page="/(tabs)/estimates" />}>
      {rows === null || error ? <NotReady error={error} onRetry={() => void load()} /> : null}
      {rows && !rows.length && !error ? <Quiet>No price is waiting for an answer.</Quiet> : null}
      {(rows ?? []).map((r) => {
        const open = history?.customerId === r.customerId ? history : null;
        return (
          <Section key={r.id} title={r.vehicleLabel || "Car"} note={intakeStateLabel(r.status, r.expiresAt, now)}>
            <Panel>
              <ListRow title={r.customerName ?? "Customer"} sub={intakeOfferLine({ offerCount: r.offerCount, lastOfferedTotalPaise: r.lastOfferedTotalPaise, revision: r.revision, revisions: [] }, rupees)} long />
              {r.newQuoteRequestedAt ? <ListRow title="Wants a new price" end={day(r.newQuoteRequestedAt)} tone="ink" /> : null}
              {r.lines.map((l) => <ListRow key={l.id} title={l.name} end={l.totalAmount === null ? "No price yet" : rupees(l.totalAmount)} tone="ink" />)}
              {r.totalAmount !== null ? <ListRow title="Total" end={rupees(r.totalAmount)} tone="ink" /> : null}
              <ListRow title="Earlier prices" end={open ? "Hide" : "See"} onPress={() => void openHistory(r.customerId)} />
              {open?.error ? <ListRow title={open.error} /> : open && !open.rows ? <ListRow title="Loading" /> : null}
              {(open?.rows ?? []).map((e) => <ListRow key={e.id} title={day(e.createdAt)} sub={intakeOfferLine(e, rupees)} long end={intakeStateLabel(e.status, e.expiresAt, now)} tone="ink" />)}
            </Panel>
          </Section>
        );
      })}
      {orphans.length ? (
        <Section title="Tell the office">
          <Panel>{orphans.map((o) => <ListRow key={o.id} title={o.customerName} sub={o.reason === "car_missing" ? "The car was deleted" : "The customer record is missing"} end={o.totalAmount === null ? undefined : rupees(o.totalAmount)} tone="ink" />)}</Panel>
        </Section>
      ) : null}
    </DeskPage>
  );
}
