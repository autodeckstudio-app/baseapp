import { orderWords } from "../../lib/order-words";
import { areaOf } from "../../lib/services-area";
import {useSharedVisit} from '../../hooks/useSharedVisit';
import {visitProgress} from '@autodeck/core';
import{useCataloguePublication}from'../../hooks/useCataloguePublication';
import {useForegroundRefresh,useContentClock} from '../../hooks/useForegroundRefresh';
import {sameAnswer,withReadDeadline} from '../../lib/foreground-refresh';
import { invoiceHref } from "../../lib/invoice-display";
import {homeCategoryTarget} from "../../lib/home-service-navigation";
import { carCut, useSharedPictures } from "../../ui/car-cut";
import { RateCard } from "../../ui/RateCard";
import { listOwnerKey } from "../../lib/owner-key";
import { rateCandidate } from "../../lib/rate-card";
import { liveTrackTarget, sinceLabel } from "../../lib/bookings-view";
import { readyBy } from "../../lib/garage-live";
import { ClubToday } from "../../ui/ClubToday";
import { useVehiclePrices, servicePriceText } from "../../lib/vehicle-size";
// Home: vehicle-first, one lead state (spec §6.2). What leads is decided by
// projectCustomerHome from the customer's own records - never invented here.
import { useEffect, useRef, useState } from "react";
import { Linking, useWindowDimensions } from "react-native";
import { STUDIO_INFO,formatHours, WHATSAPP_CHANNEL_URL, INSTAGRAM_URL } from "../../lib/studio-info";
import { openStatus } from "../../lib/open-status";
import { carNeed } from "../../lib/home-needs";
import { getOffers, offerToCampaign } from "../../lib/offer-service";
import type { OfferView } from "@autodeck/core";
import { getStudioInfo, todayIST } from "../../lib/booking-service";
import { listenToJobsForVehicle } from "../../lib/job-service";
import { withUsWords } from "../../ui/EveningBefore";
import { carLook, isOutside, needsNewTime, normalizeSegment, FIRST_STUDIO_ID, JOB_STATUS_LABEL } from "@autodeck/core";
import { useRouter } from "expo-router";
import { layout } from "@autodeck/ui/theme";
import { formatDateShort } from "@autodeck/ui";
import { useAuth } from "../../hooks/useAuth";
import { useCustomerHome } from "../../hooks/useCustomerHome";
import { listenToMyNotifications } from "../../lib/notification-service";
import { newestPriceNotice, priceWaiting } from "../../lib/price-waiting";
import { getServiceQuotes, type CustomerQuote } from "../../lib/service-quote";
import { listenToVehiclePapers, daysUntil, type MyPaper } from "../../lib/paper-service";
import { listenToVehicleWarranties } from "../../lib/warranty-service";
import { newWarrantyCard } from "../../lib/protection-plan";
import type { Service, Warranty } from "@autodeck/core";
import { getServiceCatalogue} from "../../lib/catalogue-service";
import { getStories, type StoryGroup } from "../../lib/story-service";
import { homeStoryGroups, seenKeyOf } from "../../lib/story-groups";
import type { HomeLive, HomeReminder, HomeViewProps } from "../../ui/home-view";
import { InstallPrompt } from "../../ui/InstallPrompt";
import { HomeScene, HomeStageScene } from "../../ui/HomeScene";
import { Ghost } from "../../ui/floor";
import { Scene, StageGhost } from "../../ui/stage";
import { PAY_TO_KEEP, dayWords, waitsForPay } from "../../lib/home-stage";
import { waitingStudioQuotes } from "../../lib/waiting-studio-quotes";
import { STORE_RELEASE_ENABLED } from "../../lib/release-gates";
import { useLang } from "../../lib/i18n";
import { careRings, homeHeadline, bookLabel } from "../../lib/home-care";
import { getServiceReviews, type ServiceReviews } from "../../lib/review-service";
import { membershipCoversWashService } from "../../lib/membership-wash";
import { getCarListings } from "../../lib/carsale-service";
import { homeCars } from "../../lib/cars-home";
import type { CarListingView } from "@autodeck/core";
import { StoryCircles } from "../../ui/StoryCircles";
import { StoryViewer } from "../../ui/StoryViewer";
import { Button, Notice, Screen, rupees } from "../../ui/kit";

