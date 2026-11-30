import { Linking, View } from "react-native";
import { GIFT_TERMS } from "@autodeck/core";
import { useExperienceTheme } from "@autodeck/ui/native";
import { Pane, Row, T } from "./kit";
import { NavIcon } from "./NavIcon";
import { STUDIO_INFO } from "../lib/studio-info";

/** WhatsApp text for a gift problem. Only the code tail is shared, never the full code. */
export function giftHelpMessage(tail?: string): string {
  return tail ? `Hi AutoDeck, I need help with my gift ending ${tail}.` : "Hi AutoDeck, I need help with a gift I bought.";
}

/**
 * Gifts cannot be cancelled or refunded in the app (cancelGift refuses by
 * policy), so a buyer with a problem gets a clear way to reach the studio.
 */
export function GiftHelp({ tail }: { tail?: string }) {
  const { colors, name } = useExperienceTheme();
  const cut = name === "light" ? "#FFFFFF" : "#18181C";
  return (
    <Pane pad="inset" testID="gift-help">
      <View style={{ gap: 8, marginBottom: 8 }}>
        <T role="heading">Problem with a gift?</T>
        <T role="body" tone="secondary">{GIFT_TERMS.nonRefundable} If something went wrong, call or message the studio and we will sort it out.</T>
      </View>
      <Row title="Call the studio" detail="Gift help by phone" trailing={<NavIcon name="call" color={colors.textPrimary} size={22} cut={cut} />} onPress={() => void Linking.openURL(`tel:${STUDIO_INFO.phone}`)} />
      <Row title="WhatsApp" detail="Message the studio about a gift" trailing={<NavIcon name="whatsapp" color={colors.textPrimary} size={22} cut={cut} />} onPress={() => void Linking.openURL(`https://wa.me/${STUDIO_INFO.whatsapp}?text=${encodeURIComponent(giftHelpMessage(tail))}`)} last />
    </Pane>
  );
}
