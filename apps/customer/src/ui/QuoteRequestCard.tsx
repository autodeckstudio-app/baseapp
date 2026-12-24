import { Pressable, View } from "react-native";
import { askedWork } from "@autodeck/core";
import type { CustomerQuote } from "../lib/service-quote";
import { Button, Pane, T, rupees } from "./kit";

const STATUS: Record<string, string> = {
  requested: "Price on its way", offered: "Price ready", inspection_requested: "Check the visit", inspection_confirmed: "Bring your car in", inspection_arrived: "With the team",
  inspection_completed: "Price on its way", accepted: "You said yes", declined: "Closed", visit_booked: "Booked",
};

/** One request in the list: what was asked on the left, where it stands on the right. No price is ever guessed. */
export function QuoteRequestCard({ quote, title, vehicleLabel, busy, onInspect, onReopen, onDetails }: { quote: CustomerQuote; title: string; vehicleLabel?: string | undefined; busy: boolean; onInspect: () => void; onReopen?: () => void; onDetails: () => void }) {
  const answers = quote.requestedReference?.requestedWork ? askedWork(`\n${quote.requestedReference.requestedWork}`).answers : askedWork(quote.scope.coverage).answers;
  return (
    <Pane pad="inset">
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <T role="bodyStrong">{title}</T>
            {vehicleLabel ? <T role="caption" tone="secondary">{vehicleLabel}</T> : null}
          </View>
          {quote.offer ? <T role="bodyStrong">{rupees(quote.offer.totalPaise)}</T> : <T role="caption" tone={quote.phase === "declined" ? "tertiary" : "accent"}>{STATUS[quote.phase] ?? "Request"}</T>}
        </View>
        {answers ? <T role="caption" tone="secondary">{answers}</T> : null}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", flexWrap: "wrap", gap: 8 }}>
          {quote.phase === "requested" ? <Button kind="quiet" label="Inspect my car first" disabled={busy} onPress={onInspect} /> : null}
          {quote.phase === "declined" && onReopen ? <Button kind="quiet" label="Ask again" disabled={busy} onPress={onReopen} /> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={`View request details: ${title}`} onPress={onDetails} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}><T role="caption">Details</T></Pressable>
        </View>
      </View>
    </Pane>
  );
}
