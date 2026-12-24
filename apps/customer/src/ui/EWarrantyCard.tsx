import { useState } from "react";
import { View } from "react-native";
import { space } from "@autodeck/ui/theme";
import { Button, Chip, Pane, T } from "./kit";
import { Tube } from "./floor";
import type { EWarrantyCard as Card } from "../lib/protection-plan";

/** One e-warranty card: kind, product, dates, a tube of cover left, and the brand card when we have it. */
export function EWarrantyCard({ card, onOpen }: { card: Card; onOpen?: (warrantyId: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const tone = !card.active ? "neutral" : card.status.endsWith("days left") ? "accent" : "premium";
  return (
    <Pane pad="inset" testID={`e-warranty-${card.key}`}>
      <View accessible accessibilityLabel={`${card.title}. ${card.dates}. ${card.status}.`} style={{ gap: space.line }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.breath }}>
          <T role="label" tone="tertiary">{`${card.kind} e-warranty`}</T>
          <Chip label={card.status} tone={tone} small />
        </View>
        <View style={{ gap: 2 }}>
          <T role="heading">{card.title}</T>
          <T role="caption" tone="secondary">{`${card.product}, ${card.dates}`}</T>
        </View>
        {card.progress !== null ? (
          <Tube value={card.active ? 1 - card.progress : 0} label={card.status} />
        ) : null}
        {card.certificateFor && onOpen ? (
          <>
            <Button label="Open brand e-warranty" kind="quiet" busy={busy} onPress={() => { setBusy(true); setFailed(false); onOpen(card.certificateFor!).catch(() => setFailed(true)).finally(() => setBusy(false)); }} />
            {failed ? <T role="caption" tone="danger">Couldn't open the card. Check your connection and try again.</T> : null}
          </>
        ) : (
          <T role="caption" tone="tertiary">{card.source === "customer" ? "Add the brand card under Papers to keep it here." : "The brand e-warranty card shows here once it's registered."}</T>
        )}
      </View>
    </Pane>
  );
}
