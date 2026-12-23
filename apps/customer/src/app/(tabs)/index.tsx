import {useSharedVisit} from '../../hooks/useSharedVisit';
import {visitProgress} from '@autodeck/core';
import{useCataloguePublication}from'../../hooks/useCataloguePublication';
import {useForegroundRefresh,useContentClock} from '../../hooks/useForegroundRefresh';
import {withReadDeadline} from '../../lib/foreground-refresh';
import { invoiceHref } from "../../lib/invoice-display";
import {homeServiceTarget,homeCategoryTarget} from "../../lib/home-service-navigation";
import { RateCard } from "../../ui/RateCard";
import { listOwnerKey } from "../../lib/owner-key";
import { rateCandidate } from "../../lib/rate-card";
import { liveTrackTarget, sinceLabel } from "../../lib/bookings-view";
import { LIVE_PROGRESS } from "../../lib/garage-live";
import { buildDrawerItems } from "../../lib/drawer-items";
import { referralCodeFor, referralShareMessage, referralSubtitle } from "../../lib/referral";
import { useRegisterReferralCode } from "../../lib/referral-register";
import { useVehiclePrices, servicePriceText } from "../../lib/vehicle-size";
// Home: vehicle-first, one lead state (spec §6.2). What leads is decided by
// projectCustomerHome from the customer's own records - never invented here.
import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, Share, View } from "react-native";
import { STUDIO_INFO,formatHours, WHATSAPP_CHANNEL_URL, INSTAGRAM_URL, INSTAGRAM_HANDLE } from "../../lib/studio-info";
import { openStatus } from "../../lib/open-status";
import { carNeed } from "../../lib/home-needs";
import { getOffers, offerToCampaign } from "../../lib/offer-service";
import type { OfferView } from "@autodeck/core";
import { getStudioInfo } from "../../lib/booking-service";
import { listenToJobsForVehicle } from "../../lib/job-service";
import { normalizeSegment, FIRST_STUDIO_ID, JOB_STATUS_LABEL, IN_STUDIO_LABEL } from "@autodeck/core";
import { useRouter } from "expo-router";
import { greetingFor, type CustomerHomeModel } from "@autodeck/core";
import { FadeUp, Icon, Logo, useExperienceTheme } from "@autodeck/ui/native";
import { space } from "@autodeck/ui/theme";
import { formatDateShort } from "@autodeck/ui";
import { lastFinishedJob } from "../../lib/care-due";
import { useAuth } from "../../hooks/useAuth";
import { useCustomerHome } from "../../hooks/useCustomerHome";
import { sceneImagery, serviceImagery } from "../../lib/imagery";
import { listenToMyNotifications } from "../../lib/notification-service";
import { listenToVehiclePapers, daysUntil, type MyPaper } from "../../lib/paper-service";
import { listenToVehicleWarranties } from "../../lib/warranty-service";
import type { Service, Booking } from "@autodeck/core";
import { lastCompletedService } from "../../lib/booking-sections";
import { getServiceCatalogue} from "../../lib/catalogue-service";
import { getStories, groupStories, type StoryGroup } from "../../lib/story-service";
import { homeStoryGroups, seenKeyOf } from "../../lib/story-groups";
import { HomeView } from "../../ui/HomeView";
import { useLang } from "../../lib/i18n";
import { careRings, homeHeadline, bookLabel } from "../../lib/home-care";
import { getServiceReviews, type ServiceReviews } from "../../lib/review-service";
import { membershipCoversWashService } from "../../lib/membership-wash";
import { getCarListings } from "../../lib/carsale-service";
import { homeCars } from "../../lib/cars-home";
import type { CarListingView } from "@autodeck/core";
import { StoryCircles } from "../../ui/StoryCircles";
import { StoryViewer } from "../../ui/StoryViewer";
import { HeroImage, Button, Chip, Kicker, Notice, Pane, Plate, Row, Screen, Skeleton, T, rupees } from "../../ui/kit";

