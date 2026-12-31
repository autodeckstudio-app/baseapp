// One service. This file only gathers: the menu, the car, the live price and the reviews. The page is ui/services/ServiceView.
import { useEffect, useMemo, useState } from "react";
import { Linking } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { FIRST_STUDIO_ID, alignedCustomerPriceLabel, alignedCustomerWarranty, carLook, customerCatalogueEligible, customerRatingPrivacy, isSizePriced, type Service, type VehicleCategory } from "@autodeck/core";
import { useAuth } from "../../../hooks/useAuth";
import { useCataloguePublication } from "../../../hooks/useCataloguePublication";
import { useVisitCart } from "../../../hooks/useVisitCart";
import { useVisitPrice } from "../../../hooks/useVisitPrice";
import { getAvailability, todayIST } from "../../../lib/booking-service";
import { currentCatalogue, getServiceCatalogue, supplyFor } from "../../../lib/catalogue-service";
import { customerOfferingVisible } from "../../../lib/customer-offering-visibility";
import { detailHomeBack } from "../../../lib/home-service-navigation";
import { requireSignIn } from "../../../lib/require-sign-in";
import { getServiceReviews, type ServiceReviews } from "../../../lib/review-service";
import { needsFreeCheck } from "../../../lib/service-cart";
import { asksForPrice } from "../../../lib/services-area";
import { pathParams, type ServicesPath } from "../../../lib/services-navigation";
import { STUDIO_INFO } from "../../../lib/studio-info";
import { servicePriceText, usePricingVehicle, useVehiclePrices } from "../../../lib/vehicle-size";
import { besideCar } from "../../../lib/my-cars";
import { CarPicker } from "../../../ui/CarPicker";
import { Ghost, HeadRow } from "../../../ui/stage";
import { Button, Notice, Screen } from "../../../ui/kit";
import { ServiceView } from "../../../ui/services/ServiceView";

const NONE: Service[] = [];
const offered = (list: Service[]) => list.filter(s => s.active === true && customerOfferingVisible(s) && customerCatalogueEligible({ id: s.id }));

