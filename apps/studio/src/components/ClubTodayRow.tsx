// After a wash paid today: the one moment to offer the Club at the counter. Draws nothing for members or any other work.
import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { clubOfferFor, washThatCounts, type Customer, type Membership, type MembershipPlan, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { formatPaise } from "@autodeck/ui";
import { db } from "../lib/firebase";
import { ListRow } from "./floor-kit";

export function ClubTodayRow({ job }: { job: ServiceJob }) {
  const router = useRouter();
  const [data, setData] = useState<{ jobId: string; plans: MembershipPlan[]; phone: string } | null>(null);
  const ids = job.lines?.length ? job.lines.map((l) => l.serviceId) : [job.serviceId];
  const paidToday = !!washThatCounts(job, { priceInPaise: Number.MAX_SAFE_INTEGER, includedWashes: 2, washServiceIds: ids });
  useEffect(() => {
    if (!paidToday) return;
    let alive = true;
    const of = (name: string) => query(collection(db, name), where("tenantId", "==", job.tenantId));
    void Promise.all([getDocs(of(COLLECTIONS.membershipPlans())), getDocs(query(of(COLLECTIONS.memberships()), where("customerId", "==", job.customerId))), getDoc(doc(db, COLLECTIONS.customers(), job.customerId))]).then(([plans, mine, who]) => {
      const has = mine.docs.some((d) => ["active", "pending"].includes((d.data() as Membership).status)), phone = (who.data() as Customer | undefined)?.phone;
      if (alive && !has && phone) setData({ jobId: job.id, plans: plans.docs.map((d) => d.data() as MembershipPlan), phone });
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [paidToday, job.id, job.tenantId, job.customerId]);
  const offer = data && data.jobId === job.id ? clubOfferFor(job, data.plans) : null;
  if (!offer || !data) return null;
  return <ListRow title="Offer the Club" sub={`This wash counts. ${formatPaise(offer.toPayPaise)} more today, and ${offer.washesLeft === 1 ? "one more wash waits" : `${offer.washesLeft} more washes wait`} for them`} end="Open" onPress={() => router.push({ pathname: "/(tabs)/memberships", params: { phone: data.phone } })} />;
}
