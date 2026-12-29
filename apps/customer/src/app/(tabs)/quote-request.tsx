// Ask for a price: one or two questions that fit the work, then the office sends the price to "Your quotes".
// Nothing is booked here. Garage work never comes this way: it starts with a free look at the car.
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { FIRST_STUDIO_ID, priceQuestions, priceQuestionsFor, priceRequestText, pricedByRequest, type PriceQuestions, type Service } from "@autodeck/core";
import { useExperienceTheme } from "@autodeck/ui/native";
import { useAuth } from "../../hooks/useAuth";
import { BRAND_ENQUIRIES } from "../../lib/brand-enquiries";
import { getServiceCatalogue } from "../../lib/catalogue-service";
import { quoteOperationId, requestReferenceQuote, requestServiceQuote, type CustomerQuote } from "../../lib/service-quote";
import { customerErrorCopy } from "../../lib/server-error";
import { needsFreeCheck } from "../../lib/service-cart";
import { usePricingVehicle } from "../../lib/vehicle-size";
import { CarPicker } from "../../ui/CarPicker";
import { CarThumb } from "../../ui/CarThumb";
import type { FloatingObjectName } from "../../ui/FloatingObject";
import { ObjectHeader } from "../../ui/ObjectHeader";
import { Button, Field, Loading, Notice, Screen, T, formatPlate } from "../../ui/kit";

type Asked = { title: string; questions: PriceQuestions; object: FloatingObjectName; send: (id: string, vehicleId: string, text: string) => Promise<CustomerQuote & { alreadyRequested?: boolean }> };

function askedFor(service: Service | undefined, referenceKey: string): Asked | null {
  if (service && pricedByRequest(service)) return {
    title: service.name, questions: priceQuestionsFor(service), object: service.customerMenu?.home === "paint" ? "ceramic" : service.customerMenu?.home === "detailing" ? "surface" : "layers",
    send: (id, vehicleId, answers) => requestServiceQuote(id, FIRST_STUDIO_ID, { serviceId: service.id, productKey: (service as { productKey?: string }).productKey ?? null, vehicleId, coverage: `${service.name}\n${answers}` }),
  };
  const range = BRAND_ENQUIRIES.find((x) => x.key === referenceKey);
  if (!range) return null;
  return {
    title: range.name, questions: priceQuestions(range.surface === "colour-ppf" ? "colour-film" : range.group === "ppf" ? "film" : "ceramic"), object: "ceramic",
    send: (id, vehicleId, text) => requestReferenceQuote(id, FIRST_STUDIO_ID, range.key, vehicleId, text),
  };
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useExperienceTheme();
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} aria-checked={on} accessibilityState={{ checked: on }} hitSlop={4} onPress={onPress}
      style={({ pressed }) => ({ minHeight: 40, justifyContent: "center", paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: on ? colors.accent : colors.borderSubtle, backgroundColor: on ? colors.accentHaze : colors.surface, opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: on ? "600" : "500", color: colors.textPrimary }}>{label}</Text>
    </Pressable>
  );
}

