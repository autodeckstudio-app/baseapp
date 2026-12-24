// Garage quote (phase 4 design): what we found, the work, the total, then one
// black Approve button and two text links. Prices are the server's, in paise.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { QUOTE_LINE_KIND_LABEL, type SentQuote } from "@autodeck/core";
import { Button, Pane, T, rupees } from "./kit";

export type GarageQuoteCardProps = {
  title: string;
  carLine: string | null;
  quote: SentQuote | null;
  totalPaise: number;
  taxPaise: number;
  validity: string;
  blockedReason: string | null;
  canAnswer: boolean;
  busy: "approve" | "decline" | null;
  onApprove: () => void;
  onDecline: () => void;
  onAskChange: () => void;
};

function TextLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}>
      <T role="bodyStrong" numberOfLines={1}>{label}</T>
    </Pressable>
  );
}

export function GarageQuoteCard(p: GarageQuoteCardProps) {
  const [confirmDecline, setConfirmDecline] = useState(false);
  return (
    <Pane pad="inset"><View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <T role="heading">{p.title}</T>
        {p.carLine ? <T role="caption" tone="secondary">{p.carLine}</T> : null}
      </View>
      {p.quote?.findings ? (
        <View style={{ gap: 6 }}>
          <T role="caption" tone="secondary">What we found</T>
          <T role="body">{p.quote.findings}</T>
        </View>
      ) : null}
      {p.quote?.lines.length ? (
        <View style={{ gap: 8 }}>
          <T role="caption" tone="secondary">The work</T>
          {p.quote.lines.map((l, i) => (
            <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T role="body">{l.label}</T>
                <T role="caption" tone="secondary">{QUOTE_LINE_KIND_LABEL[l.kind]}</T>
              </View>
              <T role="body">{rupees(l.amountPaise)}</T>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <T role="bodyStrong">Total</T>
        <T role="heading">{rupees(p.totalPaise)}</T>
      </View>
      {p.taxPaise > 0 && p.quote?.lines.length ? <T role="caption" tone="secondary">Line prices are before GST. The total includes GST.</T> : null}
      <T role="caption" tone="secondary">{p.validity}</T>
      {p.blockedReason ? <T role="body" tone="secondary">{p.blockedReason}</T> : null}
      {confirmDecline ? (
        <View style={{ gap: 4 }}>
          <T role="body">Not now? We won't do this work. Collect your car any time the studio is open.</T>
          <Button label="Yes, I'll collect my car" busy={p.busy === "decline"} disabled={!p.canAnswer || p.busy !== null} style={{ alignSelf: "stretch" }} onPress={p.onDecline} />
          <TextLink label="Keep the quote" onPress={() => setConfirmDecline(false)} />
        </View>
      ) : (
        <View style={{ gap: 4 }}>
          <Button label={`Approve ${rupees(p.totalPaise)}`} busy={p.busy === "approve"} disabled={!p.canAnswer || p.busy !== null} style={{ alignSelf: "stretch" }} onPress={p.onApprove} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingHorizontal: 4 }}>
            <TextLink label="Ask for a change" onPress={p.onAskChange} />
            <TextLink label="Not now" disabled={!p.canAnswer || p.busy !== null} onPress={() => setConfirmDecline(true)} />
          </View>
        </View>
      )}
    </View></Pane>
  );
}
