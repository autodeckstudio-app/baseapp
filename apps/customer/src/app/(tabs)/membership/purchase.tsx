import { forgetFriendCode, friendCodeFor } from "../../../lib/friend-code";
import { rulesChanged, useBookingRules } from "../../../hooks/useBookingRules";
import {MembershipActivationTerms,MembershipUpgradeTerms} from "../../../ui/MembershipTerms";
import { useReduceMotion } from "../../../lib/reduce-motion";
import { useState, useEffect, useRef } from "react";
import { View, Modal, ScrollView } from "react-native";
import { PlanHolds } from "../../../ui/ClubPlans";
import { Dock, STEP_ROOM } from "../../../ui/Dock";
import { Panel, PanelRow, Section } from "../../../ui/floor";
import { ObjectHeader } from "../../../ui/ObjectHeader";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { MEMBERSHIP_DURATION_DAYS, clubWashLine, pickupsLostOnUpgrade, upgradePaysFullPrice, upgradePricePaise, isNewFriend, normaliseReferralCode, washThatCounts, washesLostOnUpgrade, type Membership, type MembershipPlan, type ServiceJob } from "@autodeck/core";
import { useExperienceTheme } from "@autodeck/ui/native";
import { washesWaiting } from "../../../ui/ClubToday";
import { Button, Field, InformationFacts, Loading, Notice, Screen, T, rupees , ButtonRow } from "../../../ui/kit";
import { db } from "../../../lib/firebase";
import { purchaseMembership, upgradeMembership, generateIdempotencyKey } from "../../../lib/membership-service";
import { listenToMyJobs, listenToMyMemberships } from "../../../lib/home-service";
import { payWithPaymentLink } from "../../../lib/razorpay-checkout";
import { useAuth } from "../../../hooks/useAuth";
import { carryOverLine } from "../../../lib/membership-rules";
import { compareCols } from "../../../lib/membership-view";
import { membershipOnlinePayCopy, type OnlinePayOutcome } from "../../../lib/native-pay-core";
import { upgradeConfirmCopy } from "../../../lib/upgrade-copy";
import {customerErrorCopy} from '../../../lib/server-error';

