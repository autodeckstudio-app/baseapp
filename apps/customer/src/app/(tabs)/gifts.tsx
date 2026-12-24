// Gifts and offers on one page: what the studio has on, a service to give someone (pay, then share the code),
// a code you were given, and the gifts you sent. Empty until GIFT_LIVE.
// A gift is valid 60 days from payment and cannot be refunded; both are said right above the pay button.
import { useCallback, useEffect, useRef, useState } from "react";
import { Share, View } from "react-native";
import { useRouter } from "expo-router";
import { formatGiftCode, GIFT_VALID_DAYS, giftDaysLeft, giftValidityLine, normaliseGiftCode } from "@autodeck/core";
import { ObjectHeader } from "../../ui/ObjectHeader";
import { MoreLine, Panel, PanelRow, Section } from "../../ui/floor";
import { Dock, DOCK_ROOM } from "../../ui/Dock";
import { OffersNow } from "../../ui/OffersNow";
import { Button, Field, Notice, Screen, T, rupees } from "../../ui/kit";
import { giftCodeProblem } from '../../lib/gift-code-feedback';
import { clearGiftLinkCode, peekGiftLinkCode } from "../../lib/gift-link";
import { GiftCard } from "../../ui/GiftCard";
import { GiftRestrictions } from "../../ui/GiftRestrictions";
import { GiftHelp } from "../../ui/GiftHelp";
import { GIFT_LIVE, GIFT_SERVICE_ROUTE, GIFT_STATE_LABEL, setPendingGiftCode } from "../../lib/gift";
import { claimGift, fetchGiftCode, listMyGifts, startGiftPurchase, requestGiftPaymentLink, type GiftOffer, type GiftView } from "../../lib/gift-service";
import { checkoutSupported, payOnline } from "../../lib/razorpay-checkout";
import { NATIVE_GIFT_PAYMENT_ENABLED } from "../../lib/native-gift-availability";
import { referralCodeFor, referralShareMessage, referralSubtitle } from "../../lib/referral";
import { useRegisterReferralCode } from "../../lib/referral-register";
import { useAuth } from "../../hooks/useAuth";

const msg = (e: unknown, fallback: string) => (e as { message?: string }).message || fallback;
/** A code from a WhatsApp gift link (lib/gift-link), shown ready in the code box. */
const linkCode = () => { const c = peekGiftLinkCode(); return c ? formatGiftCode(c) : ""; };

