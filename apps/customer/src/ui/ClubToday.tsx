// The one line about the Club after a paid wash: what more to pay today, and what waits after it.
import { useRouter } from "expo-router";
import type { ServiceJob } from "@autodeck/core";
import { useClubDoor } from "../hooks/useClubDoor";
import { Panel, PanelRow } from "./floor";
import { rupees } from "./kit";

export const washesWaiting = (n: number): string => (n === 1 ? "one more wash waits for you" : `${n} more washes wait for you`);

export function ClubToday({ tenantId, customerId, jobs }: { tenantId: string | null; customerId: string | null; jobs: readonly ServiceJob[] }) {
  const router = useRouter();
  const offer = useClubDoor(tenantId, customerId, jobs);
  if (!offer) return null;
  return <Panel testID="club-today">
    <PanelRow object="club" title={`Join the Club for ${rupees(offer.toPayPaise)} more`} sub={`Only today. Your wash counts, and ${washesWaiting(offer.washesLeft)}.`} word="See"
      onPress={() => router.push({ pathname: "/(tabs)/membership/purchase", params: { planId: offer.plan.id } })} />
  </Panel>;
}
