import {serviceActionSurface} from '../../../lib/service-action-surface';
import {productDisplayName} from '../../../lib/product-display-name';
import{useCataloguePublication}from'../../../hooks/useCataloguePublication';
import {MediaFrame} from "../../../ui/MediaFrame";
import{reviewedStartingPrice,reviewedQuoteRequired}from '../../../lib/reviewed-starting-prices';
import {detailHomeBack} from "../../../lib/home-service-navigation";
import { careTipsFor } from "../../../lib/after-visit";
import { SERVICE_GUIDES, SERVICE_HOMES } from "@autodeck/core";
import { servicePlacement } from "../../../lib/services-navigation";
import{SectionTitle,ServiceFacts,ServiceAfterCare,ServiceHero,ServiceNeighbours,ServiceOptions,ServiceQuestions,ServiceReviewsRail}from"../../../ui/service-detail-sections";
import{serviceFacts,serviceNeighbours,serviceOptions}from"../../../lib/service-detail-sections";
import{reviewedPresentation}from"../../../lib/service-presentation";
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
import { Button, Chip, Kicker, Loading, Notice, Pane, Row, Screen, T } from "../../../ui/kit";
import { db } from "../../../lib/firebase";
import { calculateServicePrice } from "../../../lib/catalogue-service";
import { listenToMyVehicles } from "../../../lib/vehicle-service";
import { useAuth } from "../../../hooks/useAuth";
import { sheetBarVisible } from "../../../lib/sticky-price";
import { ServicePrice } from "../../../ui/ServicePrice";
import { ServicePhoto } from "../../../ui/ServicePhoto";
import { COPY_IS_DRAFT, SHOW_BEFORE_AFTER, showcaseFor } from "../../../lib/showcase";
import { getServiceReviews, type ServiceReviews } from "../../../lib/review-service";
import { FIRST_STUDIO_ID, alignedCustomerPriceLabel, isFreeInspection } from "@autodeck/core";
import { requireSignIn } from "../../../lib/require-sign-in";
import { STUDIO_INFO } from "../../../lib/studio-info";
import { getAvailability, todayIST } from "../../../lib/booking-service";
import { applyBrandWarranty, getServiceCatalogue, priceLabel } from "../../../lib/catalogue-service";