const HERO_COPY: Record<CustomerHomeModel["heroState"], { kicker: string; line: string }> = {
  empty: { kicker: "Welcome", line: "Add your car to book care, track visits and keep its papers in one place." },
  idle: { kicker: "All good", line: "Nothing needs you right now." },
  booked: { kicker: "Booked", line: "Your next visit is set." },
  inService: { kicker: IN_STUDIO_LABEL, line: "Your car is being looked after." },
  awaitingApproval: { kicker: "Your call", line: "The studio found extra work and needs your OK." },
  paymentDue: { kicker: "All good", line: "Nothing needs you right now." }, // unreachable: Home no longer ranks bills
  ready: { kicker: "Ready", line: "Your car is ready for pickup." },
};

// One name per job state, shared with Studio and Admin.
const JOB_STAGE: Record<string, string> = JOB_STATUS_LABEL;

const STAGES = ["PENDING_VEHICLE", "VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED"] as const;
const STAGE_SHORT = ["Booked", "Car is here", "Working on it", "Final check", "Ready", "Handed over"];

function StatusRail({ status }: { status: string }) {
  const { colors } = useExperienceTheme();
  if (status === "STANDBY") return <T role="body" tone="tertiary">Arrived - standby. Waiting for a bay, no time reserved.</T>;
  const at = Math.max(0, STAGES.indexOf(status as (typeof STAGES)[number]));
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {STAGES.map((st, i) => (
          <View key={st} style={{ flex: i === STAGES.length - 1 ? 0 : 1, flexDirection: "row", alignItems: "center" }}>
            <View style={{ width: i === at ? 16 : 10, height: i === at ? 16 : 10, borderRadius: 8, backgroundColor: i <= at ? colors.accent : "transparent", borderWidth: 1, borderColor: i <= at ? colors.accent : colors.borderSubtle }} />
            {i < STAGES.length - 1 ? <View style={{ flex: 1, height: 2, backgroundColor: i < at ? colors.accent : colors.borderSubtle }} /> : null}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {STAGE_SHORT.map((l, i) => (
          <T key={l} role="caption" tone={i === at ? "accent" : "tertiary"} style={{ fontSize: 12 }}>{l}</T>
        ))}
      </View>
    </View>
  );
}

const EMPTY_HOME_CATALOGUE:Service[]=[];
export default function HomeScreen() {
  const auth = useAuth();
  const router = useRouter();
  const { colors } = useExperienceTheme();
  const ready = auth.status === "ready";
  const { t } = useLang();
  const ownerKey = ready ? listOwnerKey(auth) : null;
  const owner = ready ? `${auth.claims.tenantId}:${auth.user.uid}:${ownerKey?.key ?? ""}` : null;
  const myCode = ready ? referralCodeFor(auth.user.uid) : null;
  useRegisterReferralCode(auth.status === "ready" ? auth.user.uid : null, auth.status === "ready" ? auth.claims.role : null);
  const home = useCustomerHome(ownerKey ? ownerKey.key : null, ready ? auth.claims.tenantId : null, ready ? auth.user.displayName : null);
  const sharedVisit=useSharedVisit(home.model?.liveJob);
  const sharedProgress=sharedVisit?.data?.status==='grouped'?visitProgress(sharedVisit.data):null;
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState<StoryGroup | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [retryTick,setRetryTick]=useState(0);
  const [catalogueTick,setCatalogueTick]=useState(0);
  const [catalogueSource,setCatalogueSource]=useState<{owner:string|null;rows:Service[];failed:boolean}>({owner:null,rows:[],failed:false});
  const [publicSource,setPublicSource]=useState<{owner:string|null;stories:Awaited<ReturnType<typeof getStories>>;offers:OfferView[];cars:CarListingView[]|null;info:Awaited<ReturnType<typeof getStudioInfo>>|null;failed:string[];lastSuccess:number|null}>({owner:null,stories:[],offers:[],cars:null,info:null,failed:[],lastSuccess:null});
  const usable=publicSource.owner===owner;
  const catalogue=catalogueSource.owner===owner?catalogueSource.rows:EMPTY_HOME_CATALOGUE;
  const offers=usable?publicSource.offers:[];
  const stories=usable?publicSource.stories:[];
  const carListings=usable?publicSource.cars:null;
  const liveInfo=usable?publicSource.info:null;
  const catalogueFailed=catalogueSource.owner===owner&&catalogueSource.failed;
  const now=useContentClock(owner,[...offers.flatMap(o=>[o.startsAt,o.endsAt]),...stories.map(s=>s.expiresAt)]);
  const groups=homeStoryGroups(stories,now);
  const playableGroups=groups.filter(g=>g.items.length>0);
  const past=home.bookings??[];
  const pricingVehicle = {category:normalizeSegment(home.model?.activeVehicle?.category)};
  const vehiclePrices = useVehiclePrices(catalogue, pricingVehicle.category);
  const publicFocusOwner=useRef<string|null>(null);
  // Publication invalidates catalogue only. Do not restart four unrelated
  // discovery requests (or discard their pending results) on initial version delivery.
  useCataloguePublication(()=>setCatalogueTick(n=>n+1));
  useForegroundRefresh(()=>{if(publicFocusOwner.current!==owner){publicFocusOwner.current=owner;return;}setRetryTick(n=>n+1)},owner);
  useEffect(()=>{setOpen(null);setSeen(new Set())},[owner]);
  useEffect(()=>{
    if(!ready||!owner)return;
    let active=true;
    void withReadDeadline(()=>getServiceCatalogue(undefined,{fresh:true})).then(rows=>{
      if(active)setCatalogueSource({owner,rows,failed:false});
    }).catch(()=>{
      if(active)setCatalogueSource(previous=>({owner,rows:previous.owner===owner?previous.rows:[],failed:true}));
    });
    return()=>{active=false};
  },[owner,retryTick,catalogueTick]);
  useEffect(()=>{
    if(!ready||!owner)return;
    let active=true;
    const tasks=[['stories',()=>getStories({throwOnError:true})],['offers',()=>getOffers({throwOnError:true})],['cars',()=>getCarListings(false)],['info',()=>getStudioInfo(FIRST_STUDIO_ID)]] as const;
    let pending=tasks.length;
    const failed=new Set<string>();
    // Render each public section as soon as its own read settles. A slower car
    // listing must not hold back studio hours, stories, or offers.
    const settle=(key:typeof tasks[number][0],ok:boolean,value?:unknown)=>{
      if(!active)return;
      pending-=1;
      if(!ok)failed.add(key);
      const allSucceeded=pending===0&&failed.size===0;
      setPublicSource(previous=>{
        const next=previous.owner===owner?{...previous}:{owner,stories:[],offers:[],cars:null,info:null,failed:[],lastSuccess:null} as typeof previous;
        next.failed=next.failed.filter(source=>source!==key);
        if(ok)Object.assign(next,{[key]:value});
        else{
          next.failed.push(key);
          if(key==='stories'||key==='offers')Object.assign(next,{[key]:[]});
        }
        if(allSucceeded)next.lastSuccess=Date.now();
        return next;
      });
    };
    tasks.forEach(([key,read])=>{
      void withReadDeadline<unknown>(read).then(value=>settle(key,true,value),()=>settle(key,false));
    });
    return()=>{active=false};
  },[owner,retryTick]);

  useEffect(() => {
    setUnread(0);if (!ready) return;let alive=true;
    const stop=listenToMyNotifications(auth.claims.tenantId, auth.user.uid, (n) => {if(alive)setUnread(n.filter((x) => x.readAt === null).length)}, () => undefined);return()=>{alive=false;stop()};
  }, [owner]);

  const carId = ready ? home.model?.activeVehicle?.id ?? null : null;
  const [carJobsSource, setCarJobsSource] = useState<{scope:string;rows:Array<{ serviceId: string; serviceName?: string; status: string; createdAt: string; sealedAt?: string | null }>}>({scope:"",rows:[]});
  const carScope=`${owner}:${carId}`;
  const carJobs=carJobsSource.scope===carScope?carJobsSource.rows:[];
  useEffect(() => {
    setCarJobsSource({scope:carScope,rows:[]});
    if (!ready || !auth.customerDocId || !carId) return;
    let alive=true;const stop=listenToJobsForVehicle(carId, auth.claims.tenantId, auth.customerDocId, (v)=>{if(alive)setCarJobsSource({scope:carScope,rows:v as never})}, () => undefined);return()=>{alive=false;stop()};
  }, [owner, carId]);
  const [paperSource,setPaperSource]=useState<{scope:string;rows:MyPaper[]}>({scope:"",rows:[]});
  const papers=paperSource.scope===carScope?paperSource.rows:[];
  const [warrantySource,setWarrantySource]=useState<{scope:string;rows:Array<{warrantyLabel:string;endDate:string|null;revokedAt:string|null}>}>({scope:"",rows:[]});
  const warranties=warrantySource.scope===carScope?warrantySource.rows:[];
  useEffect(() => {
    setPaperSource({scope:carScope,rows:[]});
    if (!ready || !auth.customerDocId || !carId) return;
    let alive=true;const stop=listenToVehiclePapers(carId, auth.claims.tenantId, auth.customerDocId, (v)=>{if(alive)setPaperSource({scope:carScope,rows:v as never})}, () => undefined);return()=>{alive=false;stop()};
  }, [owner, carId]);
  useEffect(() => {
    setWarrantySource({scope:carScope,rows:[]});
    if (!ready || !auth.customerDocId || !carId) return;
    let alive=true;const stop=listenToVehicleWarranties(carId, auth.claims.tenantId, auth.customerDocId, (v)=>{if(alive)setWarrantySource({scope:carScope,rows:v as never})}, () => undefined);return()=>{alive=false;stop()};
  }, [owner, carId]);

  const need = carNeed(carJobs, Object.fromEntries(catalogue.map((x) => [x.id, { id: x.id, name: x.name, category: x.category }])));
  // The black button books what the car is due for, else the first wash.
  const bookService = (need ? catalogue.find((x) => x.id === need.serviceId) : undefined) ?? catalogue.find((x) => x.category === "washing" && !x.priceOnRequest);
  const [reviewSource, setReviewSource] = useState<{ id: string; data: ServiceReviews } | null>(null);
  useEffect(() => {
    if (!ready || !bookService) return;
    let alive = true;
    void getServiceReviews(bookService.id).then((data) => { if (alive) setReviewSource({ id: bookService.id, data }); }, () => undefined);
    return () => { alive = false; };
  }, [owner, bookService?.id]);
  if (!ready || !home.model) {
    return (
      <Screen>
        <Skeleton height={28} width="55%" />
        <Skeleton height={64} />
        <Skeleton height={120} />
        <Skeleton height={56} />
        <Skeleton height={56} />
        <Skeleton height={56} />
      </Screen>
    );
  }
  const m = home.model;
  const copy = HERO_COPY[m.heroState];
  const car = m.activeVehicle;
  const KIND: Record<string, string> = { insurance: "Insurance", fasttag: "FASTag", puc: "PUC", rc: "RC", extended_warranty: "Extended warranty" };
  const reminders: Array<{ title: string; detail: string; chip: string; danger: boolean }> = [];
  for (const p of papers) {
    const left = daysUntil(p.expiresOn);
    const name = KIND[p.kind.toLowerCase()] ?? "Document";
    if (left !== null && left < 0) reminders.push({ title: name, detail: "Expired. Upload the renewed copy.", chip: "Expired", danger: true });
    else if (left !== null && left <= 30) reminders.push({ title: name, detail: `Expires ${formatDateShort(p.expiresOn as string)}`, chip: `${left} day${left === 1 ? "" : "s"}`, danger: false });
  }
  for (const w of warranties) {
    const left = daysUntil(w.endDate);
    if (!w.revokedAt && left !== null && left >= 0 && left <= 60) reminders.push({ title: w.warrantyLabel, detail: `Ends ${formatDateShort(w.endDate as string)}`, chip: `${left} days`, danger: false });
  }

  const act = () => {
    const a = m.primaryAction;
    switch (a.kind) {
      case "addVehicle":
        return router.push("/(tabs)/garage/add");
      case "book":
        return router.navigate("/(tabs)/catalogue");
      case "payVisit":
        return router.push({ pathname: "/(tabs)/bookings/[id]", params: { id: a.targetId ?? "", returnTo: "home" } });
      case "payInvoice":
        return a.targetId ? router.push(invoiceHref(a.targetId)) : router.navigate("/(tabs)/bookings");
      case "viewBooking":
      case "followVisit":
        return router.push(`/(tabs)/bookings/${a.targetId}`);
      case "reviewApproval":
        return router.push(`/(tabs)/approvals/${a.targetId}`);
      case "reviewProtection":
        return car ? router.push(`/(tabs)/garage/${car.id}`) : undefined;
    }
  };

  const liveId = liveTrackTarget(m.liveJob, null);
  const nextId = liveTrackTarget(null, m.upcomingBooking?.id);
  const live = m.pendingApproval
    ? { kicker: "Needs your OK", title: m.pendingApproval.serviceName, detail: m.pendingApproval.reason, onPress: () => router.push({ pathname: "/(tabs)/approvals/[id]", params: { id: m.pendingApproval!.id, returnTo: "home" } }) }
    : m.dueInvoice
      ? { kicker: "Payment due", title: "View your bill", detail: "Review the issued bill", onPress: () => router.push({ ...invoiceHref(m.dueInvoice!.id), params: { invoiceId: m.dueInvoice!.id, returnTo: "home" } }) }
    : m.liveJob
      ? { kicker: "Live now", title: m.liveJob.visitId?(sharedProgress?.headline??(sharedVisit?.error?"Visit unavailable":"Checking visit…")):JOB_STAGE[m.liveJob.status] ?? "In the studio", detail: sharedProgress?.line??sinceLabel(m.liveJob.scheduledAt), ready: !m.liveJob.visitId&&m.liveJob.estimatedEndAt && new Date(m.liveJob.estimatedEndAt).getTime() > Date.now() ? new Date(m.liveJob.estimatedEndAt).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" }) : null, onPress: () => router.push(liveId ? { pathname: "/(tabs)/bookings/[id]", params: { id: liveId, returnTo: "home" } } : "/(tabs)/bookings") }
      : m.toPay
        ? { kicker: "Still to pay", title: `${rupees(m.toPay.duePaise)} to pay`, detail: "Pay at the studio", onPress: () => router.push({ pathname: "/(tabs)/bookings/[id]", params: { id: m.toPay!.targetId, returnTo: "home" } }) }
      : m.upcomingBooking
        ? { kicker: "Next visit", title: `${formatDateShort(m.upcomingBooking.scheduledDate)} \u00b7 ${m.upcomingBooking.scheduledTime}`, detail: m.upcomingBooking.status === "PENDING" ? "Waiting for the studio to confirm" : "Confirmed", onPress: () => router.push(nextId ? { pathname: "/(tabs)/bookings/[id]", params: { id: nextId, returnTo: "home" } } : "/(tabs)/bookings") }
        : { kicker: copy.kicker, title: m.primaryAction.label, detail: copy.line, onPress: act, idle: true };
  const selectedPast=past.filter(b=>b.vehicleId===carId);
  const rateB = rateCandidate(selectedPast);
  const vehicles = ([m.activeVehicle, ...m.otherVehicles].filter(Boolean) as NonNullable<typeof m.activeVehicle>[]).sort((a,b)=>a.id.localeCompare(b.id));

  return (
    <Screen bottomClearance={80}>
      <HomeView
        greeting={greetingFor(new Date(), m.customer.firstName).replace(/^Good \w+/, t)}
        initial={(m.customer.firstName ?? auth.user.displayName ?? "A").trim().charAt(0).toUpperCase() || "A"}
        progress={m.liveJob ? m.liveJob.visitId?sharedProgress?LIVE_PROGRESS[sharedProgress.status]??10:null:LIVE_PROGRESS[m.liveJob.status]??10 : null}
        membership={m.membership && m.membership.status === "active" ? { title: `${Math.max(0, m.membership.washesTotal - m.membership.washesUsed)} washes`, detail: `left${m.membership.endDate ? `, until ${formatDateShort(m.membership.endDate)}` : ""}` } : null}
        studio={{ address: STUDIO_INFO.address.replace(", Gujarat", ""), hours: liveInfo?.operatingHours?.length?formatHours(liveInfo.operatingHours):"Opening hours unavailable", openText: openStatus(liveInfo?.operatingHours, liveInfo?.holidays,new Date(now),liveInfo?.timezone)?.text ?? null, open: openStatus(liveInfo?.operatingHours, liveInfo?.holidays,new Date(now),liveInfo?.timezone)?.open }}
        campaign={offerToCampaign(offers, (h) => router.push(h as never),now)}
        need={need ? { title: need.title, detail: need.detail, onPress: () => router.push(`/(tabs)/book/${need.serviceId}`) } : null}
        headline={homeHeadline({ model: car ? car.model : null, eventKicker: live.idle ? null : live.kicker, needTitle: need?.title ?? null }, t)}
        book={bookService ? { label: bookLabel(bookService.name, bookService.category, servicePriceText(bookService, pricingVehicle.category, vehiclePrices)), onPress: () => router.push(`/(tabs)/book/${bookService.id}`) } : null}
        care={careRings(carJobs, Object.fromEntries(catalogue.map((x) => [x.id, { id: x.id, name: x.name, category: x.category }])), warranties)}
        club={m.membership && m.membership.status === "active" ? { left: Math.max(0, m.membership.washesTotal - m.membership.washesUsed), total: m.membership.washesTotal, tier: m.membership.tier.charAt(0).toUpperCase() + m.membership.tier.slice(1), detail: [m.membership.pickupsTotal ? `${Math.max(0, m.membership.pickupsTotal - (m.membership.pickupsUsed ?? 0))} free pickup${m.membership.pickupsTotal - (m.membership.pickupsUsed ?? 0) === 1 ? "" : "s"}` : null, m.membership.endDate ? `until ${formatDateShort(m.membership.endDate)}` : null].filter(Boolean).join(" \u00b7 ") } : null}
        onUseWash={(() => { const mm = m.membership; const svc = mm && mm.status === "active" && mm.washesTotal > mm.washesUsed ? catalogue.find((x) => x.category === "washing" && membershipCoversWashService(x, mm)) : undefined; return svc ? () => router.push(`/(tabs)/book/${svc.id}`) : undefined; })()}
        stories={(gutter) => <StoryCircles groups={groups} seen={seen} gutter={gutter} onOpen={(g) => { setOpen(g); setSeen(new Set([...seen, seenKeyOf(g)])); }} />}
        reviews={reviewSource && reviewSource.id === bookService?.id && reviewSource.data.recent.some((x) => x.comment.trim()) ? { ...reviewSource.data, recent: reviewSource.data.recent.filter((x) => x.comment.trim()) } : null}
        onGift={() => router.navigate("/(tabs)/gifts")}
        social={[
          ...(WHATSAPP_CHANNEL_URL ? [{ key: "wac", title: "WhatsApp", sub: "Our channel", icon: "channel" as const, onPress: () => void Linking.openURL(WHATSAPP_CHANNEL_URL) }] : []),
          ...(INSTAGRAM_URL ? [{ key: "ig", title: "Instagram", sub: `@${INSTAGRAM_HANDLE}`, icon: "instagram" as const, onPress: () => void Linking.openURL(INSTAGRAM_URL) }] : []),
        ]}
        quick={[
          ...(STUDIO_INFO.phone ? [{ key: "call", label: "Call", icon: "call" as const, onPress: () => void Linking.openURL(`tel:${STUDIO_INFO.phone}`) }] : []),
          ...(STUDIO_INFO.whatsapp ? [{ key: "wa", label: "WhatsApp", icon: "whatsapp" as const, onPress: () => void Linking.openURL(`https://wa.me/${STUDIO_INFO.whatsapp}`) }] : []),
          ...(STUDIO_INFO.mapsUrl ? [{ key: "map", label: "Directions", icon: "directions" as const, onPress: () => void Linking.openURL(STUDIO_INFO.mapsUrl) }] : []),
        ]}
        onAvatar={() => router.navigate("/(tabs)/profile")}
        displayName={(m.customer.firstName ?? auth.user.displayName ?? "AutoDeck").trim()}
        carsList={homeCars(carListings)}
        onOpenCar={(id) => router.push({pathname: "/(tabs)/cars/[id]", params: {id, returnTo: "home"}})}
        onBuyCar={() => router.navigate("/(tabs)/cars")}
        onSellCar={() => router.navigate({pathname: "/(tabs)/cars/sell", params: {returnTo: "home"}})}
        drawer={buildDrawerItems((path) => router.push(path as never), myCode)}
        onBook={() => router.navigate("/(tabs)/catalogue")}
        onStudio={() => router.navigate("/(tabs)/studio")}
        onMembership={() => router.push({ pathname: "/(tabs)/membership", params: { returnTo: "home" } })}
        onVisits={() => router.navigate("/(tabs)/bookings")}
        onShare={() => void Share.share({ message: referralShareMessage(myCode) }).catch(() => undefined)}
        unread={unread}
        cars={(() => { const last = lastFinishedJob(carJobs); const name = last ? last.serviceName ?? catalogue.find((x) => x.id === last.serviceId)?.name ?? null : null; const story = last && name ? `Last visit: ${name}${last.sealedAt ? ` \u00b7 ${formatDateShort(last.sealedAt)}` : ""}` : null; return vehicles.map((v) => ({ id: v.id, title: `${v.make} ${v.model}`, plate: v.registrationNumber, vehicle: { photoUrl: v.photoUrl, category: v.category, updatedAt: v.updatedAt }, category: v.category ?? null, sub: [v.color, v.category ? (v.category === "suv" ? "SUV" : v.category.charAt(0).toUpperCase() + v.category.slice(1)) : null, v.year ? String(v.year) : null].filter(Boolean).join(" \u00b7 ") || null, hasPhoto: !!v.photoUrl, story: v.id === m.activeVehicle?.id ? story : null })); })()}
        services={catalogue.map((s) => ({ id: s.id, category: s.category, name: s.name, price: servicePriceText(s, pricingVehicle.category, vehiclePrices) ?? "", brand: s.brand ?? null }))}
        reminders={reminders}
        live={live}
        rebook={(() => { const b = lastCompletedService(selectedPast); const sv = b ? catalogue.find((x) => x.id === b.serviceId) : undefined; return b && sv && !sv.priceOnRequest ? { serviceName: sv.name, onPress: () => router.push(`/(tabs)/book/${sv.id}`) } : null; })()}
        banner={<>{((usable&&publicSource.failed.length)||catalogueFailed)?<Notice title="Some studio details could not refresh" body="Showing the last loaded details where available. Retry to check for updates." action={<Button kind="quiet" icon="refresh" label="Retry" onPress={()=>{home.refresh();setRetryTick(n=>n+1)}} />} />:null}{home.error ? <Notice title="Some details are unavailable" body={home.error} action={<Button kind="quiet" icon="refresh" label="Retry" onPress={()=>{home.refresh();setRetryTick(n=>n+1)}} />} /> : null}{rateB ? <RateCard key={rateB.id} bookingId={rateB.id} serviceName={catalogue.find((x) => x.id === rateB.serviceId)?.name ?? "visit"} /> : null}</>}
        onSearch={() => router.navigate("/(tabs)/catalogue")}
        onBell={() => router.navigate("/(tabs)/notifications")}
        onAllServices={() => router.navigate("/(tabs)/catalogue")}
        onCategory={(category) => router.push(homeCategoryTarget(category) as never)}
        onService={(sv, key) => router.push(homeServiceTarget(sv, key) as never)}
        onCar={(c) => router.push({ pathname: "/(tabs)/garage/[id]", params: { id: c.id, returnTo: "home" } })}
        onAddCar={() => router.push("/(tabs)/garage/add")}
        activeCarId={car?.id}
        onSelectCar={home.selectVehicle}
        onGarage={() => router.navigate("/(tabs)/garage")}
        onReminders={() => (car ? router.push({ pathname: "/(tabs)/garage/[id]", params: { id: car.id, returnTo: "home" } }) : undefined)}
      />
      <StoryViewer
        identityKey={ready ? `${auth.user.uid}:${auth.claims.tenantId}` : null}
        group={open}
        onClose={() => setOpen(null)}
        onNextGroup={() => { const n = open ? playableGroups[playableGroups.findIndex((x) => x.key === open.key) + 1] : undefined; if (n) { setOpen(n); setSeen(new Set([...seen, seenKeyOf(n)])); } else setOpen(null); }}
        onPrevGroup={() => { const n = open ? playableGroups[playableGroups.findIndex((x) => x.key === open.key) - 1] : undefined; if (n) setOpen(n); }}
      />
    </Screen>
  );
}