export default function AskForPrice() {
  const router = useRouter(), auth = useAuth(), car = usePricingVehicle();
  const { colors } = useExperienceTheme();
  const params = useLocalSearchParams<{ serviceId?: string; referenceKey?: string }>();
  const serviceId = params.serviceId ?? "", referenceKey = params.referenceKey ?? "";
  const [services, setServices] = useState<Service[] | null>(null), [failed, setFailed] = useState(false), [tries, setTries] = useState(0);
  const [picked, setPicked] = useState<Record<string, string>>({}), [words, setWords] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState<"sent" | "already" | null>(null);
  const [cars, setCars] = useState(false);
  const request = useRef({ key: "", id: "" });

  useEffect(() => {
    let alive = true;
    setFailed(false);
    void getServiceCatalogue().then((all) => { if (alive) setServices(all); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [tries]);
  useEffect(() => { setPicked({}); setWords(""); setError(""); setDone(null); }, [serviceId, referenceKey]);

  const service = services?.find((s) => s.id === serviceId && s.active);
  const garage = !!service && needsFreeCheck(service);
  useEffect(() => { if (garage) router.replace({ pathname: "/(tabs)/visit", params: { services: serviceId } }); }, [garage, serviceId]);

  if (auth.status === "loading" || garage) return <Loading label="Opening" />;
  if (failed) return <Screen appBar="Ask for a price"><Notice title="This could not load" body="Check your connection and try again." action={<Button kind="quiet" label="Try again" onPress={() => setTries((n) => n + 1)} />} /></Screen>;
  if (!services) return <Loading label="Opening" />;
  const asked = askedFor(service, referenceKey);
  if (!asked) return <Screen appBar="Ask for a price"><Notice title="Choose a service first" body="Open the one you like, then ask for its price." action={<Button kind="quiet" label="See services" onPress={() => router.navigate("/(tabs)/catalogue")} />} /></Screen>;
  if (auth.status !== "ready" || !auth.customerDocId) return <Screen appBar="Ask for a price"><Notice title="Use your customer account" body="Prices are sent to the customer who asked." action={<Button kind="quiet" label="Your account" onPress={() => router.navigate("/(tabs)/profile")} />} /></Screen>;

  const vehicle = car.vehicle, text = priceRequestText(asked.questions, picked, words);
  async function send() {
    if (!asked || !vehicle || !text || busy) return;
    // The same answers sent twice stay one request; changed answers are a new one.
    const key = JSON.stringify([serviceId, referenceKey, vehicle.id, text]);
    if (request.current.key !== key) request.current = { key, id: quoteOperationId() };
    setBusy(true); setError("");
    try { const r = await asked.send(request.current.id, vehicle.id, text); setDone(r.alreadyRequested ? "already" : "sent"); }
    catch (e) { setError(customerErrorCopy(e instanceof Error ? e.message : "", "Your request was not sent. Try again; it will not be sent twice.")); }
    finally { setBusy(false); }
  }

  if (done) return (
    <Screen appBar="Ask for a price" header={<ObjectHeader object="document" title={done === "sent" ? "Sent to the studio" : "You already asked"} sub={asked.title} />}>
      <T tone="secondary">{done === "sent" ? "We send your price here in the app. You say yes before any work starts." : "Your first request is still open for this car. The price comes to the same place."}</T>
      <Button label="See my requests" onPress={() => router.navigate("/(tabs)/quotes")} />
    </Screen>
  );
  return (
    <Screen appBar="Ask for a price" header={<ObjectHeader object={asked.object} title={asked.title} sub="A few taps, then we send your price" />}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, padding: 8, paddingRight: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surface }}>
        {vehicle ? <CarThumb car={vehicle} height={44} width={64} radius={12} /> : null}
        <View style={{ flex: 1, minWidth: 0, paddingLeft: vehicle ? 0 : 8 }}>
          <T role="bodyStrong">{vehicle ? [vehicle.make, vehicle.model].filter(Boolean).join(" ") : "Which car is it for?"}</T>
          {vehicle ? <T role="caption" tone="secondary">{formatPlate(vehicle.registrationNumber)}</T> : null}
        </View>
        <Button kind="quiet" label={vehicle ? "Change" : "Add a car"} onPress={() => (car.vehicles.length ? setCars(true) : router.push("/(tabs)/garage/add"))} />
      </View>
      <CarPicker visible={cars} cars={car.vehicles} selectedId={vehicle?.id ?? null} onPick={car.choose} onAdd={() => router.push("/(tabs)/garage/add")} onClose={() => setCars(false)} />
      {asked.questions.pick.map((q) => (
        <View key={q.key} accessibilityRole="radiogroup" accessibilityLabel={q.ask} style={{ gap: 10 }}>
          <T role="caption" style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }}>{q.ask}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {q.choices.map((c) => <Choice key={c} label={c} on={picked[q.key] === c} onPress={() => setPicked((old) => ({ ...old, [q.key]: c }))} />)}
          </View>
        </View>
      ))}
      <Field label={asked.questions.pick.length ? `${asked.questions.write.ask} (optional)` : asked.questions.write.ask} value={words} onChangeText={setWords} placeholder={asked.questions.write.example} maxLength={500} />
      {error ? <Notice title="Not sent" body={error} /> : null}
      <Button label="Ask for a price" busy={busy} disabled={!vehicle || !text} onPress={() => void send()} />
    </Screen>
  );
}
