import {serviceActionSurface} from '../../../lib/service-action-surface';
import {productDisplayName} from '../../../lib/product-display-name';
import{useCataloguePublication}from'../../../hooks/useCataloguePublication';
import {MediaFrame} from "../../../ui/MediaFrame";
import{reviewedStartingPrice,reviewedQuoteRequired}from '../../../lib/reviewed-starting-prices';
import {detailHomeBack} from "../../../lib/home-service-navigation";
import { careTipsFor } from "../../../lib/after-visit";
import { SERVICE_GUIDES, SERVICE_HOMES, pricedByRequest } from "@autodeck/core";
import { servicePlacement } from "../../../lib/services-navigation";
import{SectionTitle,ServiceBar,ServicePoints,ServiceFacts,ServiceAfterCare,ServiceHero,ServiceNeighbours,ServiceOptions,ServiceQuestions,ServiceReviewsRail}from"../../../ui/service-detail-sections";
import{serviceFacts,serviceNeighbours,serviceOptions}from"../../../lib/service-detail-sections";
import{presentationCare,presentationScope,reviewedPresentation}from"../../../lib/service-presentation";
import{keramikSpecs,keramikSpecRows}from"../../../ui/services-experience/keramik-specs";
import{isCartEligible,needsFreeCheck}from"../../../lib/service-cart";
import{metrics}from"../../../lib/metrics";
import { customerOfferingVisible } from '../../../lib/customer-offering-visibility';
import{SERVICE_QUOTE_JOURNEY_READY}from "../../../lib/service-quote";
import { customerRatingPrivacy } from "@autodeck/core";
import { ServiceScope } from "../../../ui/ServiceScope";
import { usePricingVehicle } from "../../../lib/vehicle-size";
import { useState, useEffect } from "react";
import { Linking, Pressable, View, ScrollView } from "react-native";
import type { ReactNode } from "react";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { doc, getDoc } from "firebase/firestore";
import { customerCatalogueEligible, isSizePriced, needsInspectionNote, PAINT_INSPECTION_NOTE, resolvePricingCategory, type Service, type VehicleCategory, type PriceBreakdown as PriceBreakdownData } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { space} from "@autodeck/ui/theme";
import { Icon, useExperienceTheme } from "@autodeck/ui/native";
import { Button, Chip, Kicker, Loading, Notice, Pane, Row, Screen, T, rupees } from "../../../ui/kit";
import { db } from "../../../lib/firebase";
import { calculateServicePrice } from "../../../lib/catalogue-service";
import { listenToMyVehicles } from "../../../lib/vehicle-service";
import { useAuth } from "../../../hooks/useAuth";
import { sheetBarVisible } from "../../../lib/sticky-price";
import { ServicePrice } from "../../../ui/ServicePrice";
import { ServicePhoto } from "../../../ui/ServicePhoto";
import { COPY_IS_DRAFT, SHOW_BEFORE_AFTER, showcaseFor } from "../../../lib/showcase";
import { getServiceReviews, type ServiceReviews } from "../../../lib/review-service";
import { FIRST_STUDIO_ID, alignedCustomerPriceLabel } from "@autodeck/core";
import { requireSignIn } from "../../../lib/require-sign-in";
import { STUDIO_INFO } from "../../../lib/studio-info";
import { getAvailability, todayIST } from "../../../lib/booking-service";
import { applyBrandWarranty, getServiceCatalogue, priceLabel } from "../../../lib/catalogue-service";


