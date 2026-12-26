import { useEffect, useState } from "react";
import { clubOfferFor, washThatCounts, type MembershipPlan, type ServiceJob } from "@autodeck/core";
import { listenToMyMemberships } from "../lib/home-service";
import { getMembershipPlans } from "../lib/membership-service";

export interface ClubOffer { plan: MembershipPlan; jobId: string; toPayPaise: number; washesLeft: number }

/** Any plan at all: is there a paid wash today worth asking the server about? */
const maybe = (j: ServiceJob): boolean => !!washThatCounts(j, { priceInPaise: Number.MAX_SAFE_INTEGER, includedWashes: 2, washServiceIds: j.lines?.length ? j.lines.map((l) => l.serviceId) : [j.serviceId] });

/** Today's paid wash can start a Club plan. Reads plans only when there is such a wash and the person has no plan. */
export function useClubDoor(tenantId: string | null, customerId: string | null, jobs: readonly ServiceJob[]): ClubOffer | null {
  const wash = jobs.find(maybe), washId = wash?.id ?? null;
  const [free, setFree] = useState(false), [plans, setPlans] = useState<MembershipPlan[]>([]);
  useEffect(() => {
    setFree(false); setPlans([]);
    if (!tenantId || !customerId || !washId) return;
    let alive = true;
    void getMembershipPlans().then((p) => { if (alive) setPlans(p); }).catch(() => undefined);
    const stop = listenToMyMemberships(tenantId, customerId, (rows) => { if (alive) setFree(!rows.some((m) => m.status === "active" || m.status === "pending")); }, () => undefined);
    return () => { alive = false; stop(); };
  }, [tenantId, customerId, washId]);
  const offer = free && wash ? clubOfferFor(wash, plans) : null;
  return offer && washId ? { ...offer, jobId: washId } : null;
}
