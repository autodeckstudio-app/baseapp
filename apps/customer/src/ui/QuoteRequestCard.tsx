import { askedWork, closedByOffice, priceEnded } from "@autodeck/core";
import type { CustomerQuote } from "../lib/service-quote";
import { Panel, PanelRow } from "./floor";
import { rupees } from "./kit";

const STATUS: Record<string, string> = {
  requested: "Price on its way", offered: "Price ready", inspection_requested: "Check the visit", inspection_confirmed: "Bring your car in", inspection_arrived: "With the team",
  inspection_completed: "Price on its way", accepted: "You said yes", declined: "Closed", visit_booked: "Booked",
};

/** One request in the list: what was asked on the left, where it stands on the right. No price is ever guessed. */
export function QuoteRequestCard({ quote, title, vehicleLabel, busy, onInspect, onReopen, onDetails }: { quote: CustomerQuote; title: string; vehicleLabel?: string | undefined; busy: boolean; onInspect: () => void; onReopen?: () => void; onDetails: () => void }) {
  const answers = quote.requestedReference?.requestedWork ? askedWork(`\n${quote.requestedReference.requestedWork}`).answers : askedWork(quote.scope.coverage).answers;
  const ended = priceEnded(quote, Date.now());
  const press = (go: () => void) => (busy ? undefined : go);
  return <Panel>
    <PanelRow object="document" title={title} sub={[vehicleLabel, answers].filter(Boolean).join(". ")} value={quote.offer ? rupees(quote.offer.totalPaise) : (STATUS[quote.phase] ?? "Request")} label={`View request details: ${title}`} onPress={onDetails} />
    {quote.phase === "requested" ? <PanelRow title="Rather show us the car?" sub="The check is free" word="Inspect first" label="Inspect my car first" onPress={press(onInspect)} /> : null}
    {ended ? <PanelRow title="This price has ended" sub="We check it again and send a new one" word="Ask again" label="Ask for this price again" onPress={onReopen ? press(onReopen) : undefined} /> : null}
    {closedByOffice(quote) ? <PanelRow title="We cannot do this one" sub="Message us if you want to talk about it" /> : quote.phase === "declined" && onReopen ? <PanelRow title="Changed your mind?" word="Ask again" label="Ask again" onPress={press(onReopen)} /> : null}
  </Panel>;
}