export default function ServiceDetailScreen({serviceId,embedded=false,onOpenService,cart}:{serviceId?:string;embedded?:boolean;onOpenService?:(id:string)=>void;cart?:ServiceCart}={}) {
  const { id:routeId } = useLocalSearchParams<{ id: string }>();
  const id=serviceId??routeId;
  const router=useRouter();
  const [sourceHold, setSourceHold] = useState(false);
  const [service, setService] = useState<Service | null>(null);
  const [catalogue, setCatalogue] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [catalogueTry, setCatalogueTry] = useState(0);
  const auth = useAuth();
  // Guests see the starting price and are asked to sign in when they book.
  const guest = auth.status === "unauthenticated";
  const publicationRevision=useCataloguePublication();
  const pricingVehicle = usePricingVehicle();
  // The size comes only from the selected car's saved type (edited in Garage). Flat-priced services do not depend on size, so the server
  // only needs a valid value there; size-priced (PPF) with no saved type has no price until the type is saved. Never a guessed size.
  const selectedCategory: VehicleCategory | null = pricingVehicle.category ?? (service && (service.customerMenu?.priceMode==="fixed"||!isSizePriced(service.category)) ? "hatchback" : null);
  const needsCarType = !!service && service.customerMenu?.priceMode!=="fixed" && isSizePriced(service.category) && !pricingVehicle.category;
  const [priceBreakdown, setPriceBreakdown] = useState<PriceBreakdownData | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [priceTry, setPriceTry] = useState(0);
  const [reviews, setReviews] = useState<ServiceReviews | null>(null);

  useEffect(() => {
    let alive=true;setService(null);setLoading(true);setLoadError(false);setSourceHold(false);setReviews(null);setPriceBreakdown(null);
    if (!id) {setLoading(false);return;}
    if (!customerCatalogueEligible({id},__DEV__ && /identityPreview=1/.test((globalThis as {location?:{search?:string}}).location?.search ?? ""))) {setSourceHold(true);setLoading(false);return;}
    void (async () => {
      try {
        const list=await getServiceCatalogue();const current=list.find(s=>s.id===id && s.active === true && customerOfferingVisible(s));
        if(alive)setService(current?applyBrandWarranty(customerRatingPrivacy(current)):null);if(alive)setCatalogue(list.filter(s=>s.active===true&&customerOfferingVisible(s)&&customerCatalogueEligible({id:s.id})));
      } catch { if(alive)setLoadError(true); }
      finally {if(alive)setLoading(false);}
    })();
    return()=>{alive=false};
  }, [id, catalogueTry,publicationRevision,auth.status,auth.status==='ready'?auth.user.uid:null,auth.status==='ready'?auth.claims.tenantId:null]);

  useEffect(() => {
    setPriceBreakdown(null);
    if (guest || !id || !service || service.priceOnRequest===true || service.customerMenu?.bookingMode || !selectedCategory) {setPriceLoading(false);return;}
    const category=selectedCategory;
    setPriceLoading(true);
    setPriceError(null);
    let stale = false;
    const ask = () => calculateServicePrice(id, category);
    void ask()
      .catch(() => new Promise<Awaited<ReturnType<typeof ask>>>((resolve, reject) => setTimeout(() => ask().then(resolve, reject), 900)))
      .then(({ breakdown }) => { if (!stale) setPriceBreakdown(breakdown); })
      .catch((e: unknown) => { if (!stale) setPriceError(String((e as { code?: string } | null)?.code ?? "unknown")); })
      .finally(() => { if (!stale) setPriceLoading(false); });
    return () => { stale = true; };
  }, [guest, id, service, selectedCategory, priceTry]);

  // Warm the studio calendar so Book opens with times already there.
  useEffect(() => {
    if (guest || !service || (service.priceOnRequest === true || service.customerMenu?.bookingMode || reviewedQuoteRequired(service))) return;
    void getAvailability(service.id, FIRST_STUDIO_ID, todayIST(), 7).catch(() => undefined);
  }, [guest, service]);

  useEffect(() => {
    if (guest || !service) return;
    let alive=true;void getServiceReviews(service.id).then(r=>{if(alive)setReviews(r)}).catch(()=>{if(alive)setReviews(null)});return()=>{alive=false};
  }, [guest, service]);

  if(sourceHold) return <Screen appBar="Service enquiry"><T role="title">Ask the studio</T><T>Confirm the product and options for your car before booking.</T><Button label="Discuss your requirements" onPress={()=>router.navigate("/(tabs)/help")} /></Screen>;
  return (
    <ServiceDetailView
      id={id}
      guest={guest}
      embedded={embedded}
      service={service}
      loading={loading}
      loadError={loadError}
      reviews={reviews}
      catalogue={catalogue}
      onOpenService={onOpenService}
      cart={cart}
      pricingVehicle={pricingVehicle}
      selectedCategory={selectedCategory}
      needsCarType={needsCarType}
      priceLoading={priceLoading}
      priceError={priceError}
      priceBreakdown={priceBreakdown}
      onRetry={() => { if(loadError) setCatalogueTry((n) => n + 1); else setPriceTry((n) => n + 1); }}
    />
  );
}

/** Adding from the open service, without closing the list behind it. */
export type ServiceCart = { ids: readonly string[]; /** Returns a sentence when the cart needs to say something. */ onToggle: (service: Service) => string | null };