// One name per job state, shared with Studio and Admin.
const JOB_STAGE: Record<string, string> = JOB_STATUS_LABEL;

const EMPTY_HOME_CATALOGUE:Service[]=[];
export default function HomeScreen() {
  const auth = useAuth();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const ready = auth.status === "ready";
  const { t } = useLang();
  const ownerKey = ready ? listOwnerKey(auth) : null;
  const owner = ready ? `${auth.claims.tenantId}:${auth.user.uid}:${ownerKey?.key ?? ""}` : null;
  const home = useCustomerHome(ownerKey ? ownerKey.key : null, ready ? auth.claims.tenantId : null, ready ? auth.user.displayName : null);
  const sharedVisit=useSharedVisit(home.model?.liveJob);
  const sharedProgress=sharedVisit?.data?.status==='grouped'?visitProgress(sharedVisit.data):null;
  const [unread, setUnread] = useState(0);
  const [priceNotice, setPriceNotice] = useState<string | null>(null);
  const [waitingPrice, setWaitingPrice] = useState<CustomerQuote | null>(null);
  const [open, setOpen] = useState<StoryGroup | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [retryTick,setRetryTick]=useState(0);
  const [catalogueTick,setCatalogueTick]=useState(0);
  const [catalogueSource,setCatalogueSource]=useState<{owner:string|null;rows:Service[];failed:boolean}>({owner:null,rows:[],failed:false});
  const [publicSource,setPublicSource]=useState<{owner:string|null;stories:Awaited<ReturnType<typeof getStories>>;offers:OfferView[];cars:CarListingView[]|null;info:Awaited<ReturnType<typeof getStudioInfo>>|null;failed:string[]}>({owner:null,stories:[],offers:[],cars:null,info:null,failed:[]});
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
  const lastRefresh = useRef<{ owner: string; retry: number } | null>(null);
  useCataloguePublication(()=>setCatalogueTick(n=>n+1));
  useForegroundRefresh(()=>{if(publicFocusOwner.current!==owner){publicFocusOwner.current=owner;return;}setRetryTick(n=>n+1)},owner);
  useEffect(()=>{setOpen(null);setSeen(new Set())},[owner]);
  useEffect(()=>{
    if(!ready||!owner)return;
    let active=true;
    // A publication already cleared the shared catalogue. Only an explicit
    // refresh or new owner needs to invalidate it here.
    const fresh = lastRefresh.current?.owner !== owner || lastRefresh.current?.retry !== retryTick;
    lastRefresh.current = { owner, retry: retryTick };
    void withReadDeadline(()=>getServiceCatalogue(undefined,{fresh})).then(rows=>{
      if(active)setCatalogueSource(previous=>sameAnswer(previous,{owner,rows,failed:false}));
    }).catch(()=>{
      if(active)setCatalogueSource(previous=>({owner,rows:previous.owner===owner?previous.rows:[],failed:true}));
    });
    return()=>{active=false};
  },[owner,retryTick,catalogueTick]);
  useEffect(()=>{
    if(!ready||!owner)return;
    let active=true;
    const tasks=[['stories',()=>getStories({throwOnError:true})],['offers',()=>getOffers({throwOnError:true})],['cars',()=>getCarListings(false)],['info',()=>getStudioInfo(FIRST_STUDIO_ID)]] as const;
    // Render each public section as soon as its own read settles. A slower car
    // listing must not hold back studio hours, stories, or offers.
    const settle=(key:typeof tasks[number][0],ok:boolean,value?:unknown)=>{
      if(!active)return;
      setPublicSource(previous=>{
        const next=previous.owner===owner?{...previous}:{owner,stories:[],offers:[],cars:null,info:null,failed:[]} as typeof previous;
        next.failed=next.failed.filter(source=>source!==key);
        if(ok)Object.assign(next,{[key]:value});
        else{
          next.failed.push(key);
          if(key==='stories'||key==='offers')Object.assign(next,{[key]:[]});
        }
        return sameAnswer(previous,next);
      });
    };
    tasks.forEach(([key,read])=>{
      void withReadDeadline<unknown>(read).then(value=>settle(key,true,value),()=>settle(key,false));
    });
    return()=>{active=false};
  },[owner,retryTick]);

  useEffect(() => {
    setUnread(0);setPriceNotice(null);if (!ready) return;let alive=true;
    const stop=listenToMyNotifications(auth.claims.tenantId, auth.user.uid, (n) => {if(alive){setUnread(n.filter((x) => x.readAt === null).length);setPriceNotice(newestPriceNotice(n,Date.now()))}}, () => undefined);return()=>{alive=false;stop()};
  }, [owner]);

  // Asked again each time Home comes to the front, so an answered price goes away by itself.
  useEffect(() => {
    if (!priceNotice) { setWaitingPrice(null); return; }
    let alive = true;
    getServiceQuotes().then((r) => { if (alive) setWaitingPrice(priceWaiting(r.quotes, Date.now())); }, () => undefined);
    return () => { alive = false; };
  }, [owner, priceNotice, retryTick]);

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
  const [warrantySource,setWarrantySource]=useState<{scope:string;rows:Warranty[]}>({scope:"",rows:[]});
  const warranties=warrantySource.scope===carScope?warrantySource.rows:[];
  useEffect(() => {
    setPaperSource({scope:carScope,rows:[]});
    if (!ready || !auth.customerDocId || !carId) return;
    let alive=true;const stop=listenToVehiclePapers(carId, auth.claims.tenantId, auth.customerDocId, (v)=>{if(alive)setPaperSource({scope:carScope,rows:v as never})}, () => undefined);return()=>{alive=false;stop()};
  }, [owner, carId]);
  useEffect(() => {
    setWarrantySource({scope:carScope,rows:[]});
    if (!ready || !auth.customerDocId || !carId) return;
    let alive=true;const stop=listenToVehicleWarranties(carId, auth.claims.tenantId, auth.customerDocId, (v)=>{if(alive)setWarrantySource({scope:carScope,rows:v})}, () => undefined);return()=>{alive=false;stop()};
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
  useSharedPictures(home.model ? [home.model.activeVehicle, ...home.model.otherVehicles] : []);
  if (!ready || !home.model) {
    return <Screen tab scene={(frame) => <Scene kind="show" gutter={frame.gutter} bar={frame.bar} back={null}><StageGhost /></Scene>}><Ghost height={96} /><Ghost height={120} /><Ghost height={120} /></Screen>;
  }
  const m = home.model;
  const car = m.activeVehicle;
  const KIND: Record<string, string> = { insurance: "Insurance", fasttag: "FASTag", puc: "PUC", rc: "RC", extended_warranty: "Extended warranty" };
  const reminders: HomeReminder[] = [];
  if (waitingPrice) reminders.push({ title: waitingPrice.phase === "offered" ? "Your price is ready" : "You said yes, one step left", detail: catalogue.find((x) => x.id === waitingPrice.scope.serviceId)?.name ?? "The work you asked for", chip: "New", danger: false, open: () => router.navigate("/(tabs)/quotes") });
  const other = m.otherCarWaits;
  if (other) reminders.push({ title: other.waits.for === "yes" ? "We need your yes" : "Pick a time", detail: `${other.vehicle.make} ${other.vehicle.model}`, chip: "New", danger: false,
    open: () => router.push({ pathname: other.waits.for === "yes" ? "/(tabs)/approvals/[id]" : "/(tabs)/bookings/[id]", params: { id: other.waits.targetId, returnTo: "home" } }) });
  const fresh = newWarrantyCard(warranties);
  if (fresh) reminders.push({ title: "Your warranty card is here", detail: fresh.serviceName, chip: "New", danger: false, tab: "protection" });
  for (const p of papers) {
    const left = daysUntil(p.expiresOn);
    const name = KIND[p.kind.toLowerCase()] ?? "Document";
    if (left !== null && left < 0) reminders.push({ title: name, detail: "Expired. Upload the renewed copy.", chip: "Expired", danger: true });
    else if (left !== null && left <= 30) reminders.push({ title: name, detail: `Expires ${formatDateShort(p.expiresOn as string)}`, chip: `${left} day${left === 1 ? "" : "s"}`, danger: false });
  }
  for (const w of warranties) {
    const left = daysUntil(w.endDate);
    if (!w.revokedAt && left !== null && left >= 0 && left <= 60) reminders.push({ title: `${w.serviceName} warranty`, detail: `Ends ${formatDateShort(w.endDate as string)}`, chip: `${left} days`, danger: false, tab: "protection" });
  }

  const liveId = liveTrackTarget(m.liveJob, null);
  const nextId = liveTrackTarget(null, m.upcomingBooking?.id);
  const quoted = waitingStudioQuotes(home.bookings)[0];
  const upcomingOrder = m.upcomingBooking ? orderWords(m.upcomingBooking) : null;
  const live: HomeLive | null = m.pendingApproval
    ? { kicker: "Needs your OK", title: m.pendingApproval.serviceName, detail: m.pendingApproval.reason, onPress: () => router.push({ pathname: "/(tabs)/approvals/[id]", params: { id: m.pendingApproval!.id, returnTo: "home" } }) }
    : quoted
      ? { kicker: "Needs your OK", title: "Your price is ready", detail: "", onPress: () => router.push({ pathname: "/(tabs)/bookings/[id]", params: { id: quoted.id, returnTo: "home" } }) }
    : m.dueInvoice
      ? { kicker: "Payment due", title: "View your bill", detail: "Review the issued bill", onPress: () => router.push({ ...invoiceHref(m.dueInvoice!.id), params: { invoiceId: m.dueInvoice!.id, returnTo: "home" } }) }
    : m.liveJob
      ? { kicker: "Live now", title: m.liveJob.visitId?(sharedProgress?.headline??(sharedVisit?.error?"Visit unavailable":"Checking visit…")):(isOutside(m.liveJob) ? "Drying" : JOB_STAGE[m.liveJob.status]) ?? "In the studio", detail: sharedProgress?.line??sinceLabel(m.liveJob.scheduledAt), ready: m.liveJob.visitId ? null : readyBy(m.liveJob), stays: !!m.liveJob.stay, minutes: m.liveJob.visitId || m.liveJob.stay || !m.liveJob.estimatedEndAt ? null : Math.ceil((Date.parse(m.liveJob.estimatedEndAt) - Date.now()) / 60_000), done: (sharedProgress?.status ?? (m.liveJob.visitId ? null : m.liveJob.status)) === "READY_FOR_DELIVERY", onPress: () => router.push(liveId ? { pathname: "/(tabs)/bookings/[id]", params: { id: liveId, returnTo: "home" } } : "/(tabs)/bookings") }
      : m.toPay
        ? { kicker: "Still to pay", title: `${rupees(m.toPay.duePaise)} to pay`, detail: "Pay at the studio", onPress: () => router.push({ pathname: "/(tabs)/bookings/[id]", params: { id: m.toPay!.targetId, returnTo: "home" } }) }
      : m.upcomingBooking
        ? upcomingOrder ? { kicker: "Your order", title: upcomingOrder.title, detail: upcomingOrder.sub, onPress: () => router.push({ pathname: "/(tabs)/bookings/[id]", params: { id: m.upcomingBooking!.id, returnTo: "home" } }) }
        : needsNewTime(m.upcomingBooking) ? { ...(m.upcomingBooking.checkOf ? { kicker: "Free check", title: "Pick a time", detail: "Nothing to pay" } : { kicker: "Kept for you", title: "Pick a new time", detail: "Your booking waits for you" }), onPress: () => router.push({ pathname: "/(tabs)/bookings/[id]", params: { id: m.upcomingBooking!.id, returnTo: "home" } }) }
        : m.upcomingBooking.droppedOffAt ? { kicker: "With us", ...((w) => ({ title: w.title, detail: w.sub }))(withUsWords(m.upcomingBooking, todayIST())), onPress: () => router.push({ pathname: "/(tabs)/bookings/[id]", params: { id: m.upcomingBooking!.id, returnTo: "home" } }) }
        : { kicker: "Next visit", title: `${formatDateShort(m.upcomingBooking.scheduledDate)}, ${m.upcomingBooking.scheduledTime}`, day: dayWords(m.upcomingBooking.scheduledDate, todayIST()), detail: waitsForPay(m.upcomingBooking) ? PAY_TO_KEEP : m.upcomingBooking.status === "PENDING" ? "Waiting for the studio to confirm" : "Confirmed", onPress: () => router.push(nextId ? { pathname: "/(tabs)/bookings/[id]", params: { id: nextId, returnTo: "home" } } : "/(tabs)/bookings") }
        : null;
  const selectedPast=past.filter(b=>b.vehicleId===carId);
  const rateB = rateCandidate(selectedPast);
  const vehicles = ([m.activeVehicle, ...m.otherVehicles].filter(Boolean) as NonNullable<typeof m.activeVehicle>[]).sort((a,b)=>a.id.localeCompare(b.id));

  const view: HomeViewProps = {
    firstName: ready ? auth.user.displayName?.trim().split(/\s+/)[0] : undefined,
    onHistory: (vehicle) => router.push({ pathname: "/(tabs)/garage/[id]", params: { id: vehicle.id, tab: "history", returnTo: "home" } }),
    studio: { hours: liveInfo?.operatingHours?.length?formatHours(liveInfo.operatingHours):"Opening hours unavailable", openText: openStatus(liveInfo?.operatingHours, liveInfo?.holidays,new Date(now),liveInfo?.timezone)?.text ?? null, open: openStatus(liveInfo?.operatingHours, liveInfo?.holidays,new Date(now),liveInfo?.timezone)?.open },
    campaign: offerToCampaign(offers, (h) => router.push(h as never),now),
    need: !!need,
    headline: homeHeadline({ model: car ? car.model : null, eventKicker: live?.kicker ?? null, needTitle: need?.title ?? null }, t),
    book: bookService ? { label: bookLabel(bookService.name, bookService.category, servicePriceText(bookService, pricingVehicle.category, vehiclePrices)), onPress: () => router.push(`/(tabs)/book/${bookService.id}`) } : null,
    care: careRings(carJobs, Object.fromEntries(catalogue.map((x) => [x.id, { id: x.id, name: x.name, category: x.category }])), warranties),
    club: m.membership && m.membership.status === "active" ? { left: Math.max(0, m.membership.washesTotal - m.membership.washesUsed), total: m.membership.washesTotal, tier: m.membership.tier.charAt(0).toUpperCase() + m.membership.tier.slice(1), detail: [m.membership.pickupsTotal ? `${Math.max(0, m.membership.pickupsTotal - (m.membership.pickupsUsed ?? 0))} free pickup${m.membership.pickupsTotal - (m.membership.pickupsUsed ?? 0) === 1 ? "" : "s"}` : null, m.membership.endDate ? `until ${formatDateShort(m.membership.endDate)}` : null].filter(Boolean).join(" \u00b7 ") } : null,
    onUseWash: (() => { const mm = m.membership; const svc = mm && mm.status === "active" && mm.washesTotal > mm.washesUsed ? catalogue.find((x) => x.category === "washing" && membershipCoversWashService(x, mm)) : undefined; return svc ? () => router.push(`/(tabs)/book/${svc.id}`) : undefined; })(),
    stories: (gutter) => <StoryCircles groups={groups} seen={seen} gutter={gutter} onOpen={(g) => { setOpen(g); setSeen(new Set([...seen, seenKeyOf(g)])); }} />,
    reviews: reviewSource && reviewSource.id === bookService?.id && reviewSource.data.recent.some((x) => x.comment.trim()) ? { ...reviewSource.data, recent: reviewSource.data.recent.filter((x) => x.comment.trim()) } : null,
    onGift: () => router.navigate("/(tabs)/gifts"),
    social: [
      ...(WHATSAPP_CHANNEL_URL ? [{ key: "wac", title: "WhatsApp", icon: "channel" as const, onPress: () => void Linking.openURL(WHATSAPP_CHANNEL_URL) }] : []),
      ...(INSTAGRAM_URL ? [{ key: "ig", title: "Instagram", icon: "instagram" as const, onPress: () => void Linking.openURL(INSTAGRAM_URL) }] : []),
    ],
    quick: [
      ...(STUDIO_INFO.phone ? [{ key: "call", label: "Call", icon: "call" as const, onPress: () => void Linking.openURL(`tel:${STUDIO_INFO.phone}`) }] : []),
      ...(STUDIO_INFO.whatsapp ? [{ key: "wa", label: "WhatsApp", icon: "whatsapp" as const, onPress: () => void Linking.openURL(`https://wa.me/${STUDIO_INFO.whatsapp}`) }] : []),
      ...(STUDIO_INFO.mapsUrl ? [{ key: "map", label: "Directions", icon: "directions" as const, onPress: () => void Linking.openURL(STUDIO_INFO.mapsUrl) }] : []),
    ],
    carsList: homeCars(carListings),
    onBuyCar: () => router.navigate("/(tabs)/cars"),
    onBook: () => router.navigate("/(tabs)/catalogue"),
    onStudio: () => router.navigate("/(tabs)/studio"),
    onMembership: () => router.push({ pathname: "/(tabs)/membership", params: { returnTo: "home" } }),
    unread,
    services: catalogue.map((s) => ({ id: s.id, area: areaOf(s), name: s.name, price: servicePriceText(s, pricingVehicle.category, vehiclePrices) ?? "" })),
    reminders,
    live,
    clubToday: <ClubToday tenantId={auth.claims.tenantId} customerId={auth.customerDocId} jobs={home.jobs} />,
    banner: (usable&&publicSource.failed.length)||catalogueFailed||home.error||rateB?<>{((usable&&publicSource.failed.length)||catalogueFailed)?<Notice title="Some studio details could not refresh" body="Showing the last loaded details where available. Retry to check for updates." action={<Button kind="quiet" icon="refresh" label="Retry" onPress={()=>{home.refresh();setRetryTick(n=>n+1)}} />} />:null}{home.error ? <Notice title="Some details are unavailable" body={home.error} action={<Button kind="quiet" icon="refresh" label="Retry" onPress={()=>{home.refresh();setRetryTick(n=>n+1)}} />} /> : null}{rateB ? <RateCard key={rateB.id} bookingId={rateB.id} serviceName={catalogue.find((x) => x.id === rateB.serviceId)?.name ?? "visit"} /> : null}</>:null,
    onBell: () => router.navigate("/(tabs)/notifications"),
    onAllServices: () => router.navigate("/(tabs)/catalogue"),
    onCategory: (category) => router.push(homeCategoryTarget(category) as never),
    onCar: (c) => router.push({ pathname: "/(tabs)/garage/[id]", params: { id: c.id, returnTo: "home" } }),
    onAddCar: () => router.push("/(tabs)/garage/add"),
    activeCarId: car?.id,
    onSelectCar: home.selectVehicle,
    onReminders: (r) => (car ? router.push({ pathname: "/(tabs)/garage/[id]", params: { id: car.id, returnTo: "home", tab: r.tab ?? "papers" } }) : undefined),
    cars: vehicles.map((v) => ({ id: v.id, title: `${v.make} ${v.model}`, plate: v.registrationNumber, look: carLook(v), cut: carCut(v), colour: v.color ?? null })),
    onStore: STORE_RELEASE_ENABLED ? () => router.navigate("/(tabs)/store") : undefined,
    onMessage: () => router.navigate("/(tabs)/messages"),
  };

  return (
    <Screen tab bottomClearance={84} scene={(frame) => <HomeStageScene p={view} gutter={frame.gutter} />}>
      {!live && !reminders.length && !view.banner && !open ? <InstallPrompt home /> : null}
      <HomeScene p={view} gutter={layout.screenInset} />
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
