// The Club: without a plan, slide through the plates and join; with one, what is left and the way to use it.
import { useState, useEffect, useCallback, useRef } from "react";
import { Share } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { clubStandingLine, isClubSale, referralCodeFor, washThatCounts, type Invoice, type Membership, type MembershipPlan, type ServiceJob } from "@autodeck/core";
import { friendShareMessage, useRegisterFriendCode } from "../../../lib/friend-code";
import { ObjectHeader } from "../../../ui/ObjectHeader";
import { ObjectScene } from "../../../ui/ObjectScene";
import { StageWords } from "../../../ui/stage";
import { StatePanel } from "../../../ui/StatePanel";
import { Panel, PanelRow, Section } from "../../../ui/floor";
import { Dock, DOCK_ROOM } from "../../../ui/Dock";
import { ClubPlans, PlanHolds, monthLine } from "../../../ui/ClubPlans";
import { MembershipCard } from "../../../ui/MembershipCard";
import { Button, Loading, Notice, Screen, T, rupees } from "../../../ui/kit";
import { getMembershipPlans, getMembershipUsage } from "../../../lib/membership-service";
import { cardState, compareCols, daysLabel, reconcileRedeemed, valueRedeemed } from "../../../lib/membership-view";
import { MEMBERSHIP_WASH_LIVE, todayInIndia } from "../../../lib/membership-wash";
import { getServiceCatalogue } from "../../../lib/catalogue-service";
import { listenToMyJobs, listenToMyMemberships } from "../../../lib/home-service";
import { listenToMyInvoices } from "../../../lib/invoice-service";
import { invoiceHref } from "../../../lib/invoice-display";
import { useAuth } from "../../../hooks/useAuth";

