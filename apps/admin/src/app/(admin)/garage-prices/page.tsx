"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useKeepFresh } from "../../../lib/use-keep-fresh";
import { useRouter, useSearchParams } from "next/navigation";
import { FIRST_STUDIO_ID, type Booking, type Customer, type QuoteCommand, type QuotePhase, type Service, vehicleSnapshotLabel } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { useAdminAuth } from "../../../lib/auth-context";
import { decideQuoteDraft, officeAnswerQuote } from "../../../lib/bookings-service";
import { getServiceCatalogue } from "../../../lib/catalogue-service";
import { listenToGaragePrices, type GaragePriceRow } from "../../../lib/office-queues";
import { getQuoteHistory, getQuotes, listenToAskedPrices, listenToSentPrices, sendQuoteCommand, type QuoteCursor, type ServiceQuote } from "../../../lib/quotes-service";
import { getOrdersDesk, orderAcceptedPrice } from "../../../lib/orders-service";
import { useRecords } from "../../../lib/use-labels";
import { Reach } from "../../../experience/office-kit";
import { QUOTE_PHASES, QuotesView, type QuoteOpen, type QuoteShow } from "../../../experience/QuotesView";
import { GaragePricePanel, SentPricePanel, ServiceQuotePanel } from "../../../experience/quote-panels";
import { carFromRecord, noCar } from "../../../lib/office-today";

const phoneFrom = (d: unknown) => ({ name: (d as Customer).name ?? "", phone: (d as Customer).phone ?? "" });
const nobody = () => ({ name: "", phone: "" });