export default function ServiceDetailScreen() {
  const params = useLocalSearchParams<{ id: string; returnTo?: string; homeEntry?: string; catalogueHome?: string; catalogueFamily?: string; catalogueBrand?: string; catalogueWork?: string }>();
  const { id } = params, router = useRouter(), auth = useAuth();
  const guest = auth.status === "unauthenticated";
  const back = detailHomeBack(params);
  const onBack = back ? () => router.replace(back as never) : undefined;
  const revision = useCataloguePublication();
  const who = auth.status === "ready" ? `${auth.user.uid}:${auth.claims.tenantId}` : auth.status;
  const [tries, setTries] = useState(0);
  const identity = JSON.stringify([who, id, revision, tries]);
  const [result, setResult] = useState<{ identity: string; list: Service[] | null } | null>(null);
  const warm = useMemo(() => {
    const current = currentCatalogue();
    return current ? offered(current) : null;
  }, [identity]);
  const [reviews, setReviews] = useState<ServiceReviews | null>(null), [carPicker, setCarPicker] = useState(false);
  const held = !!id && !customerCatalogueEligible({ id }, __DEV__ && /identityPreview=1/.test((globalThis as { location?: { search?: string } }).location?.search ?? ""));

  useEffect(() => {
    let alive = true;
    if (!id || held || warm) return;
    getServiceCatalogue().then(
      all => { if (alive) setResult({ identity, list: offered(all) }); },
      () => { if (alive) setResult({ identity, list: null }); },
    );
    return () => { alive = false; };
  }, [identity, id, held, warm]);

  const answer = result?.identity === identity ? result : null;
  const list = held ? NONE : warm ?? answer?.list ?? NONE;
  const service = useMemo(() => { const s = list.find((x) => x.id === id); return s ? alignedCustomerWarranty(customerRatingPrivacy(s)) : null; }, [list, id]);
  const cart = useVisitCart(list), cars = usePricingVehicle();
  const shown = useVehiclePrices(list, guest ? null : cars.category);
  const price = (s: Service) => servicePriceText(s, guest ? null : cars.category, shown);
  // A flat price does not depend on the car's size; the server only needs a valid size there. Film without a saved size
  // has no price until the size is saved. The size is never guessed.
  const flat = !!service && (service.customerMenu?.priceMode === "fixed" || !isSizePriced(service.category));
  const size: VehicleCategory | null = cars.category ?? (flat ? "hatchback" : null);
  const inVisit = !!service && cart.has(service.id);
  const asked = service && !asksForPrice(service) && !needsFreeCheck(service) && !service.customerMenu?.bookingMode;
  const forPrice = inVisit ? cart.state.priced : asked ? [service] : NONE;
  const visit = useVisitPrice(forPrice, size, !guest && !cart.state.scopeIssue);

  // Warm the studio calendar, so the times are there when the customer picks one.
  useEffect(() => {
    if (guest || !service || !asked) return;
    void getAvailability(service.id, FIRST_STUDIO_ID, todayIST(), 7).catch(() => undefined);
  }, [guest, service?.id, asked]);
  useEffect(() => {
    let alive = true;
    setReviews(null);
    if (guest || !service) return;
    getServiceReviews(service.id).then((r) => { if (alive) setReviews(r); }, () => undefined);
    return () => { alive = false; };
  }, [guest, service?.id]);

  const help = (text: string) => router.push({ pathname: "/(tabs)/help", params: { service: text } });
  if (held) return <Screen appBar="Services" onBack={onBack}><Notice title="Ask the studio" body="We confirm this product and its options for your car before booking." action={<Button label="Ask the studio" onPress={() => help("")} />} /></Screen>;
  if (!warm && answer?.list === null) return <Screen appBar="Services" onBack={onBack}><Notice title="This service did not load" body="Check your connection and try again." action={<Button icon="refresh" label="Try again" onPress={() => setTries((n) => n + 1)} />} /></Screen>;
  if (id && !warm && !answer) return <Screen appBar="Services" onBack={onBack} header={<HeadRow title="Service details" />}><Ghost height={120} /><Ghost height={72} /></Screen>;
  if (!service) return <Screen appBar="Services" onBack={onBack}><Notice title="Not on the menu" body="This service may have been taken off." action={<Button kind="quiet" label="See services" onPress={() => router.navigate("/(tabs)/catalogue")} />} /></Screen>;

  const car = cars.vehicle, addCar = () => router.push("/(tabs)/garage/add");
  const toCar = () => (cars.vehicles.length > 1 ? setCarPicker(true) : car ? router.push(`/(tabs)/garage/${car.id}`) : addCar());
  const ask = () => router.push({ pathname: "/(tabs)/quote-request", params: { serviceId: service.id } });
  return <>
    <CarPicker visible={carPicker} cars={cars.vehicles} selectedId={car?.id ?? null} onPick={cars.choose} onAdd={addCar} onClose={() => setCarPicker(false)} />
    <ServiceView key={service.id} service={service} supply={supplyFor(service.id)} menu={list} cart={cart} visit={visit} price={price} menuPrice={guest ? alignedCustomerPriceLabel(service) : price(service)} guest={guest} amount={service.customerMenu?.priceMode === "fixed" ? service.basePrice : cars.category ? shown[service.id] ?? null : null}
      look={carLook(car)} waiting={cars.waiting} car={car ? { model: car.model || "car", sized: size !== null, colour: car.color || null } : null} reviews={reviews} onBack={onBack}
      onOpen={(s) => router.push({ pathname: "/(tabs)/catalogue/[id]", params: { id: s.id } })}
      onPath={(p: ServicesPath) => router.push({ pathname: "/(tabs)/catalogue", params: pathParams(p) })}
      onBook={([first, ...more]) => { if (first) router.push({ pathname: "/(tabs)/book/[serviceId]", params: { serviceId: first, ...(more.length ? { extras: more.join(",") } : {}) } }); }}
      onVisit={(ids) => router.push({ pathname: "/(tabs)/visit", params: { services: ids.join(",") } })}
      onAsk={() => (guest ? requireSignIn(router, `/quote-request?serviceId=${service.id}`) : ask())}
      onAskStudio={() => help(service.name)} onCall={() => void Linking.openURL(`tel:${STUDIO_INFO.phone}`)}
      onSignIn={() => requireSignIn(router, `/book/${service.id}`)} onCar={toCar} onSide={besideCar(cars.vehicles, car?.id, cars.choose)}
      onReview={() => router.push({ pathname: "/(tabs)/catalogue", params: { review: "1" } })} />
  </>;
}