export type ServiceDetailViewProps = {
  cart?: ServiceCart | undefined;
  embedded?:boolean;
  /** Signed-out visitor: starting price only, and "Sign in to book". */
  guest?: boolean;
  id: string | undefined;
  service: Service | null;
  loading: boolean;
  loadError: boolean;
  reviews: ServiceReviews | null;
  /** Live menu, for the option list and the area rail. Empty hides both. */
  catalogue?: Service[];
  /** Inside the Services popup the parent swaps the open service; on the route page this replaces the route. */
  onOpenService?: ((id: string) => void) | undefined;
  pricingVehicle: { vehicle: { id: string; make?: string; model?: string } | null; label: string | null | undefined; category: VehicleCategory | null };
  selectedCategory: VehicleCategory | null;
  needsCarType: boolean;
  priceLoading: boolean;
  priceError: string | null;
  priceBreakdown: PriceBreakdownData | null;
  onRetry: () => void;
};

/** Everything on screen for one service. The screen above only gathers data, so this renders the same with fixed fixtures in the dev preview. */
export function ServiceDetailView(props: ServiceDetailViewProps) {
  const { embedded=false,guest=false,cart,catalogue=[],onOpenService,id, service, loading, loadError, reviews, pricingVehicle, selectedCategory, needsCarType, priceLoading, priceError, priceBreakdown, onRetry } = props;
  const router = useRouter();
  // Separate labelled booking action follows the price; duration stays informational.
  const origin=useLocalSearchParams<{returnTo?:string;homeEntry?:string;catalogueHome?:string;catalogueFamily?:string;catalogueBrand?:string;catalogueWork?:string}>();
  const homeBack=detailHomeBack(origin);
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const { colors,name } = useExperienceTheme();
  const [after, setAfter] = useState(true);
  const [benefitsOpen,setBenefitsOpen]=useState(false);
  const [cartNote,setCartNote]=useState<string|null>(null);
  useEffect(()=>{setBenefitsOpen(false);setCartNote(null)},[id]);
  // Book now is offered only when there is a confirmed price to book against, or the service is a quote. With no car, no car type or no price the
  // price block above carries the one action (Garage / Try again), so there is no second, enabled-looking Book button.
  const quoteOnly = !!service && (service.priceOnRequest === true || reviewedQuoteRequired(service));
  // Garage work priced by quote: the customer books a free inspection visit instead of a chat.
  const freeInspection = !!service && needsFreeCheck(service);
  const showBar = !!service && !service.customerMenu?.bookingMode && !guest && sheetBarVisible({ priceOnRequest: (service.priceOnRequest === true || reviewedQuoteRequired(service)), loading: priceLoading, hasTotal: priceBreakdown !== null, needsCarType, error: priceError !== null });
  if (loading) return <Loading label="Opening the menu" />;
  if (loadError) return <Screen onBack={homeBack?()=>router.replace(homeBack as never):undefined}><Notice title="Can't load this service" body="Check your connection and try again." action={<Button icon="refresh" label="Try again" onPress={onRetry}/>} /></Screen>;
  if (!service) return <Screen onBack={homeBack?()=>router.replace(homeBack as never):undefined}><Notice title="Service not found" body="It may have been taken off the menu." action={<Button kind="quiet" label="Browse services" onPress={()=>router.navigate("/(tabs)/catalogue")}/>} /></Screen>;

  const sc = showcaseFor(service);
  const area = SERVICE_HOMES.find(h=>h.key===servicePlacement(service)?.home)?.label ?? "";
  const guide = SERVICE_GUIDES[servicePlacement(service)?.home as keyof typeof SERVICE_GUIDES];
  const care = careTipsFor(service);
  const optionName = (s: Service) => s.brand && s.brand !== "Standard" && s.brand !== "Add-ons" ? productDisplayName(s) : s.name;
  const options = catalogue.length ? serviceOptions(catalogue, service) : [service];
  const neighbours = catalogue.length ? serviceNeighbours(catalogue, service) : [];
  const open = (s: Service) => { if (onOpenService) onOpenService(s.id); else router.replace({ pathname: "/(tabs)/catalogue/[id]", params: { id: s.id } }); };
  const H = (t: string, extra?: ReactNode) => (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Kicker>{t}</Kicker>
      {extra}
    </View>
  );
  // Owner rule (12 Nov): catalogue pages never show the configured service time.

  const quote = service.priceOnRequest === true || reviewedQuoteRequired(service);
  // Protection, detailing and modifications: a few taps, then the office sends the price. Anything else asks the studio.
  const byRequest = pricedByRequest(service);
  const askPrice = () => byRequest ? router.push({pathname:"/(tabs)/quote-request",params:{serviceId:service.id}}) : router.push({pathname:"/(tabs)/help",params:{service:service.name}});
  const act = () => freeInspection ? router.push({pathname:"/(tabs)/visit",params:{services:service.id}}) : quote ? askPrice() : router.push(`/(tabs)/book/${id}`);
  const maker = keramikSpecs(service.id);
  const added = cart?.ids.includes(service.id) ?? false;
  // The bar carries a plain total, and the menu price while the server confirms it; the price block above stays for anything that needs a sentence or a breakdown.
  const plainTotal = showBar && priceBreakdown !== null && priceBreakdown.total === priceBreakdown.basePrice && !priceBreakdown.addOns.length && !priceBreakdown.membershipDiscount;
  const bar = focused && showBar ? <ServiceBar note={cartNote} floating={!embedded} price={quote ? null : priceBreakdown ? rupees(priceBreakdown.total) : priceLoading ? priceLabel(service) : null} sub={pricingVehicle.vehicle?.model ? `for your ${pricingVehicle.vehicle.model}` : null}>
    {cart && (!quote || freeInspection) && isCartEligible(service) ? <Button kind="quiet" label={added ? "Added" : "Add"} onPress={() => setCartNote(cart.onToggle(service))} style={{ paddingHorizontal: 18 }} /> : null}
    <Button label={freeInspection?"Book free inspection":quote?(byRequest?"Ask for a price":"Ask the studio"):"Book now"} disabled={!quote&&priceBreakdown===null} onPress={act} style={quote&&!freeInspection?{flex:1}:{}}/>
  </ServiceBar> : null;
  const DetailLayout=embedded?PopupDetailLayout:Screen;
  return (
    <View style={{ flex: 1 }}>
      <DetailLayout onBack={homeBack?()=>router.replace(homeBack as never):undefined} tab bottomClearance={bar?184:96}>
        <ServiceHero service={service} kicker={[area,servicePlacement(service)?.family].filter(Boolean).join(" · ")} title={optionName(service)} line={reviewedPresentation(service)?.short_description} note={service.brand === "Add-ons" ? "Optional extra, added along with a main service" : undefined}/>

        <ServiceFacts facts={serviceFacts(service)}/>

        {service.customerMenu ? <ServicePoints title="What you get" ticks items={presentationScope(service).included}/>
          : !reviewedStartingPrice(service)||service.description?.trim()||(service.brand&&["ceramic","coating","ppf"].includes(service.category))?<View style={{gap:12}}><SectionTitle title="What you get"/><ServiceScope placement="description" showContactAndTip={false} service={service} onAsk={()=>router.push({pathname:"/(tabs)/help",params:{service:service.name}})}/></View>:null}

        {service.customerMenu?.bookingMode?<Pane><T role="bodyStrong">{service.customerMenu.bookingMode==='walk_in'?'Free initial walk-in check':'Confirm specialist timing'}</T><T>{service.customerMenu.bookingMode==='walk_in'?'Visit the studio for the initial check. Further diagnosis and repairs are agreed separately.':`Reference price ₹${(service.basePrice/100).toLocaleString('en-IN')}. Timing and work are confirmed before service.`}</T><Button kind="quiet" label="Ask the studio" onPress={()=>router.push({pathname:'/(tabs)/help',params:{service:service.name}})}/></Pane>:null}

        {guest&&!service.customerMenu?.bookingMode?<Pane pad="gap" testID="guest-price"><View style={{gap:14}}><View style={{gap:5}}><Kicker>{quoteOnly?"Price":"Starting price"}</Kicker><T role="title" tone="accent">{alignedCustomerPriceLabel(service)}</T></View><T role="caption" tone="secondary">{byRequest?"Answer two quick questions and we send your price.":quoteOnly?"The studio sees your car and quotes before any work.":"Sign in and add your car to see the exact price for it."}</T>{byRequest?<Button label="Ask for a price" onPress={()=>requireSignIn(router,`/quote-request?serviceId=${service.id}`)}/>:quoteOnly?<Button kind="quiet" label="Call the studio" onPress={()=>void Linking.openURL(`tel:${STUDIO_INFO.phone}`)}/>:<Button label="Sign in to book" onPress={()=>requireSignIn(router,`/book/${id}`)}/>}</View></Pane>:reviewedStartingPrice(service)?<Pane pad="gap"><View style={{gap:14}}><View style={{gap:5}}><Kicker>Starting price</Kicker><T role="title" tone="accent">{reviewedStartingPrice(service)!.label}</T></View>{service.category!=="tinting"?<View style={{borderTopWidth:1,borderColor:colors.borderSubtle,paddingTop:12}}><T role="caption" tone="secondary">{reviewedStartingPrice(service)!.condition}</T></View>:null}</View></Pane>:plainTotal||(priceLoading&&!quote&&!needsCarType)?null:<ServicePrice inlineBreakdown compactQuote priceLabel={service.category==='garage'?'Price':'Price for your car'} {...{category:service.category,priceOnRequest:(service.priceOnRequest===true || reviewedQuoteRequired(service)),needsCarType,hasCar:!!pricingVehicle.vehicle,carSizeKnown:!!selectedCategory,loading:priceLoading,error:priceError,breakdown:priceBreakdown,onRetry,onHelp:()=>router.navigate("/(tabs)/help"),onGarage:()=>router.push(pricingVehicle.vehicle?`/(tabs)/garage/${pricingVehicle.vehicle.id}`:"/(tabs)/garage/add")}}/>}
        {service.customerMenu ? <ServicePoints title="Good to know" items={[...presentationCare(service), service.customerMenu.priceCondition ?? "", service.warrantyLabel ? "Warranty is the manufacturer's. We confirm cover and registration with you before booking." : "", service.priceEstimate ? "Estimated price. The studio confirms the final amount before work starts." : ""].filter(Boolean)}/>
          : <>
            <ServiceScope placement="details" showContactAndTip={false} service={service} onAsk={() => router.push({ pathname: "/(tabs)/help", params: { service: service.name } })} />
            {service.priceEstimate ? <T role="caption" tone="tertiary">Estimated price. The studio confirms the final amount before work starts.</T> : null}
          </>}

        {maker?<ServicePoints title="From the maker" items={keramikSpecRows.filter(r=>maker[r.key]).map(r=>`${r.label}: ${maker[r.key]}`)}/>:null}

        <ServiceOptions current={service.id} options={options} label={optionName} price={s=>priceLabel(s)} onOpen={open}/>

        {reviews && reviews.count > 0 ? <ServiceReviewsRail reviews={reviews}/> : null}

        {SHOW_BEFORE_AFTER ? <View style={{ gap: space.breath }}>
          {H("Before and after", <Chip label="Placeholder photos" tone="danger" />)}
          <MediaFrame>
            <View style={{ position: "relative" }}>
              <ServicePhoto service={service} aspect={4 / 3} />
              {!after ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(10,10,12,0.55)" }} /> : null}
            </View>
            <View style={{ flexDirection: "row", gap: space.breath, padding: space.line }}>
              {[{ k: false, l: "Before" }, { k: true, l: "After" }].map(({ k, l }) => (
                <Pressable key={l} accessibilityRole="button" accessibilityState={{ selected: after === k }} onPress={() => setAfter(k)} style={{ flex: 1, alignItems: "center", borderRadius: 9999, borderWidth: 1, borderColor: after === k ? colors.accent : colors.borderSubtle, backgroundColor: after === k ? colors.accentHaze : "transparent", paddingVertical: 8 }}>
                  <T role="caption" tone={after === k ? "accent" : "secondary"}>{l}</T>
                </Pressable>
              ))}
            </View>
          </MediaFrame>
          <T role="caption" tone="tertiary">Illustrative photo, not studio work.</T>
        </View> : null}

        {sc.benefits.length > 0 ? (
          <View style={{ gap: space.breath }}>
            <Pane pad="gap">
              <Row title="Why choose this service" detail={benefitsOpen?"Hide benefits":"See service benefits"} onPress={()=>setBenefitsOpen(!benefitsOpen)} last={!benefitsOpen}/>
              {benefitsOpen?sc.benefits.map((x, i) => (
                <Row key={x} title={<View style={{ flexDirection: "row", gap: space.line }}><View style={{ flex: 1 }}><T>{x}</T></View></View>} last={i === sc.benefits.length - 1} />
              )):null}
            </Pane>
          </View>
        ) : null}

        <ServiceAfterCare tips={care}/>
        <ServiceQuestions key={service.id} items={guide?.questions ?? []}/>

        {area ? <ServiceNeighbours area={area} items={neighbours} label={optionName} price={s=>priceLabel(s)} onOpen={open}/> : null}

        {COPY_IS_DRAFT ? <T role="caption" tone="tertiary">Draft text, pending studio review.</T> : null}
      </DetailLayout>
      {bar}
    </View>
  );
}

/** The same page inside the sheet over the list: no app bar and no page change. */
function PopupDetailLayout({children}:{children:ReactNode;textBack?:boolean;tab?:boolean;bottomClearance?:number;onBack?:(()=>void)|undefined}){return <ScrollView style={{flexGrow:0,flexShrink:1}} testID="popup-detail-scroll" contentContainerStyle={{paddingHorizontal:20,paddingTop:4,gap:metrics.tabGap,paddingBottom:28}}>{children}</ScrollView>}
