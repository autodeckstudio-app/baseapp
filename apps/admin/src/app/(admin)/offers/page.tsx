"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FIRST_STUDIO_ID, membershipDay, type Customer, type Membership, type MembershipPlan, type OfferView, type StoryView } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { useAdminAuth } from "../../../lib/auth-context";
import { useLabels } from "../../../lib/use-labels";
import { getServicesIncludingHidden } from "../../../lib/catalogue-service";
import { deleteStory, listAllStories, publishStory, updateStory } from "../../../lib/story-service";
import { listAllOffers, publishOffer, updateOffer } from "../../../lib/offer-service";
import {
  confirmMembershipPayment, createMembershipPlan, createWalkinCustomer, createWalkinMembership, findCustomerByPhone, visitsOf, getMembershipPlans, getMembershipUsage,
  listPendingMemberships, listenToTenantMemberships, normalizePhone, giveWashBack, restoreMembershipRefresh, setMembershipPlanActive, updateMembershipPlan, type PendingMembershipRow,
} from "../../../lib/membership-service";
import { addGiftDays, stopGiftByCode } from "../../../lib/gift-change-service";
import { verifyEnteredGift } from "../../../lib/gift-verification-service";
import { HomeClubView, type HomeClubOpen, type HomeClubPart } from "../../../experience/HomeClubView";
import { AddStoryPanel, StoryPanel } from "../../../experience/story-panels";
import { AddOfferPanel, OfferPanel } from "../../../experience/offer-panels";
import { ClubPaymentPanel, MemberPanel, PlanPanel, SellPlanPanel, type PlanDraft } from "../../../experience/club-panels";
import { GiftVerification } from "../../../experience/GiftVerification";
import { GiftChange } from "../../../experience/GiftChange";
import { SidePanel } from "../../../experience/SidePanel";

const nameOf = (d: unknown) => (d as Customer).name || (d as Customer).phone || "Customer";
const usageOf = async (id: string) => (await getMembershipUsage(id)).refreshUsage ?? [];
const giveBack = (membershipId: string, refreshUsageId: string) => restoreMembershipRefresh({ membershipId, refreshUsageId });
const ADDS = { story: "new-story", offer: "new-offer", plan: "new-plan", sell: "sell-plan" } as const;