export default function PurchaseMembershipScreen() {
  const { planId } = useLocalSearchParams<{ planId: string }>();
  const router = useRouter();
  const reduce = useReduceMotion();
  const auth = useAuth();
  const { colors } = useExperienceTheme();
  const [plan, setPlan] = useState<MembershipPlan | null>(null);
  const [existing, setExisting] = useState<Membership | null>(null);
  const [active, setActive] = useState<Membership | null>(null);
  const [activePlan, setActivePlan] = useState<MembershipPlan | null>(null);
  const [askUpgrade, setAskUpgrade] = useState(false);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [paymentAction,setPaymentAction]=useState<"razorpay_payment_link"|"cash"|null>(null);
  const [error, setError] = useState<string | null>(null);
  const [payOutcome, setPayOutcome] = useState<OnlinePayOutcome | null>(null);
  const [done, setDone] = useState<"online" | "studio" | null>(null);
  const { rules, rulesVersion, reload: reloadRules } = useBookingRules();
  const idempotencyKey=useRef(generateIdempotencyKey());const purchaseBusy=useRef(false),generation=useRef(0);
  const scopeKey=JSON.stringify([planId,auth.status,auth.status==='ready'?auth.customerDocId:null,auth.status==='ready'?auth.user.uid:null,auth.status==='ready'?auth.claims.tenantId:null]);const scopeRef=useRef(scopeKey);scopeRef.current=scopeKey;
  useEffect(()=>{generation.current++;purchaseBusy.current=false;idempotencyKey.current=generateIdempotencyKey();setPurchasing(false);setPaymentAction(null);setDone(null);setPayOutcome(null);setError(null);setAskUpgrade(false);return()=>{generation.current++}},[scopeKey]);

  const uid = auth.status === "ready" ? auth.customerDocId : null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;

  const [retryTick,setRetryTick] = useState(0);
  useEffect(() => {
    let alive=true;setPlan(null);setDone(null);setPayOutcome(null);setAskUpgrade(false);if (!planId) {setLoading(false);return;}
    setLoading(true);setError(null);
    void getDoc(doc(db, COLLECTIONS.membershipPlans(), planId))
      .then((snap) => {
        if (alive&&snap.exists()) setPlan(snap.data() as MembershipPlan);
      })
      .catch((err: unknown) => {
        if(alive)setError("Your plan could not load. Try again.");
      })
      .finally(() => {if(alive)setLoading(false)});return()=>{alive=false};
  }, [planId,retryTick]);

  // Live status: an existing pending request turns active here without a
  // reload once payment is confirmed.
  useEffect(() => {
    setExisting(null);setActive(null);if (!uid || !tenantId) return;let alive=true;
    const stop=listenToMyMemberships(
      tenantId,
      uid,
      (memberships) => {
        if(!alive)return;setExisting(memberships.find((m) => m.status === "pending") ?? memberships.find((m) => m.status === "active") ?? null);
        setActive(memberships.find((m) => m.status === "active") ?? null);
        setHadPlan(memberships.some((m) => m.activatedAt));
      },
      () => undefined,
    );return()=>{alive=false;stop()};
  }, [uid, tenantId]);

  // The plan being replaced, to price the upgrade.
  useEffect(() => {
    if (!active) { setActivePlan(null); return; }
    let alive = true;
    void getDoc(doc(db, COLLECTIONS.membershipPlans(), active.planId)).then((snap) => { if (alive) setActivePlan(snap.exists() ? (snap.data() as MembershipPlan) : null); }).catch(() => undefined);
    return () => { alive = false; };
  }, [active?.planId]);
  const upgradeQuote = plan && active && activePlan ? upgradePricePaise({ currentPlanPricePaise: activePlan.priceInPaise, newPlanPricePaise: plan.priceInPaise, washesUsed: active.washesUsed, pickupsUsed: active.pickupsUsed ?? 0 }) : null;
  // Today's paid wash is the first one of the plan, and a friend's code counts only for someone new.
  const [jobs, setJobs] = useState<ServiceJob[] | null>(null), [hadPlan, setHadPlan] = useState(true);
  useEffect(() => {
    setJobs(null);if (!uid || !tenantId) return;let alive=true;
    const stop=listenToMyJobs(tenantId, uid, (rows) => { if (alive) setJobs(rows); }, () => undefined);return()=>{alive=false;stop()};
  }, [uid, tenantId]);
  const counted = plan ? (jobs ?? []).flatMap((j) => { const w = washThatCounts(j, plan); return w ? [{ jobId: j.id, ...w }] : []; })[0] ?? null : null;
  const newHere = jobs !== null && !hadPlan && isNewFriend(jobs);
  const [friend, setFriend] = useState<string | null>(null);
  const waiting = auth.status === "ready" ? friendCodeFor(auth.user.uid) : null;
  const friendText = friend ?? waiting ?? "", friendCode = newHere ? normaliseReferralCode(friendText) : null;
  const friendWrong = newHere && friendText.trim() !== "" && !friendCode;
  const pendingIsUpgrade = existing?.status === "pending" && Boolean(existing.upgradeFromMembershipId);

  // Reachable only from the Confirm upgrade button in the pop-up.
  async function confirmUpgrade(method: "razorpay_payment_link" | "cash") {
    if (!plan || purchasing) return;
    if(purchaseBusy.current)return;
    const scope=scopeKey,gen=generation.current;const current=()=>scopeRef.current===scope&&generation.current===gen;purchaseBusy.current=true;
    setPaymentAction(method);setPurchasing(true);
    setError(null);
    try {
      const result = await upgradeMembership(plan.id, method, idempotencyKey.current, rulesVersion);
      if(!current())return;
      if (method === "razorpay_payment_link") {
        if (!result.paymentId) throw new Error("Payment is not ready. Please try again.");
        if (!result.paymentUrl) throw new Error("Your membership payment needs checking. Contact the studio before trying again; do not start another payment.");
        const outcome=await payWithPaymentLink(result.paymentId, result.paymentUrl);if(!current())return;setPayOutcome(outcome);
      }
      setDone(method === "cash" ? "studio" : "online");
    } catch (err) {
      if (rulesChanged(err)) reloadRules();
      if(current())setError(rulesChanged(err) ? "Our Club terms changed just now. Look at them once more, then pay." : customerErrorCopy(err instanceof Error ? err.message : "", "Please try again."));
    } finally {
      if(current()){purchaseBusy.current=false;setPurchasing(false);setPaymentAction(null);}
    }
  }

  async function handlePurchase(method: "razorpay_payment_link" | "cash") {
    if (!plan || purchasing) return;
    if(purchaseBusy.current)return;
    const scope=scopeKey,gen=generation.current;const current=()=>scopeRef.current===scope&&generation.current===gen;purchaseBusy.current=true;
    setPaymentAction(method);setPurchasing(true);
    setError(null);
    try {
      // A pending upgrade is paid again through the same call (the server replays it, never makes a second one).
      const result = pendingIsUpgrade ? await upgradeMembership(plan.id, method, idempotencyKey.current, rulesVersion) : await purchaseMembership(plan.id, method, idempotencyKey.current, rulesVersion, { ...(counted ? { countWash: { jobId: counted.jobId, toPayPaise: counted.toPayPaise } } : {}), ...(friendCode ? { friendCode } : {}) });
      if (friendCode) forgetFriendCode();
      if(!current())return;
      if (method === "razorpay_payment_link") {
        if (!result.paymentId) throw new Error("Payment is not ready. Please try again.");
        if (!result.paymentUrl) throw new Error("Your membership payment needs checking. Contact the studio before trying again; do not start another payment.");
        const outcome=await payWithPaymentLink(result.paymentId, result.paymentUrl);if(!current())return;setPayOutcome(outcome);
      }
      setDone(method === "cash" ? "studio" : "online");
    } catch (err) {
      if (rulesChanged(err)) reloadRules();
      if(current())setError(rulesChanged(err) ? "Our Club terms changed just now. Look at them once more, then pay." : customerErrorCopy(err instanceof Error ? err.message : "", "Please try again."));
    } finally {
      if(current()){purchaseBusy.current=false;setPurchasing(false);setPaymentAction(null);}
    }
  }

  const col = plan ? compareCols([{ ...plan, active: true }], null)[0] : undefined;
  const plate = (title: string, sub: string) => <ObjectHeader object="club" title={title} sub={sub} />;
  if (loading) return <Loading label="Preparing checkout" />;
  if (!plan || !col) return <Screen header={plate("Club", "Care for your car, every month")}><Notice title={error?"Could not load plan":"Plan unavailable"} body={error??"This plan may no longer be offered."} action={<Button label={error?"Retry":"See plans"} onPress={()=>error?setRetryTick(n=>n+1):router.replace("/(tabs)/membership")}/>} /></Screen>;

  if (active && !existing?.upgradeFromMembershipId && existing?.status !== "pending" && upgradeQuote !== null && !done) {
    const lost = washesLostOnUpgrade(active);
    const copy = upgradeConfirmCopy({ lostWashes: lost, lostPickups: pickupsLostOnUpgrade(active), tier: active.tier, newName: plan.name, priceLabel: rupees(upgradeQuote), fullPrice: upgradePaysFullPrice(active) });
    return (
      <Screen header={plate(`Move to ${plan.name}`, `From ${activePlan?.name ?? active.tier}`)} bottomClearance={STEP_ROOM}
        dock={<Dock step price={rupees(upgradeQuote)} sub="You pay now" main={{ label: "Upgrade", disabled: purchasing, onPress: () => setAskUpgrade(true) }} />}>
        <Section name="What is included"><PlanHolds plan={col} /></Section>
        <MembershipUpgradeTerms tier={active.tier} paysFullPrice={upgradePaysFullPrice(active)} late={clubWashLine(rules)}/>
        {error ? <Notice title="Upgrade failed" body={error} /> : null}
        <Modal visible={askUpgrade} transparent animationType={reduce ? "none" : "fade"} onRequestClose={() => {if(!purchasing)setAskUpgrade(false)}}>
          <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 24 }}>
            <View style={{ width: "100%", maxWidth: 420, maxHeight: "90%", borderRadius: 28, overflow: "hidden", borderWidth:1,borderColor:colors.borderSubtle,backgroundColor: colors.surface }}>
              <ScrollView contentContainerStyle={{padding:24,gap:20}}>
              <T role="heading">{copy.title}</T>
              {error?<T role="caption" tone="danger">{error}</T>:null}
              <InformationFacts items={copy.facts} />
              <View style={{gap:8}}>
                <View style={{flexDirection:"row",gap:8}}>
                  <View style={{flex:1,minWidth:0}}><Button style={{alignSelf:"stretch",paddingHorizontal:2,gap:2,marginTop:0,marginBottom:0}} label="Pay online" disabled={purchasing} busy={purchasing&&paymentAction==="razorpay_payment_link"} onPress={() => void confirmUpgrade("razorpay_payment_link")} /></View>
                  <View style={{flex:1,minWidth:0}}><Button style={{alignSelf:"stretch",paddingHorizontal:2,gap:2,marginTop:0,marginBottom:0}} kind="quiet" label="At studio" disabled={purchasing} busy={purchasing&&paymentAction==="cash"} onPress={() => void confirmUpgrade("cash")} /></View>
                </View>
                <Button style={{alignSelf:"flex-end",marginTop:0,marginBottom:0}} kind="quiet" label={copy.cancel} disabled={purchasing} onPress={() => setAskUpgrade(false)} />
              </View>
              </ScrollView>
            </View>
          </View>
        </Modal>
      </Screen>
    );
  }

  if (existing?.status === "active") {
    return (
      <Screen header={plate(plan.name, "You are a member")}>
        <Notice
          title="Membership active"
          body="Everything in your plan is ready to use."
          action={<Button label="View membership" onPress={() => router.replace("/(tabs)/membership")} />}
        />
      </Screen>
    );
  }

  if (done || existing?.status === "pending") {
    const isStudio = done === "studio";
    const payCopy = membershipOnlinePayCopy(payOutcome, active?.tier ?? null);
    return (
      <Screen header={plate(plan.name, `${rupees(col.price)} for ${MEMBERSHIP_DURATION_DAYS} days`)}>
        <Notice
          title={isStudio ? "Pay at the studio to activate" : payCopy.title}
          body={isStudio ? undefined : payCopy.body}
          facts={isStudio ? [
            { label: "Request", text: "Request saved." },
            { label: "Activation", text: "Pay at the front desk. Your plan starts then." },
            { label: "Unpaid requests", text: "Unpaid requests are cancelled automatically." },
          ] : payCopy.facts}
          action={
            <View style={{ gap: 6 }}>
              <ButtonRow>{!isStudio ? <Button label="Pay online" busy={purchasing&&paymentAction==="razorpay_payment_link"} disabled={purchasing} onPress={() => void handlePurchase("razorpay_payment_link")} /> : null}
              <Button label="View status" kind="quiet" onPress={() => router.replace("/(tabs)/membership")} /></ButtonRow>
              {error ? <T role="caption" tone="tertiary">{error}</T> : null}
            </View>
          }
        />
      </Screen>
    );
  }

  return (
    <Screen header={plate(plan.name, "Pay here, or at the studio")} bottomClearance={STEP_ROOM}
      dock={<Dock step price={rupees(counted?.toPayPaise ?? plan.priceInPaise)} sub={counted ? "Today only" : `${MEMBERSHIP_DURATION_DAYS} days`}
        other={{ label: "At studio", busy: purchasing && paymentAction === "cash", disabled: purchasing || friendWrong, onPress: () => void handlePurchase("cash") }}
        main={{ label: "Pay online", busy: purchasing && paymentAction === "razorpay_payment_link", disabled: purchasing || friendWrong, onPress: () => void handlePurchase("razorpay_payment_link") }} />}>
      {counted ? <Panel testID="counted-wash"><PanelRow object="wash" title="Today's wash counts" sub={`It is the first of your ${plan.includedWashes}, and ${washesWaiting(plan.includedWashes - 1)}. Pay today, or the full price applies.`} value={`- ${rupees(counted.paise)}`} /></Panel> : null}
      <Section name="What is included"><PlanHolds plan={col} /></Section>
      {newHere ? <Field label="A friend's code (optional)" value={friendText} onChangeText={setFriend} autoCapitalize="characters" placeholder="AD2K7QX" maxLength={12} {...(friendWrong ? { error: "That does not look like a code" } : {})} /> : null}
      <MembershipActivationTerms rollover={carryOverLine()} discounted={plan.discountPercent>0} late={clubWashLine(rules)}/>
      {error ? <Notice title="Purchase failed" body={error} /> : null}
    </Screen>
  );
}
