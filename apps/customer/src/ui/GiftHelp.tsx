import { Linking } from "react-native";
import { GIFT_TERMS } from "@autodeck/core";
import { STUDIO_INFO } from "../lib/studio-info";
import { Panel, PanelRow } from "./floor";

/** WhatsApp text for a gift problem. Only the code tail is shared, never the full code. */
export function giftHelpMessage(tail?: string): string {
  return tail ? `Hi AutoDeck, I need help with my gift ending ${tail}.` : "Hi AutoDeck, I need help with a gift I bought.";
}

/**
 * Gifts cannot be cancelled or refunded in the app (cancelGift refuses by
 * policy), so a buyer with a problem gets a clear way to reach the studio.
 */
export function GiftHelp({ tail }: { tail?: string }) {
  return <Panel testID="gift-help">
    <PanelRow object="bell" title="Problem with a gift?" sub={GIFT_TERMS.nonRefundable} word="WhatsApp" label="WhatsApp the studio about a gift" onPress={() => void Linking.openURL(`https://wa.me/${STUDIO_INFO.whatsapp}?text=${encodeURIComponent(giftHelpMessage(tail))}`)} />
    <PanelRow object="bookings" title="Call the studio" sub="Gift help by phone" word="Call" onPress={() => void Linking.openURL(`tel:${STUDIO_INFO.phone}`)} />
  </Panel>;
}
