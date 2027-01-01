import { OwnerCover } from "../../../ui/OwnerCover";
import { ScenePhoto } from "../../../ui/stage";
import { ServiceMaterials } from "../../../ui/ServiceMaterials";
import { Section as CareSection } from "../../../ui/floor";
import { areaOf as serviceArea } from "../../../lib/services-area";
// Services. The address says where you are: an area, a full list (`family`) or the visit being put together (`review`).
// This file only gathers: the live menu, the car, its prices and what is in the visit.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { PPF_CUSTOMER_OPTIONS, carLook, protectionLevel, sameBrand, isPaintProtection, type CarPaint, type Service } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import { useAuth } from "../../../hooks/useAuth";
import { useCataloguePublication } from "../../../hooks/useCataloguePublication";
import { useForegroundRefresh } from "../../../hooks/useForegroundRefresh";
import { scheduleServicePreview } from "../../../lib/service-preview";
import { sameAnswer } from "../../../lib/foreground-refresh";
import { useVisitCart } from "../../../hooks/useVisitCart";
import { paintOf } from "../../../lib/car-shots";
import { cachedServiceTotal, getServiceCatalogue, peekCatalogue } from "../../../lib/catalogue-service";
import { catalogueReferences } from "../../../lib/catalogue-references";
import { checkupService } from "../../../lib/garage-page";
import { catalogueReturnParams, homeCatalogueBack } from "../../../lib/home-service-navigation";
import { requireSignIn } from "../../../lib/require-sign-in";
import { needsFreeCheck } from "../../../lib/service-cart";
import { areaPath, areaView, asksForPrice, type AreaKey, type Level } from "../../../lib/services-area";
import { currentServices, pathParams, referenceChoices, referencePlacement, routePath, type ServicesPath } from "../../../lib/services-navigation";
import { usePricingVehicle, useVehiclePrices, servicePriceText } from "../../../lib/vehicle-size";
import { besideCar } from "../../../lib/my-cars";
import { CarPicker } from "../../../ui/CarPicker";
import { NavIcon } from "../../../ui/NavIcon";
import { Ghost, Panel, PanelRow } from "../../../ui/floor";
import { formatPlate, Screen } from "../../../ui/kit";
import { HeadRow } from "../../../ui/stage";
import { ServicesArea, ServicesAreaScene, type ServicesPageProps } from "../../../ui/services/ServicesArea";
import { ServicesList, type AskRow } from "../../../ui/services/ServicesList";
import { ServicesVisit, useVisitDock, type VisitPageProps } from "../../../ui/services/ServicesVisit";
import { DOCK_ROOM } from "../../../ui/Dock";
import { VisitBar } from "../../../ui/services/service-pieces";

const NONE: Service[] = [];