export default function ServiceDetailScreen({serviceId,embedded=false,onOpenService}:{serviceId?:string;embedded?:boolean;onOpenService?:(id:string)=>void}={}) {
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

export type ServiceDetailViewProps = {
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
  const { embedded=false,guest=false,catalogue=[],onOpenService,id, service, loading, loadError, reviews, pricingVehicle, selectedCategory, needsCarType, priceLoading, priceError, priceBreakdown, onRetry } = props;
  const router = useRouter();
  // Separate labelled booking action follows the price; duration stays informational.
  const origin=useLocalSearchParams<{returnTo?:string;homeEntry?:string;catalogueHome?:string;catalogueFamily?:string;catalogueBrand?:string;catalogueWork?:string}>();
  const homeBack=detailHomeBack(origin);
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const { colors,name } = useExperienceTheme();
  const [after, setAfter] = useState(true);
  const [benefitsOpen,setBenefitsOpen]=useState(false);
  useEffect(()=>setBenefitsOpen(false),[id]);
  // Book now is offered only when there is a confirmed price to book against, or the service is a quote. With no car, no car type or no price the
  // price block above carries the one action (Garage / Try again), so there is no second, enabled-looking Book button.
  const quoteOnly = !!service && (service.priceOnRequest === true || reviewedQuoteRequired(service));
  // Garage work priced by quote: the customer books a free inspection visit instead of a chat.
  const freeInspection = !!service && isFreeInspection(service) && !reviewedQuoteRequired(service) && servicePlacement(service)?.home === "garage";
  const showBar = !!service && !service.customerMenu?.bookingMode && !guest && sheetBarVisible({ priceOnRequest: (service.priceOnRequest === true || reviewedQuoteRequired(service)), loading: priceLoading, hasTotal: priceBreakdown !== null, needsCarType, error: priceError !== null });
  if (loading) return <Loading label="Opening the menu" />;
  if (loadError) return <Screen textBack onBack={homeBack?()=>router.replace(homeBack as never):undefined}><Notice title="Can't load this service" body="Check your connection and try again." action={<Button icon="refresh" label="Try again" onPress={onRetry}/>} /></Screen>;
  if (!service) return <Screen textBack onBack={homeBack?()=>router.replace(homeBack as never):undefined}><Notice title="Service not found" body="It may have been taken off the menu." action={<Button kind="quiet" label="Browse services" onPress={()=>router.navigate("/(tabs)/catalogue")}/>} /></Screen>;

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

  const DetailLayout=embedded?PopupDetailLayout:Screen;
  return (
    <View style={{ flex: 1 }}>
      <DetailLayout textBack onBack={homeBack?()=>router.replace(homeBack as never):undefined}
      >
        <ServiceHero service={service} kicker={[area,servicePlacement(service)?.family].filter(Boolean).join(" · ")} title={optionName(service)} line={reviewedPresentation(service)?.short_description} note={service.brand === "Add-ons" ? "Optional extra, added along with a main service" : undefined}/>

        <ServiceFacts facts={serviceFacts(service,options.length)}/>

        <ServiceOptions current={service.id} options={options} label={optionName} price={s=>priceLabel(s)} onOpen={open}/>

        <>
        {!reviewedStartingPrice(service)||service.description?.trim()||(service.brand&&["ceramic","coating","ppf"].includes(service.category))?<View style={{gap:12}}><SectionTitle title="What you get"/><ServiceScope placement="description" showContactAndTip={false} service={service} onAsk={()=>router.push({pathname:"/(tabs)/help",params:{service:service.name}})}/></View>:null}

        {service.customerMenu&&service.warrantyLabel?<Pane pad="gap"><T role="caption" tone="secondary">{service.warrantyLabel}</T><T role="caption" tone="secondary">Manufacturer statement. Ask the studio to confirm installer eligibility, cover and registration before booking.</T></Pane>:null}

        {service.priceEstimate ? <T role="caption" tone="tertiary">Estimated price. The studio confirms the final amount before work starts.</T> : null}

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

        {service.customerMenu?.bookingMode?<Pane><T role="bodyStrong">{service.customerMenu.bookingMode==='walk_in'?'Free initial walk-in check':'Confirm specialist timing'}</T><T>{service.customerMenu.bookingMode==='walk_in'?'Visit the studio for the initial check. Further diagnosis and repairs are agreed separately.':`Reference price ₹${(service.basePrice/100).toLocaleString('en-IN')}. Timing and work are confirmed before service.`}</T><Button kind="quiet" label="Ask the studio" onPress={()=>router.push({pathname:'/(tabs)/help',params:{service:service.name}})}/></Pane>:null}

        {guest&&!service.customerMenu?.bookingMode?<Pane pad="gap" testID="guest-price"><View style={{gap:14}}><View style={{gap:5}}><Kicker>{quoteOnly?"Price":"Starting price"}</Kicker><T role="title" tone="accent">{alignedCustomerPriceLabel(service)}</T></View><T role="caption" tone="secondary">{quoteOnly?"The studio sees your car and quotes before any work.":"Sign in and add your car to see the exact price for it."}</T>{quoteOnly?<Button kind="quiet" label="Call the studio" onPress={()=>void Linking.openURL(`tel:${STUDIO_INFO.phone}`)}/>:<Button label="Sign in to book" onPress={()=>requireSignIn(router,`/book/${id}`)}/>}</View></Pane>:reviewedStartingPrice(service)?<Pane pad="gap"><View style={{gap:14}}><View style={{gap:5}}><Kicker>Starting price</Kicker><T role="title" tone="accent">{reviewedStartingPrice(service)!.label}</T></View>{service.category!=="tinting"?<View style={{borderTopWidth:1,borderColor:colors.borderSubtle,paddingTop:12}}><T role="caption" tone="secondary">{reviewedStartingPrice(service)!.condition}</T></View>:null}</View></Pane>:<ServicePrice inlineBreakdown compactQuote priceLabel={service.category==='garage'?'Price':'Price for your car'} {...{category:service.category,priceOnRequest:(service.priceOnRequest===true || reviewedQuoteRequired(service)),needsCarType,hasCar:!!pricingVehicle.vehicle,carSizeKnown:!!selectedCategory,loading:priceLoading,error:priceError,breakdown:priceBreakdown,onRetry,onHelp:()=>router.navigate("/(tabs)/help"),onGarage:()=>router.push(pricingVehicle.vehicle?`/(tabs)/garage/${pricingVehicle.vehicle.id}`:"/(tabs)/garage/add")}}/>}

        {focused&&showBar?<Button style={{...serviceActionSurface(name),...((service.priceOnRequest || reviewedQuoteRequired(service))?{}:{alignSelf:"stretch",width:"100%",marginTop:16,marginBottom:16})}} kind="quiet" label={freeInspection?"Book free inspection":(service.priceOnRequest===true || reviewedQuoteRequired(service))?"Discuss your requirements":"Book now"} disabled={!(service.priceOnRequest || reviewedQuoteRequired(service))&&priceBreakdown===null} onPress={()=>freeInspection?router.push({pathname:"/(tabs)/visit",params:{services:service.id}}):(service.priceOnRequest===true || reviewedQuoteRequired(service))?router.push({pathname:"/(tabs)/help",params:{service:service.name}}):router.push(`/(tabs)/book/${id}`)}/>:null}

        </>

        <>

        <ServiceScope placement="details" showContactAndTip={false} service={service} onAsk={() => router.push({ pathname: "/(tabs)/help", params: { service: service.name } })} />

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



        </>

        <ServiceAfterCare tips={care}/>
        <ServiceQuestions key={service.id} items={guide?.questions ?? []}/>

        {area ? <ServiceNeighbours area={area} items={neighbours} label={optionName} price={s=>priceLabel(s)} onOpen={open}/> : null}

        {COPY_IS_DRAFT ? <T role="caption" tone="tertiary">Draft text, pending studio review.</T> : null}
      </DetailLayout>

    </View>
  );
}

/** Reuses the existing detail design without an AppBar or route animation inside the popup. */
function PopupDetailLayout({children,top}:{children:ReactNode;top?:ReactNode;textBack?:boolean;onBack?:(()=>void)|undefined}){return <><View style={{paddingHorizontal:24,paddingBottom:16}}>{top}</View><ScrollView style={{flexGrow:0,flexShrink:1}} testID="popup-detail-scroll" contentContainerStyle={{paddingHorizontal:20,paddingTop:8,gap:22,paddingBottom:28}}>{children}</ScrollView></>}
