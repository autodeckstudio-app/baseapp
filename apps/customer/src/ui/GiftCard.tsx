// A gift you bought, as the dark card you send: the service, the code and how long it lasts. Shown after payment and when a sent gift is opened.
import { useState } from "react";
import { View } from "react-native";
import { formatGiftCode, giftDaysLeft } from "@autodeck/core";
import { giftMessage, shareGift } from "../lib/gift-share";
import { GiftRestrictions } from "./GiftRestrictions";
import { Ticket } from "./floor";
import { NightBand, T } from "./kit";
import { StagePill } from "./stage";

export function GiftCard({ code, expiresAt, buyerName, serviceName, now = Date.now() }: { code: string; expiresAt: string; buyerName: string | null; serviceName?: string | undefined; now?: number }) {
  const [note, setNote] = useState<string | null>(null);
  const text = giftMessage({ code, expiresAt, buyerName, serviceName });
  async function share() {
    const r = await shareGift(text);
    setNote(r === "copied" ? "Message copied. Paste it in a chat." : r === "failed" ? "Could not share from here. Copy the code above." : null);
  }
  const days = giftDaysLeft(expiresAt, now), over = Date.parse(expiresAt) <= now;
  const by = new Date(expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  return <NightBand><Ticket line={`${serviceName ?? "Foam wash"}, any car`} code={formatGiftCode(code)}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><View style={{ flex: 1 }}><T role="caption" tone="secondary">{over ? `Expired on ${by}` : `Use by ${by}, ${days} ${days === 1 ? "day" : "days"} left`}</T></View>
      {over ? null : <StagePill label="Share gift" onPress={() => void share()} />}</View>
    {note ? <T role="caption" tone="secondary">{note}</T> : null}
    <GiftRestrictions />
  </Ticket></NightBand>;
}