export default function MembershipScreen() {
  const router = useRouter();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const originBack = returnTo === "home" ? () => router.navigate("/(tabs)") : undefined;
  const auth = useAuth();
  const [retryTick,setRetryTick]=useState(0);const planGeneration=useRef(0);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [current, setCurrent] = useState<Membership | null>(null);
  const [plansLoading, setPlansLoading] = useState(true);
  const [membershipsLoading, setMembershipsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [redeemed, setRedeemed] = useState<ReturnType<typeof valueRedeemed> | null>(null);
  const [ended, setEnded] = useState<Membership | null>(null);
  const [washIds, setWashIds] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);

  const uid = auth.status === "ready" ? auth.customerDocId : null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;

  const loadPlans = useCallback(async () => {
    const gen=++planGeneration.current;setPlansLoading(true);
    setError(null);
    try {
      const rows=await getMembershipPlans();if(gen===planGeneration.current)setPlans(rows);
    } catch (err) {
      if(gen===planGeneration.current)setError("Membership plans could not load. Check your connection and try again.");
    } finally {
      if(gen===planGeneration.current)setPlansLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();return()=>{planGeneration.current++};
  }, [loadPlans,retryTick]);

  // Live membership status: approvals, payment activation, cancellation and
  // expiry appear here without a reload.
  useEffect(() => {
    setError(null);setCurrent(null);setEnded(null);setRedeemed(null);setWashIds([]);if (!uid || !tenantId) {setMembershipsLoading(false);return;}let alive=true;
    setMembershipsLoading(true);
    const stop=listenToMyMemberships(
      tenantId,
      uid,
      (memberships) => {
        if(!alive)return;setCurrent(memberships.find((m) => m.status === "active" || m.status === "pending") ?? null);
        setEnded(memberships.filter((m) => m.status === "expired").sort((a, b) => (b.endDate ?? "").localeCompare(a.endDate ?? ""))[0] ?? null);
        setMembershipsLoading(false);
      },
      (e) => {
        if(!alive)return;setError("Your membership could not load. Try again.");
        setMembershipsLoading(false);
      },
    );return()=>{alive=false;stop()};
  }, [uid, tenantId,retryTick]);

  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  useEffect(() => {
    setJobs([]);if (!uid || !tenantId) return;let alive=true;
    const stop=listenToMyJobs(tenantId, uid, (rows) => { if (alive) setJobs(rows); }, () => undefined);return()=>{alive=false;stop()};
  }, [uid, tenantId]);
  // Buying a plan makes a bill a moment after the money arrives.
  const [bills, setBills] = useState<Invoice[]>([]);
  useEffect(() => {
    setBills([]);if (!uid || !tenantId) return;let alive=true;
    const stop=listenToMyInvoices(tenantId, uid, (rows) => { if (alive) setBills(rows.filter(isClubSale)); }, () => undefined);return()=>{alive=false;stop()};
  }, [uid, tenantId]);
  const bill = current ? bills.find((i) => i.membershipId === current.id) ?? null : null;
  // Only someone who has been here can send a friend: the server says the same.
  const canInvite = auth.status === "ready" && jobs.some((j) => j.status === "DELIVERED");
  useRegisterFriendCode(canInvite ? auth.user.uid : null);

  const currentId = current?.status === "active" ? current.id : null;
  const washBinding = current?.status === "active" ? current.washServiceIds : undefined;
  const washBindingKey = washBinding?.join("|") ?? "";
  // The wash that started the plan is on it too, but it was paid for: it is not value given back.
  const washesUsedNow = (current?.washesUsed ?? 0) - (current?.countedWash ? 1 : 0);
  useEffect(() => {
    if (!currentId) { setRedeemed(null); return; }
    let alive = true;
    void getMembershipUsage(currentId).then((u) => { if (alive) setRedeemed(reconcileRedeemed(valueRedeemed(u), washesUsedNow)); }).catch(() => { if (alive) setRedeemed(null); });
    return () => { alive = false; };
  }, [currentId, washesUsedNow]);
  // The "book with my membership" button exists only once the server records included washes (see lib/membership-wash.ts).
  useEffect(() => {
    setWashIds([]);if (!MEMBERSHIP_WASH_LIVE || !currentId) return;let alive=true;
    // Snapshot parity with the server: a membership carrying washServiceIds covers only those
    // services; without it the legacy global flag decides. Never offer a wash the server would refuse.
    void getServiceCatalogue().then((all) => {if(alive)setWashIds(all.filter((x) => washBinding !== undefined ? washBinding.includes(x.id) : x.membershipWashEligible === true).map((x) => x.id))}).catch(() => undefined);return()=>{alive=false};
  }, [currentId, washBindingKey]);

  const loading = plansLoading || membershipsLoading;
  if (loading) return <Loading label="Opening membership" />;
  if (error) {
    return (
      <Screen onBack={originBack} header={<ObjectHeader object="club" title="AutoDeck Club" />}>
        <Notice
          title="Could not load membership"
          body={error}
          action={<Button kind="quiet" icon="refresh" label="Retry" onPress={()=>setRetryTick(n=>n+1)}/>}
        />
      </Screen>
    );
  }

  const cols = compareCols(plans, current?.planId ?? null);
  const today = todayInIndia();
  const active = current?.status === "active";
  const state = current ? cardState(current, today) : null;
  const buy = (planId: string) => router.push({ pathname: "/(tabs)/membership/purchase", params: { planId } });
  const washReady = active && MEMBERSHIP_WASH_LIVE && washIds.length > 0;
  const chosen = current ? null : cols.find((c) => c.id === picked) ?? cols[0] ?? null;
  const chosenPlan = chosen ? plans.find((p) => p.id === chosen.id) : undefined;
  const counted = chosenPlan ? jobs.map((j) => washThatCounts(j, chosenPlan)).find(Boolean) ?? null : null;
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long" });
  const words = current ? {
    title: `${current.tier.charAt(0).toUpperCase()}${current.tier.slice(1)} plan`,
    sub: active ? [current.endDate ? `Until ${day(current.endDate)}` : null, state && state.endingSoon ? daysLabel(state) : null].filter(Boolean).join(", ") || null : "Waiting for payment",
    main: washReady ? { label: "Book a wash", onPress: () => router.push(washIds.length === 1 ? `/(tabs)/catalogue/${washIds[0]}` : "/(tabs)/catalogue") }
      : current.status === "pending" && current.planId ? { label: "Pay online", onPress: () => buy(current.planId!) } : null,
    other: { label: "Usage and history", icon: "history" as const, onPress: () => router.push("/(tabs)/membership/usage") },
  } : ended ? {
    title: `Your ${ended.tier} plan ended`, sub: ended.endDate ? `On ${day(ended.endDate)}` : null,
    main: ended.planId ? { label: `Renew ${ended.tier}`, onPress: () => buy(ended.planId!) } : null, other: null,
  } : { title: "AutoDeck Club", sub: counted && chosenPlan ? "Only today: your wash counts" : "Washes, looked after for you", main: null, other: null };

  return (
    <Screen onBack={originBack} bottomClearance={chosen ? DOCK_ROOM : 96}
      scene={({ bar, gutter }) => <ObjectScene picture="club" bar={bar} gutter={gutter} testID="scene-club"><StageWords {...words} /></ObjectScene>}
      dock={chosen ? <Dock price={rupees(counted?.toPayPaise ?? chosen.price)} sub={counted ? "More, today only" : monthLine(chosen)} main={{ label: "Join", onPress: () => buy(chosen.id) }} /> : null}
    >
      {current ? <MembershipCard membership={current} today={today} /> : null}
      {active && current && clubStandingLine(current) ? <T role="caption" tone="secondary">{clubStandingLine(current)}</T> : null}
      {bill ? <Panel><PanelRow testID="club-bill" object="document" title="Bill" sub={`${bill.invoiceNumber}, ${rupees(bill.total)}`} word="Open" onPress={() => router.push(invoiceHref(bill.id))} /></Panel> : null}
      {active && redeemed && redeemed.total > 0 ? <Panel><PanelRow object="document" title="Value used so far" sub={[`${redeemed.washes} ${redeemed.washes === 1 ? "wash" : "washes"}`, redeemed.discountValue > 0 ? `${rupees(redeemed.discountValue)} off other services` : null].filter(Boolean).join(", ")} value={rupees(redeemed.total)} /></Panel> : null}
      {cols.length === 0 ? (
        <StatePanel compact icon="wash" title="No plans right now" body="Plans show here when the studio offers them." />
      ) : <Section name={current ? "All plans" : "Pick a plan"}><ClubPlans cols={cols} picked={chosen?.id ?? null} onPick={current ? buy : setPicked} /></Section>}
      {chosen ? <Section name={`${chosen.name}, what is included`}><PlanHolds plan={chosen} /></Section> : null}
      {canInvite ? <Panel testID="bring-a-friend"><PanelRow object="gift" title="Bring a friend" sub="When they join and have their first wash, a Regular Wash is yours" word="Share" onPress={() => void Share.share({ message: friendShareMessage(referralCodeFor(auth.user.uid)) }).catch(() => undefined)} /></Panel> : null}
    </Screen>
  );
}
