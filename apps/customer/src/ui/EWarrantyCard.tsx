import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { floor } from "@autodeck/ui/tokens";
import { WarrantyCard } from "@autodeck/ui/native";
import { T } from "./kit";
import { Tube } from "./floor";
import { warrantyCertificateUrl } from "../lib/warranty-service";
import type { EWarrantyCard as Card } from "../lib/protection-plan";

/** The warranty card the customer keeps: product, car, dates, how much cover is left, and the brand's own file when we have it. */
export function EWarrantyCard({ card, car }: { card: Card; car: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const open = async (id: string) => {
    if (busy) return;
    setBusy(true); setFailed(false);
    try { await Linking.openURL(await warrantyCertificateUrl(id)); } catch { setFailed(true); } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 8 }}>
      <WarrantyCard testID={`e-warranty-${card.key}`} type={card.type} product={card.product} detail={card.detail} car={car} covered={card.covered} dates={card.dates}>
        {card.left !== null || card.certificateFor ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {card.left !== null ? <View style={{ flex: 1, gap: 8 }}>
            <Text style={{ fontSize: 14, lineHeight: 20, color: floor.onInk }}>{card.status}</Text>
            <Tube onNight value={card.left} label={card.status} />
          </View> : <View style={{ flex: 1 }} />}
          {card.certificateFor ? <Pressable accessibilityRole="button" accessibilityLabel="Open the brand's warranty" accessibilityState={{ busy }} disabled={busy} onPress={() => void open(card.certificateFor!)} style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", opacity: pressed || busy ? 0.7 : 1 })}><View style={{ height: 40, paddingHorizontal: 16, borderRadius: 18, justifyContent: "center", backgroundColor: floor.onInk }}><Text style={{ fontSize: 14, fontWeight: "600", color: floor.ink }}>Brand file</Text></View></Pressable> : null}
        </View> : null}
      </WarrantyCard>
      {failed ? <T role="caption" tone="danger">It did not open. Check your internet and try again.</T> : null}
    </View>
  );
}
