// Work we order a product for: what it costs, half now, and a time once it is here. No bay and no day is held.
import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { FIRST_STUDIO_ID, orderPayment, type PriceBreakdown, type Service } from "@autodeck/core";
import { useAuth } from "../../../hooks/useAuth";
import { useOrder } from "../../../hooks/useOrder";
import { bookingExtras } from "../../../lib/booking-selection";
import { calculateServicePrice, getServiceCatalogue, supplyFor } from "../../../lib/catalogue-service";
import { kindOf, kindWords } from "../../../lib/services-area";
import { usePricingVehicle } from "../../../lib/vehicle-size";
import { CarPicker } from "../../../ui/CarPicker";
import { Dock, STEP_ROOM } from "../../../ui/Dock";
import { Choice, Facts } from "../../../ui/choices";
import { Panel, PanelRow, Section } from "../../../ui/floor";
import { Button, Loading, Notice, Screen, T, formatPlate, rupees } from "../../../ui/kit";
import { ObjectHeader } from "../../../ui/ObjectHeader";
import { HalfNowTerms } from "../../../ui/HalfNow";
import { VisitSteps } from "../../../ui/services/service-pieces";

export default function OrderScreen() {
  const params = useLocalSearchParams<{ serviceId: string; extras?: string; vehicleId?: string; notes?: string }>();
  // Work we have the things for can go first: then only the product is ordered here, and the rest gets its own time.
  const [apart, setApart] = useState(false);
  const all = [params.serviceId, ...(bookingExtras(params.extras) ?? [])], ordered = all.filter((id) => supplyFor(id) === "order");
  const [serviceId = params.serviceId, ...extraIds] = apart ? ordered : all, extrasKey = extraIds.join(",");
  const router = useRouter(), auth = useAuth(), cars = usePricingVehicle();
  const [menu, setMenu] = useState<Service[] | "failed" | null>(null), [tries, setTries] = useState(0);
  const [picked, setPicked] = useState<string | null>(params.vehicleId ?? null), [choosing, setChoosing] = useState(false);
  const [price, setPrice] = useState<{ key: string; breakdown: PriceBreakdown | null } | null>(null);
  const again = () => setTries((n) => n + 1), order = useOrder(again);
  useEffect(() => { let alive = true; setMenu(null); getServiceCatalogue().then((m) => { if (alive) setMenu(m); }, () => { if (alive) setMenu("failed"); }); return () => { alive = false; }; }, [tries]);

  const car = picked ? cars.vehicles.find((v) => v.id === picked) ?? null : cars.vehicle, size = car?.category ?? null;
  const key = JSON.stringify([serviceId, extrasKey, size, tries]);
  useEffect(() => {
    if (!serviceId || !size) return;
    let alive = true;
    calculateServicePrice(serviceId, size, extraIds, FIRST_STUDIO_ID).then((r) => { if (alive) setPrice({ key, breakdown: r.breakdown }); }, () => { if (alive) setPrice({ key, breakdown: null }); });
    return () => { alive = false; };
  }, [key]);

  if (auth.status === "loading" || menu === null) return <Loading label="Opening your order" />;
  if (auth.status !== "ready") return <Screen><Notice title="Sign in to order" body="Your account session could not be verified." action={<Button label="Sign in" onPress={() => router.push("/login")} />} /></Screen>;
  if (menu === "failed") return <Screen><Notice title="This did not load" body="Check your connection and try again." action={<Button icon="refresh" label="Try again" onPress={again} />} /></Screen>;
  const work = [serviceId, ...extraIds].map((id) => menu.find((s) => s.id === id)), service = work[0];
  if (!service || work.some((s) => !s)) return <Screen><Notice title="Not on the menu" body="This service may have been taken off." action={<Button kind="quiet" label="See services" onPress={() => router.navigate("/(tabs)/catalogue")} />} /></Screen>;

  const now = price?.key === key ? price : null, b = now?.breakdown ?? null, pay = b && b.total > 0 ? orderPayment(b.total, order.rules) : null;
  const ready = all.filter((id) => !ordered.includes(id)).flatMap((id) => menu.find((s) => s.id === id) ?? []), readyNames = ready.map((s) => s.name).join(" and ");
  return (
    <Screen bottomClearance={STEP_ROOM} header={<ObjectHeader object="layers" title="We order this for you" sub="You pick a time once it is here" />}
      dock={<Dock step testID="order-dock" price={pay ? rupees(pay.payNowPaise) : null} sub={pay ? `Now, of ${rupees(pay.totalPaise)}` : size ? "Getting your price" : null}
        note={order.problem ? <Notice title="Not ordered yet" body={order.problem} /> : null}
        main={{ label: `Pay ${order.rules.orderPercent}% now`, busy: order.busy, disabled: !pay || !car || !order.ready, onPress: () => { if (car && size && b) void order.place({ serviceId: service.id, extraIds, vehicleId: car.id, vehicleCategory: size, totalPaise: b.total, ...(apart && ready[0] ? { next: ready.map((s) => s.id) } : {}), ...(params.notes?.trim() ? { notes: params.notes.trim().slice(0, 500) } : {}) }); } }} />}>
      <CarPicker visible={choosing} cars={cars.vehicles} selectedId={car?.id ?? null} onPick={(id) => { setPicked(id); setChoosing(false); }} onAdd={() => router.push("/(tabs)/garage/add")} onClose={() => setChoosing(false)} />
      <Panel testID="order-work">
        <PanelRow object={kindWords(kindOf(service)).object} title={service.name} sub={work.length > 1 ? `With ${work.slice(1).map((s) => s?.name).join(", ")}` : service.brand} />
        {car ? <PanelRow object="garage" title={`${car.make} ${car.model}`} sub={formatPlate(car.registrationNumber)} {...(cars.vehicles.length > 1 ? { word: "Change", label: "Change car", onPress: () => setChoosing(true) } : {})} /> : null}
      </Panel>
      {ready.length && ordered.length ? <Section name="When do you want it?" testID="order-apart">
        <Choice title={`${readyNames} now`} sub={`${ordered.map((id) => menu.find((s) => s.id === id)?.name).join(" and ")} when it is here. Two visits.`} on={apart} onPress={() => setApart(true)} />
        <Choice title="Everything together" sub="One visit, once it is here" on={!apart} onPress={() => setApart(false)} />
      </Section> : null}
      {!car ? <Notice title="Add your car first" body="We price and order for your car." action={<Button label="Add a car" onPress={() => router.push("/(tabs)/garage/add")} />} />
        : !size ? <Notice title="Your car's size is missing" body="Add it once and every price fits your car." action={<Button label="Add car type" kind="quiet" onPress={() => router.push(`/(tabs)/garage/${car.id}`)} />} />
        : now && !b ? <Notice title="The price did not load" body="Check your connection and try again." action={<Button icon="refresh" label="Try again" onPress={again} />} /> : null}
      <Section name="How it goes"><VisitSteps steps={[{ title: "You pay half", line: "Then we order it for your car" }, { title: "It arrives at the studio", line: "We tell you the day we expect it, and when it is here" }, { title: "You pick your time", line: "Any free day that suits you" }]} /></Section>
      {pay && b ? <Section name="Price">
        <Facts testID="order-price" rows={[
          ...((b.addOns ?? []).length ? [{ label: service.name, value: rupees(b.basePrice + b.scopeAdjustment) }, ...b.addOns.map((x) => ({ label: x.name, value: rupees(x.price) }))] : []),
          b.tax > 0 ? { label: b.taxDescription, value: rupees(b.tax) } : null,
          { label: "Total", value: rupees(pay.totalPaise), strong: true }, { label: "Pay now", value: rupees(pay.payNowPaise) }, { label: "Before you take the car", value: rupees(pay.balancePaise) },
        ]} />
        <HalfNowTerms rules={order.rules} />
      </Section> : null}
      {!order.ready ? <T role="caption" tone="secondary">Checking our terms</T> : null}
    </Screen>
  );
}