function QuotesContent() {
  const { claims } = useAdminAuth();
  const params = useSearchParams();
  const router = useRouter();
  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;
  const [show, setShow] = useState<QuoteShow>("price");
  const [garage, setGarage] = useState<GaragePriceRow[] | null>(null);
  const [sent, setSent] = useState<Booking[] | null>(null);
  const [asked, setAsked] = useState<Booking[] | null>(null);
  const [quotes, setQuotes] = useState<ServiceQuote[] | null>(null);
  const [next, setNext] = useState<Partial<Record<QuotePhase, QuoteCursor>>>({});
  const [services, setServices] = useState<Service[]>([]);
  const [error, setError] = useState<string | null>(null);
  // What was opened is kept as it was, so its panel still reads right after it moves to another list.
  const [open, setOpen] = useState<QuoteOpen | null>(null);
  const [shown, setShown] = useState(false);
  const [at, setAt] = useState<{ garage: GaragePriceRow | null; sent: Booking | null; service: ServiceQuote | null }>({ garage: null, sent: null, service: null });
  const turn = useRef(0);

  useEffect(() => { const wanted = params.get("show"); if (wanted === "answer" || wanted === "yes") setShow(wanted); }, [params]);
  useEffect(() => {
    if (!claims) return undefined;
    const failed = () => setError("Garage prices could not load. Refresh to try again.");
    const stops = [listenToGaragePrices(claims.tenantId, setGarage, failed), listenToSentPrices(claims.tenantId, setSent, failed), listenToAskedPrices(claims.tenantId, setAsked, failed)];
    void getServiceCatalogue().then((all) => setServices(all.filter((s) => s.active))).catch(() => undefined);
    return () => stops.forEach((stop) => stop());
  }, [claims]);

  const load = useCallback(async (from?: Partial<Record<QuotePhase, QuoteCursor>>, quiet = false) => {
    const mine = ++turn.current;
    if (!from && !quiet) setQuotes(null);
    try {
      const wanted = QUOTE_PHASES[show].filter((phase) => !from || from[phase]);
      const pages = [];
      // One after the other: each is counted against the same limit on the server.
      for (const phase of wanted) pages.push({ phase, page: await getQuotes(studioId, phase, from?.[phase] ?? null) });
      if (mine !== turn.current) return;
      const rows = pages.flatMap((x) => x.page.quotes);
      setQuotes((old) => [...new Map([...(from ? old ?? [] : []), ...rows].map((q) => [q.id, q])).values()]);
      setNext(Object.fromEntries(pages.map((x) => [x.phase, x.page.nextCursor]))); setError(null);
    } catch { if (mine === turn.current && !quiet) setError("Quotes could not load. Refresh to try again."); }
  }, [show, studioId]);
  useEffect(() => { if (claims) void load(); }, [claims, load]);
  useKeepFresh(Boolean(claims) && quotes !== null, () => void load(undefined, true));

  const cars = useRecords(COLLECTIONS.vehicles(), useMemo(() => [...(sent ?? []), ...(asked ?? [])].map((b) => b.vehicleId), [sent, asked]), carFromRecord, noCar);
  const people = useRecords(COLLECTIONS.customers(), useMemo(() => [at.sent?.customerId ?? "", at.service?.customerId ?? ""], [at]), phoneFrom, nobody);
  const carOf = (b: Booking) => vehicleSnapshotLabel(b.vehicleSnapshot ?? cars[b.vehicleId]) || "Car";
  const reach = (id: string | undefined) => { const c = id ? people[id] : undefined; return c?.phone ? <Reach phone={c.phone} name={c.name || "the customer"} /> : null; };
  const pick = (o: QuoteOpen) => {
    // A booking is priced on its own page, where its car and time are.
    if (o.kind === "asked") { router.push(`/bookings/${o.id}`); return; }
    setOpen(o); setShown(true);
    setAt({ garage: o.kind === "garage" ? garage?.find((r) => r.draft.id === o.id) ?? null : null, sent: o.kind === "sent" ? sent?.find((b) => b.id === o.id) ?? null : null, service: o.kind === "service" ? quotes?.find((q) => q.id === o.id) ?? null : null });
  };
  const shut = () => setShown(false);
  const send = async (q: ServiceQuote, command: QuoteCommand) => {
    const now = await sendQuoteCommand(q, command);
    setAt((a) => ({ ...a, service: a.service?.id === now.id ? now : a.service }));
    setQuotes((old) => old?.flatMap((x) => (x.id !== now.id ? [x] : QUOTE_PHASES[show].includes(now.phase) ? [now] : [])) ?? old);
  };
  const key = `${open?.kind ?? ""}:${open?.id ?? ""}`;
  return (
    <>
      <QuotesView show={show} onShow={setShow} garage={garage} sent={sent} asked={asked} carOf={carOf} quotes={quotes} more={Object.values(next).some(Boolean)} onMore={() => void load(next)} error={error} onOpen={pick} />
      <GaragePricePanel key={`g${key}`} row={at.garage} open={shown && open?.kind === "garage"} onClose={shut} decide={(r, decision, note) => decideQuoteDraft({ bookingId: r.draft.bookingId, revision: r.draft.revision, decision, ...(note ? { note } : {}) })} />
      <SentPricePanel key={`b${key}`} booking={at.sent} car={at.sent ? carOf(at.sent) : ""} reach={reach(at.sent?.customerId)} open={shown && open?.kind === "sent"} onClose={shut}
        save={(b, yes, channel, note) => officeAnswerQuote({ bookingId: b.id, expectedTotalPaise: b.totalAmount, expectedUpdatedAt: b.updatedAt, decision: yes ? "approved" : "declined", channel, note })} />
      <ServiceQuotePanel key={`s${key}`} quote={at.service} services={services} reach={reach(at.service?.customerId)} open={shown && open?.kind === "service"} onClose={shut} order={async (q, method) => { await orderAcceptedPrice(q, method); await load(); }} vendors={getOrdersDesk} send={send} load={(k) => getQuoteHistory(studioId, k)} />
    </>
  );
}

/** useSearchParams requires a Suspense boundary or the whole page de-opts. */
export default function QuotesPage() {
  return <Suspense fallback={<p className="of-soft">Loading</p>}><QuotesContent /></Suspense>;
}
