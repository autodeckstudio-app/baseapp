// Washes AutoDeck gave this person: a care wash after protection work, or one for a friend who joined the Club.
import { useState } from "react";
import { useRouter } from "expo-router";
import { formatDateShort } from "@autodeck/ui";
import { setPendingGiftCode } from "../lib/gift";
import { fetchGiftCode, type GiftView } from "../lib/gift-service";
import { Panel, PanelRow, Section } from "./floor";
import { T } from "./kit";

export function GivenWashes({ gifts }: { gifts: readonly GiftView[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const open = gifts.filter((g) => g.earned && g.state === "unused" && g.expiresAt);
  if (!open.length) return null;
  async function book(g: GiftView) {
    if (busy) return;
    if (g.byMessage) { router.navigate("/(tabs)/messages"); return; }
    setBusy(true); setError(null);
    try {
      const { code } = await fetchGiftCode(g.id);
      setPendingGiftCode(code, g.serviceId);
      router.push({ pathname: "/(tabs)/book/[serviceId]", params: { serviceId: g.serviceId!, ...(g.earned?.vehicleId ? { vehicleId: g.earned.vehicleId } : {}), ...(g.earned?.fromDay ? { day: g.earned.fromDay } : {}) } });
    } catch { setError("This wash could not open. Try again."); } finally { setBusy(false); }
  }
  return <Section name="From AutoDeck">
    <Panel testID="given-washes">{open.map((g) => {
      const until = formatDateShort(g.expiresAt!);
      const sub = g.earned!.why === "care" ? `For the car we protected, ${formatDateShort(`${g.earned!.fromDay}T06:30:00Z`)} to ${until}` : `Your friend joined the Club. Monday to Friday, until ${until}`;
      return <PanelRow key={g.id} object="wash" title={g.serviceName ?? "Wash"} sub={sub} word={g.byMessage ? "Message us" : "Book"} onPress={() => void book(g)} />;
    })}</Panel>
    {error ? <T role="caption" tone="danger">{error}</T> : null}
  </Section>;
}