export default function GiftsScreen() {
  const router = useRouter();
  const auth = useAuth();
  const owner=auth.status==="ready"?`${auth.claims.tenantId}:${auth.user.uid}`:null;
  const ownerRef=useRef(owner);const ownerEpoch=useRef(0);if(ownerRef.current!==owner){ownerEpoch.current+=1;ownerRef.current=owner;}
  const mounted=useRef(true);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
  const buyerName = auth.status === "ready" ? auth.user.displayName ?? null : null;
  const [stateOwner,setStateOwner]=useState(owner);
  const visible=stateOwner===owner;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [giftAction,setGiftAction]=useState<"buy"|"open"|"redeem"|null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [claimed, setClaimed] = useState<GiftView | null>(null);
  const [gifts, setGifts] = useState<GiftView[]>([]);
  const [offers,setOffers]=useState<GiftOffer[]>([]);
  const [selectedId,setSelectedId]=useState("");
  const [legacyOffer, setOffer] = useState<GiftOffer | null>(null);
  const [card, setCard] = useState<{ code: string; expiresAt: string;serviceName?:string|undefined } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading,setLoading]=useState(true);
  const loadGeneration=useRef(0);
  const buyBusy = useRef(false);
  const load = useCallback(() => {
    const generation=++loadGeneration.current;const loadOwner=owner;const epoch=ownerEpoch.current;
    setLoadFailed(false);setLoading(true);
    void listMyGifts().then((r) => { if(generation!==loadGeneration.current||ownerRef.current!==loadOwner||ownerEpoch.current!==epoch||!mounted.current)return;setGifts(r.gifts); setOffer(r.offer);setOffers(r.offers??[]);setSelectedId(id=>(r.offers??[]).some(o=>o.serviceId===id)?id:""); }).catch(() => {if(generation===loadGeneration.current&&ownerRef.current===loadOwner&&ownerEpoch.current===epoch&&mounted.current)setLoadFailed(true)}).finally(()=>{if(generation===loadGeneration.current&&ownerRef.current===loadOwner&&ownerEpoch.current===epoch&&mounted.current)setLoading(false)});
  }, [owner]);
  useEffect(() => {setStateOwner(owner);setGifts([]);setOffer(null);setOffers([]);setSelectedId("");setClaimed(null);setCard(null);setCode(linkCode());setInfo(null);setError(null);setCodeError(null);setBusy(false);setGiftAction(null);if (GIFT_LIVE&&owner) load(); return()=>{loadGeneration.current+=1}; }, [load,owner]);
  const referralCode = auth.status === "ready" ? referralCodeFor(auth.user.uid) : null;
  useRegisterReferralCode(auth.status === "ready" ? auth.user.uid : null, auth.status === "ready" ? auth.claims.role : null);
  const invite = referralSubtitle(referralCode);
  const friendRow = <PanelRow key="friend" testID="share-autodeck" object="club" title="Share AutoDeck" sub={invite !== "Share AutoDeck" ? invite : "Send the app to a friend"} word="Share" onPress={() => void Share.share({ message: referralShareMessage(referralCode) }).catch(() => undefined)} />;
  const header = <ObjectHeader object="gift" title="Gifts and offers" sub="Give someone a clean car" />;
  const [allGifts, setAllGifts] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  if (!GIFT_LIVE) return <Screen header={header}><OffersNow /><Panel>{friendRow}</Panel></Screen>;

  const offer=offers.find(o=>o.serviceId===selectedId)??(offers.length?null:legacyOffer);
  async function buy() {
    if(!offer||busy)return;
    if (!checkoutSupported && !NATIVE_GIFT_PAYMENT_ENABLED) { setInfo("Buying a gift is not available in this app build yet. Use app.autodeck.in."); return; }
    if (buyBusy.current) return; // double-tap: one in-flight purchase; the server slot is the second line
    buyBusy.current = true;
    const buyOwner=owner;const buyEpoch=ownerEpoch.current;
    setGiftAction("buy");setBusy(true); setError(null); setInfo(null); setCard(null);
    try {
      const g = await startGiftPurchase(offer.serviceId);if((ownerRef.current!==buyOwner||ownerEpoch.current!==buyEpoch||!mounted.current))return;
      if(offer.serviceId&&g.serviceId!==offer.serviceId){setError("The selected gift service was not confirmed. Refresh before paying.");load();return;}
      if(g.amountPaise!==offer.amountPaise){setInfo("The service price changed. Review the updated price before paying.");load();return;}
      const link = checkoutSupported ? null : await requestGiftPaymentLink(g.paymentId);if((ownerRef.current!==buyOwner||ownerEpoch.current!==buyEpoch||!mounted.current))return;
      if (link && !link.paymentUrl) { setInfo("Your earlier payment is being checked. Contact the studio before trying again."); load(); return; }
      const r = await payOnline({ paymentId: g.paymentId, paymentUrl: link?.paymentUrl ?? null, name: "AutoDeck Studio", description: `Gift: ${g.serviceName??offer.serviceName??"Foam wash"}` });
      if((ownerRef.current!==buyOwner||ownerEpoch.current!==buyEpoch||!mounted.current))return;
      if (r === "dismissed") { setInfo("The payment was not completed. Tap the button to try again."); return; }
      if (r === "failed") { setError("The payment did not go through. Please try again."); return; }
      if (r !== "paid") {
        setInfo(r === "pending" ? "Payment is still being confirmed. Check Gifts you bought before trying again." : "This payment was returned or partly returned. No gift code is available from this payment. Contact the studio.");
        load(); return;
      }
      setSelectedId(""); // paid: nothing stays picked and the pay bar goes; the code card stays
      try { const c = await fetchGiftCode(g.giftId); if ((ownerRef.current===buyOwner&&ownerEpoch.current===buyEpoch&&mounted.current)&&c.expiresAt) setCard({ code: c.code, expiresAt: c.expiresAt,serviceName:c.serviceName }); }
      catch { if((ownerRef.current!==buyOwner||ownerEpoch.current!==buyEpoch||!mounted.current))return;setInfo("Payment received. Your gift is under Gifts you bought. Tap it to see the code."); }
      if((ownerRef.current===buyOwner&&ownerEpoch.current===buyEpoch&&mounted.current))load();
    } catch (e) {if((ownerRef.current!==buyOwner||ownerEpoch.current!==buyEpoch||!mounted.current))return;setError(msg(e, "Could not start the payment. Please try again.")); }
    finally { buyBusy.current = false;if((ownerRef.current===buyOwner&&ownerEpoch.current===buyEpoch&&mounted.current)){setBusy(false);setGiftAction(null);} }
  }
  async function open(g: GiftView) {
    if(busy)return;
    const openOwner=owner;const openEpoch=ownerEpoch.current;
    setGiftAction("open");setBusy(true); setError(null); setInfo(null);
    try { const c = await fetchGiftCode(g.id); if ((ownerRef.current===openOwner&&ownerEpoch.current===openEpoch&&mounted.current)&&c.expiresAt) setCard({ code: c.code, expiresAt: c.expiresAt,serviceName:c.serviceName }); }
    catch (e) {if((ownerRef.current===openOwner&&ownerEpoch.current===openEpoch&&mounted.current))setError(msg(e, "Could not open this gift.")); }
    finally {if((ownerRef.current===openOwner&&ownerEpoch.current===openEpoch&&mounted.current)){setBusy(false);setGiftAction(null);} }
  }
  async function redeem() {
    if(busy)return;
    const c = normaliseGiftCode(code);
    if (!c) { setCodeError(giftCodeProblem(code)); return; }
    setGiftAction("redeem");setBusy(true); setError(null); setCodeError(null); setInfo(null);
    const claimOwner=owner;const claimEpoch=ownerEpoch.current;
    try { const g = await claimGift(c);if((ownerRef.current!==claimOwner||ownerEpoch.current!==claimEpoch||!mounted.current))return;setClaimed(g); setPendingGiftCode(c,g.serviceId); clearGiftLinkCode(); setCode("");setInfo("Gift added");load(); }
    catch (e) {if((ownerRef.current===claimOwner&&ownerEpoch.current===claimEpoch&&mounted.current))setCodeError(msg(e, "That code did not work. Check it and try again.")); }
    finally {if((ownerRef.current===claimOwner&&ownerEpoch.current===claimEpoch&&mounted.current)){setBusy(false);setGiftAction(null);} }
  }
  const now = Date.now();
  if(!visible)return <Screen header={header}><T role="caption" tone="secondary">Loading gifts</T></Screen>;
  // The studio may offer many services as gifts: the first few, then the rest on request.
  const listed = allGifts ? offers : offers.slice(0, 5);
  const writing = codeOpen || code !== "";
  const canPay = checkoutSupported || NATIVE_GIFT_PAYMENT_ENABLED;
  const buying = busy && giftAction === "buy";
  return (
    <Screen header={header} bottomClearance={offer ? DOCK_ROOM + 44 : 96}
      dock={offer ? <Dock testID="gift-dock" price={rupees(offer.amountPaise)} sub={`${offer.serviceName ?? "Foam wash"}, any car`}
        note={canPay ? <GiftRestrictions days={GIFT_VALID_DAYS} /> : <T role="caption" tone="secondary">Buying a gift works in the browser at app.autodeck.in.</T>}
        {...(offers.length ? { other: { label: "Cancel", onPress: () => setSelectedId(""), disabled: busy } } : {})}
        main={{ label: "Pay", onPress: () => void buy(), busy: buying, disabled: busy || !canPay }} /> : null}>
      {card ? <GiftCard code={card.code} expiresAt={card.expiresAt} buyerName={buyerName} serviceName={card.serviceName} /> : null}
      {info ? <T role="caption" tone="secondary">{info}</T> : null}
      {error ? <Notice title="Not done" body={error} /> : null}
      {claimed?.expiresAt ? (
        <Notice title="Your gift is ready" body={`${claimed.serviceName??"Foam wash"}. Any car, one use. ${giftValidityLine(claimed.expiresAt, now)}`} action={<Button label="Book your service" onPress={() => router.push((claimed.serviceId?`/(tabs)/book/${encodeURIComponent(claimed.serviceId)}`:GIFT_SERVICE_ROUTE) as never)} />} />
      ) : null}
      <OffersNow />
      {loadFailed ? <Notice title="Could not load gifts" body="Check your connection and try again." action={<Button kind="quiet" label="Retry" onPress={load} />} /> : null}
      {loading ? <T role="caption" tone="secondary">Loading gifts</T> : null}
      {listed.length ? <Section name="Send a gift" side={offers.length > listed.length ? <MoreLine label="See all" spoken="Every gift" onPress={() => setAllGifts(true)} /> : null}>
        <Panel testID="gift-services">{listed.map((o) => { const on = o.serviceId === selectedId; return <PanelRow key={o.serviceId} object={giftObject(o.serviceName ?? "")} title={o.serviceName ?? "Foam wash"} word={on ? "Picked" : rupees(o.amountPaise)} label={`Gift ${o.serviceName}, ${rupees(o.amountPaise)}`} onPress={() => { if (!busy) setSelectedId(on ? "" : o.serviceId!); }} />; })}</Panel>
      </Section> : null}
      <Panel>
        <PanelRow testID="gift-code-row" object="gift" title="I have a gift code" sub="Add it, then book" {...(writing ? {} : { word: "Enter", onPress: () => setCodeOpen(true) })} />
        {friendRow}
      </Panel>
      {writing ? <View style={{ gap: 10 }}>
        <Field label="Gift code" value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="GW-XXXX-XXXX" maxLength={14} {...(codeError ? { error: codeError } : {})} />
        <Button label="Use this code" style={{ alignSelf: "flex-end" }} busy={busy&&giftAction==="redeem"} onPress={() => void redeem()} disabled={busy || code.trim() === ""} />
      </View> : null}
      {gifts.length > 0 ? (
        <Section name="Gifts you sent">
          <Panel testID="gifts-sent">
            {gifts.map((g) => {
              const left = g.expiresAt ? giftDaysLeft(g.expiresAt, now) : 0, unused = g.state === "unused";
              const detail = unused && g.expiresAt ? `Not used yet, ${left} ${left === 1 ? "day" : "days"} left` : GIFT_STATE_LABEL[g.state];
              return <PanelRow key={g.id} object="gift" title={`${g.serviceName??"Gift"} ending ${g.tail}`} sub={detail} {...(unused ? { word: "Code", onPress: () => void open(g) } : {})} />;
            })}
          </Panel>
          <GiftHelp {...(gifts.length === 1 && gifts[0] ? { tail: gifts[0].tail } : {})} />
        </Section>
      ) : null}
    </Screen>
  );
}

const giftObject = (name: string) => (/wash/i.test(name) ? "wash" : /coat|ceramic|glass/i.test(name) ? "ceramic" : "surface");