function HomeClubContent() {
  const { claims } = useAdminAuth();
  const router = useRouter();
  const params = useSearchParams();
  const tenantId = claims?.tenantId ?? null;
  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;
  const [stories, setStories] = useState<StoryView[] | null>(null);
  const [offers, setOffers] = useState<OfferView[] | null>(null);
  const [plans, setPlans] = useState<MembershipPlan[] | null>(null);
  const [memberState, setMembers] = useState<{ tenantId: string; rows: Membership[] } | null>(null);
  const [pending, setPending] = useState<PendingMembershipRow[] | null>(null);
  const [services, setServices] = useState<{ id: string; name: string }[]>([]);
  const [failed, setFailed] = useState<Record<string, true>>({});
  const [part, setPart] = useState<HomeClubPart>("home");
  const [open, setOpen] = useState<HomeClubOpen | null>(null);
  // The last thing opened stays drawn while its panel slides away.
  const [shown, setShown] = useState(false);
  const members = memberState && memberState.tenantId === tenantId ? memberState.rows : null;

  /** Reads one part again. A part that fails says so and never empties the others. */
  const read = useCallback(async <T,>(name: string, work: Promise<T>, set: (v: T) => void) => {
    try { set(await work); setFailed((f) => { const { [name]: _, ...rest } = f; return rest; }); } catch { setFailed((f) => ({ ...f, [name]: true })); }
  }, []);
  const readStories = useCallback(() => read("Stories", listAllStories(), setStories), [read]);
  const readOffers = useCallback(() => read("Offers", listAllOffers(), setOffers), [read]);
  const readPlans = useCallback(() => read("Plans", getMembershipPlans(), setPlans), [read]);
  const readPending = useCallback(async () => { if (tenantId) await read("Payments", listPendingMemberships(tenantId), setPending); }, [read, tenantId]);

  useEffect(() => {
    if (!tenantId) return undefined;
    void readStories(); void readOffers(); void readPlans();
    void getServicesIncludingHidden().then((l) => setServices(l.map((s) => ({ id: s.id, name: s.name })))).catch(() => undefined);
    let on = true;
    const stop = listenToTenantMemberships(tenantId, (rows) => { if (on) setMembers({ tenantId, rows }); }, () => { if (on) setFailed((f) => ({ ...f, Members: true })); });
    return () => { on = false; stop(); };
  }, [tenantId, readStories, readOffers, readPlans]);
  // A plan asked for or started anywhere changes who is waiting to pay.
  const waitingKey = (members ?? []).map((m) => `${m.id}:${m.status}`).join("|");
  useEffect(() => { void readPending(); }, [readPending, waitingKey]);

  useEffect(() => {
    const add = params.get("add");
    if (params.get("show") === "club") setPart("club");
    if (add && add in ADDS) { const kind = ADDS[add as keyof typeof ADDS]; setPart(kind === "new-plan" || kind === "sell-plan" ? "club" : "home"); setOpen({ kind }); setShown(true); }
  }, [params]);
  const shut = useCallback(() => { setShown(false); if (params.get("add")) router.replace("/offers"); }, [params, router]);
  const pick = (o: HomeClubOpen) => { setOpen(o); setShown(true); };

  const ids = useMemo(() => (members ?? []).map((m) => m.customerId), [members]);
  const names = useLabels(COLLECTIONS.customers(), ids, nameOf);
  const then = async (work: Promise<unknown>, again: () => Promise<unknown>) => { await work; await again(); };
  const at = (kind: HomeClubOpen["kind"]) => shown && open?.kind === kind;
  const id = open && "id" in open ? open.id : "";
  const of = <T extends { id: string }>(kind: HomeClubOpen["kind"], rows: T[] | null) => (open?.kind === kind ? rows?.find((x) => x.id === id) ?? null : null);
  const story = of("story", stories), offer = of("offer", offers), plan = of("plan", plans), member = of("member", members);
  const payment = open?.kind === "payment" ? pending?.find((r) => r.membership.id === id) ?? null : null;

  async function savePlan(d: PlanDraft) {
    const terms = { name: d.name.trim(), priceInPaise: Math.round(Number(d.priceInRupees) * 100), includedWashes: Number(d.includedWashes), discountPercent: Number(d.discountPercent) };
    const more = { freePickups: Number(d.freePickups), prioritySlot: d.prioritySlot, includedInteriorRefreshes: Number(d.includedInteriorRefreshes) };
    if (!d.planId) { await createMembershipPlan({ tier: d.tier, ...terms, ...more }); return readPlans(); }
    // Pickups and inside cleans are sent only when they changed, so a new price never depends on them.
    const was = plans?.find((x) => x.id === d.planId);
    await updateMembershipPlan({
      planId: d.planId, ...terms,
      ...(more.freePickups !== (was?.freePickups ?? 0) ? { freePickups: more.freePickups } : {}),
      ...(more.prioritySlot !== !!was?.prioritySlot ? { prioritySlot: more.prioritySlot } : {}),
      ...(more.includedInteriorRefreshes !== (was?.includedInteriorRefreshes ?? 0) ? { includedInteriorRefreshes: more.includedInteriorRefreshes } : {}),
    });
    return readPlans();
  }

  const broken = Object.keys(failed);
  return (
    <>
      <HomeClubView part={part} onPart={setPart} onOpen={pick} error={broken.length ? `${broken.join(" and ")} could not load. Check your internet and refresh.` : null}
        stories={stories} offers={offers} plans={plans} members={members} pending={pending} names={names} today={membershipDay()} weekEnd={membershipDay(Date.now() + 6 * 864e5)} />
      <AddStoryPanel open={at("new-story")} onClose={shut} post={(s) => then(publishStory({ studioId, file: s.file, caption: s.caption, ...(s.highlightTitle ? { highlightTitle: s.highlightTitle } : {}) }), readStories)} />
      <StoryPanel key={`story:${story?.id ?? ""}`} story={story} open={at("story")} onClose={shut}
        keep={(s, under) => then(updateStory({ storyId: s.id, pinned: !!under, highlightTitle: under }), readStories)} hide={(s) => then(updateStory({ storyId: s.id, hidden: !s.hidden }), readStories)} remove={(s) => then(deleteStory(s.id), readStories)} />
      <AddOfferPanel open={at("new-offer")} onClose={shut} services={services}
        publish={({ linkKind, serviceId, ...o }) => then(publishOffer({ studioId, ...o, link: { kind: linkKind, serviceId: linkKind === "service" ? serviceId : null } }), readOffers)} />
      <OfferPanel key={`offer:${offer?.id ?? ""}`} offer={offer} open={at("offer")} onClose={shut} change={(o, c) => then(updateOffer({ offerId: o.id, ...c }), readOffers)} />
      <PlanPanel key={plan ? `plan:${plan.id}` : `new:${plans?.length ?? 0}`} plan={plan} members={(members ?? []).filter((m) => m.planId === plan?.id && m.status === "active").length} open={(at("plan") && !!plan) || at("new-plan")} onClose={shut}
        save={savePlan} sell={(x, on) => then(setMembershipPlanActive(x.id, on), readPlans)} />
      <MemberPanel member={member} name={member ? names[member.customerId] ?? "Member" : "Member"} plan={plans?.find((x) => x.id === member?.planId)?.name ?? "Club"} open={at("member")} onClose={shut} usage={usageOf} restore={giveBack} washBack={giveWashBack} />
      <ClubPaymentPanel key={`pay:${payment?.membership.id ?? ""}`} row={payment} open={at("payment")} onClose={shut}
        confirm={(r, pay) => then(confirmMembershipPayment({ membershipId: r.membership.id, method: pay.method, manualReference: pay.reference }), readPending)} />
      <SellPlanPanel open={at("sell-plan")} plans={plans ?? []} onClose={shut}
        find={async (phone) => { const c = tenantId ? await findCustomerByPhone(tenantId, normalizePhone(phone)) : null; return c && tenantId ? { id: c.id, name: nameOf(c), visits: await visitsOf(tenantId, c.id) } : null; }}
        addCustomer={async (c) => { const { customer } = await createWalkinCustomer({ ...c, phone: normalizePhone(c.phone) }); return { id: customer.id, name: nameOf(customer) }; }}
        sell={(s) => createWalkinMembership({ customerId: s.customerId, planId: s.planId, method: s.pay.method, manualReference: s.pay.reference, countWash: s.countWash, friendCode: s.friendCode })} />
      <SidePanel open={at("gift")} title="Gifts" sub="By the code on the gift" onClose={shut}>
        <GiftVerification lookup={verifyEnteredGift} />
        {claims?.role === "admin" ? <GiftChange stop={stopGiftByCode} more={addGiftDays} /> : null}
      </SidePanel>
    </>
  );
}

/** useSearchParams requires a Suspense boundary or the whole page de-opts. */
export default function HomeClubPage() {
  return <Suspense fallback={<p className="of-soft">Loading</p>}><HomeClubContent /></Suspense>;
}