export default function ServicesScreen() {
  const router = useRouter(), auth = useAuth();
  const params = useLocalSearchParams<{ home?: string; family?: string; brand?: string; work?: string; cat?: string; need?: string; p?: string; returnTo?: string; homeEntry?: string; review?: string; level?: string }>();
  const owner = auth.status === "ready" ? `${auth.user.uid}:${auth.claims.tenantId}` : auth.status === "unauthenticated" ? "guest" : null;
  const ownerNow = useRef(owner), turn = useRef(0);
  ownerNow.current = owner;
  // The last menu shows at once; a menu read for one account is never shown to the next.
  const [menu, setMenu] = useState<{ owner: string | null; list: Service[] } | null>(() => { const list = peekCatalogue(); return list?.length ? { owner, list } : null; });
  const [failed, setFailed] = useState(false);
  const load = useCallback(async (fresh = true) => {
    const mine = ownerNow.current, n = ++turn.current;
    if (!mine) return;
    setFailed(false);
    try { const list = await getServiceCatalogue(undefined, { fresh }); if (n === turn.current && mine === ownerNow.current) setMenu((old) => sameAnswer(old, { owner: mine, list })); }
    catch { if (n === turn.current && mine === ownerNow.current) setFailed(true); }
  }, []);
  useCataloguePublication(() => { void load(false); });
  useForegroundRefresh(() => { void load(); }, owner);
  useEffect(() => () => { turn.current++; }, []);

  const all = useMemo(() => (menu && menu.owner === owner ? currentServices(menu.list) : NONE), [menu, owner]);
  const path = routePath(params, all), view = areaView(path);
  const hasChoices = !!view.list && all.length > 0 && params.review !== "1";
  useEffect(() => {
    if (!hasChoices) return;
    // Load presentation code only. Mounting the route here would start pricing and availability.
    return scheduleServicePreview(() => import("../../../ui/services/ServiceView"));
  }, [hasChoices]);
  // The open protection is part of the address, so Back from a brand returns to the same one.
  const level = isPaintProtection(params.level) ? params.level : null, setLevel = (l: Level) => router.setParams({ level: l } as never);
  const [tried, setTried] = useState<CarPaint | null>(null), [carPicker, setCarPicker] = useState(false);
  const here = JSON.stringify([path.home, path.family, path.brand]);
  const cars = usePricingVehicle(), car = cars.vehicle, look = carLook(car), paint = paintOf(car?.color);
  const guest = auth.status === "unauthenticated", size = guest ? null : cars.category;
  const prices = useVehiclePrices(all, size), cart = useVisitCart(all);
  const price = (s: Service) => servicePriceText(s, size, prices);

  const go = (next: ServicesPath) => router.push({ pathname: "/(tabs)/catalogue", params: pathParams(next) });
  // Areas change in place: the address follows, the page does not reload, and Back still leaves Services.
  const toArea = (area: AreaKey, l?: Level) => { router.setParams({ ...pathParams(areaPath(area)), family: undefined, brand: undefined, work: undefined, cat: undefined, need: undefined, p: undefined, returnTo: undefined, homeEntry: undefined, level: l } as never); };
  const open = (s: Service) => router.push({ pathname: "/(tabs)/catalogue/[id]", params: { id: s.id, ...(params.returnTo === "home" ? catalogueReturnParams(path, params.homeEntry) : {}) } });
  const help = (text: string) => router.push({ pathname: "/(tabs)/help", params: { service: text } });
  const ask = (s: Service) => (guest ? requireSignIn(router, `/quote-request?serviceId=${s.id}`) : router.push({ pathname: "/(tabs)/quote-request", params: { serviceId: s.id } }));
  const p: ServicesPageProps = { all, price, amount: (s) => (asksForPrice(s) || needsFreeCheck(s) ? null : size && s.customerMenu?.priceMode !== "fixed" ? cachedServiceTotal(s.id, size) ?? prices[s.id] ?? null : s.basePrice), onOpen: open, onAsk: ask, onPath: go };
  const addCar = () => router.push("/(tabs)/garage/add");
  const visit: VisitPageProps = {
    cart, guest, price, onOpen: open, moreCars: cars.vehicles.length > 1, onCar: () => (cars.vehicles.length > 1 ? setCarPicker(true) : car ? router.push(`/(tabs)/garage/${car.id}`) : addCar()), onAddCar: addCar,
    car: car ? { name: [car.make, car.model].filter(Boolean).join(" ") || "Your car", plate: formatPlate(car.registrationNumber), category: cars.category, colour: car.color } : null,
    onBook: ([first, ...more]) => { if (first) router.push({ pathname: "/(tabs)/book/[serviceId]", params: { serviceId: first, ...(more.length ? { extras: more.join(",") } : {}) } }); },
    onVisit: (ids) => router.push({ pathname: "/(tabs)/visit", params: { services: ids.join(",") } }),
    onSignIn: () => requireSignIn(router), onAskStudio: help, onMore: () => router.navigate({ pathname: "/(tabs)/catalogue", params: {} }),
  };
  const review = params.review === "1", dock = useVisitDock(visit, review);
  const picker = <CarPicker visible={carPicker} cars={cars.vehicles} selectedId={car?.id ?? null} onPick={cars.choose} onAdd={addCar} onClose={() => setCarPicker(false)} />;
  const trouble = failed ? <Panel><PanelRow title="The menu did not refresh" sub={all.length ? "This is the last one we have" : "Check your connection"} word="Try again" onPress={() => void load()} /></Panel> : null;
  // A menu that came back with nothing in it says so. Only a menu still on its way shows as loading.
  const loaded = menu !== null && menu.owner === owner;
  const empty = loaded && !all.length && !failed ? <Panel><PanelRow title="No services right now" sub="Please try again in a while" word="Refresh" onPress={() => void load()} /></Panel> : null;
  const waiting = !loaded && !failed ? <View accessibilityLabel="Loading" style={{ gap: 16 }}><Ghost height={44} radius={22} /><Ghost height={124} /><Ghost height={150} /></View> : null;

  if (review) return <>{picker}<Screen appBar="Services" onBack={() => (router.canGoBack() ? router.back() : visit.onMore())} scrollIdentity="visit" bottomClearance={dock ? DOCK_ROOM : 96} header={<HeadRow title="Your visit" sub="Nothing is booked or charged yet" object="bookings" />} dock={dock}>{trouble}{waiting ?? <ServicesVisit {...visit} />}</Screen></>;

  const bar = cart.ids.length ? <VisitBar count={cart.ids.length} onPress={() => router.push({ pathname: "/(tabs)/catalogue", params: { review: "1" } })} /> : null;
  if (view.list) {
    const list = view.list;
    const back = () => {
      if (params.returnTo === "home") { const parent = homeCatalogueBack(path, params.homeEntry); return parent ? router.replace({ pathname: "/(tabs)/catalogue", params: { ...pathParams(parent), returnTo: "home", homeEntry: params.homeEntry ?? "" } }) : router.navigate("/(tabs)"); }
      return router.canGoBack() ? router.back() : router.replace({ pathname: "/(tabs)/catalogue", params: pathParams(areaPath(view.area)) });
    };
    const film: AskRow[] = list.kinds.includes("film") && !path.brand ? PPF_CUSTOMER_OPTIONS.filter((o) => o.key !== "full_body").map((o) => ({ key: o.key, title: o.label, sub: null, onPress: () => help(`PPF: ${o.label}`) })) : [];
    const refs: AskRow[] = referenceChoices([...all], catalogueReferences()).filter((r) => { const at = referencePlacement(r); return at.home === list.home && at.family === list.family && (!path.brand || sameBrand(r.brand, path.brand)); }).map((r) => ({ key: r.key, title: r.name, sub: r.brand || null, onPress: () => router.push({ pathname: "/(tabs)/catalogue/enquiry", params: { id: r.key } }) }));
    return <Screen appBar="Services" onBack={back} scrollIdentity={here} header={<HeadRow title={path.brand ?? list.title} sub={path.brand && list.family === protectionLevel(view.level).name ? `${protectionLevel(view.level).long}, lowest price first` : "Lowest price first"} object={list.object} />} bottomClearance={bar ? 150 : 96} dock={bar}>{trouble}{waiting ?? empty ?? <ServicesList key={here} p={p} list={list} brand={path.brand} asks={[...film, ...refs]} />}</Screen>;
  }
  const now = { ...view, level: level ?? view.level };
  const search = <Pressable accessibilityRole="button" accessibilityLabel="Search services" onPress={() => router.navigate("/(tabs)/search")} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", ...(guest ? { marginRight: 8 } : {}) }}><NavIcon name="search" size={24} color={stage.onNight} cut={stage.night} /></Pressable>;
  // Direct links and the cart continue straight to their own view.
  const browsing = !params.home && !params.cat && !params.family && !params.brand && !params.work && !params.need && !params.p && !params.level;
  if (browsing && !guest) return <>
    {picker}
    <Screen appBar="Services" tab scrollIdentity="service-directory" barTrailing={search} bottomClearance={bar ? 150 : 96} dock={bar}
      scene={({ bar: top, gutter }) => <OwnerCover testID="services-scene" bar={top} gutter={gutter} title="Services"
        image={<ScenePhoto src="/owner/care.webp" />} caption={car ? [car.make, car.model].filter(Boolean).join(" ") : undefined}
        action={car ? { label: "Choose car", icon: "swap", onPress: () => setCarPicker(true) } : null} />}>
      {trouble}
      {waiting ?? empty ?? <CareSection name="What does it need?">
        <ServiceMaterials services={all.map(s => ({ area: serviceArea(s), price: price(s) ?? "" }))}
          onCategory={(_, area) => go(areaPath(area))} />
      </CareSection>}
      <Panel><PanelRow title="Ask the studio" word="Message" onPress={() => router.navigate("/(tabs)/messages")} /></Panel>
    </Screen>
  </>;
  return <Screen appBar="Services" tab scrollIdentity={now.area} barTrailing={search} bottomClearance={bar ? 150 : 96} dock={bar}
    scene={({ bar: top, gutter }) => <ServicesAreaScene view={now} look={look} waiting={cars.waiting} tried={tried} gutter={gutter} bar={top} onArea={toArea} onTry={setTried} onSide={besideCar(cars.vehicles, car?.id, cars.choose)} />}>
    {trouble}
    {guest ? <Panel testID="guest-bar"><PanelRow object="club" title="Starting prices" sub="Sign in for your car’s price" word="Sign in" onPress={() => requireSignIn(router)} /></Panel> : null}
    {waiting ?? empty ?? <ServicesArea p={p} view={now} car={guest ? null : car?.model || null} paint={paint} colour={car?.color ?? null}
      onLevel={setLevel} onArea={toArea} onClub={() => router.navigate("/(tabs)/membership")}
      onTell={() => { const s = checkupService(all); if (s) router.push({ pathname: "/(tabs)/checkup", params: { serviceId: s.id } }); else { const check = all.find(needsFreeCheck); if (check) router.push({ pathname: "/(tabs)/visit", params: { services: check.id } }); else help("Garage check-up"); } }} />}
  </Screen>;
}
