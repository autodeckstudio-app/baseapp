// Buy and sell on one page: your own cars for sale first, then every car the studio shows, with "Sell my car" always at hand.
import { useMemo, useState } from "react";
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { CarListingView } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import { useAuth } from "../hooks/useAuth";
import { filterCars } from "../lib/car-filters";
import { carPriceText } from "../lib/cars-home";
import { inr, kmLabel } from "../lib/carsale-service";
import { Dock, DOCK_ROOM } from "./Dock";
import { FloatingObject } from "./FloatingObject";
import { panelBox, Panel, PanelRow, Section } from "./floor";
import { SelectField } from "./inputs";
import { Button, LinkAction, Notice, Screen, Skeleton, T } from "./kit";
import { NavIcon } from "./NavIcon";
import { ObjectHeader } from "./ObjectHeader";
import { StatePanel } from "./StatePanel";

const STATE: Record<string, string> = { pending: "Waiting for review", live: "On sale", reserved: "Reserved", sold: "Sold", rejected: "Not approved", expired: "Time over", draft: "Draft" };
const BUDGETS = [
  { id: "any", label: "Any budget", max: Infinity },
  { id: "5", label: "Under ₹5 lakh", max: 500000 * 100 },
  { id: "10", label: "Under ₹10 lakh", max: 1000000 * 100 },
  { id: "20", label: "Under ₹20 lakh", max: 2000000 * 100 },
];
const word = (s: string) => (/^(suv|muv|cng)$/.test(s) ? s.toUpperCase() : s.charAt(0).toUpperCase() + s.slice(1));
const any = (label: string, list: string[]) => [{ value: "", label }, ...list.map((v) => ({ value: v, label: word(v) }))];
const FUELS = any("Any fuel", ["petrol", "diesel", "cng", "electric", "hybrid"]);
const BODIES = any("Any body type", ["hatchback", "sedan", "suv", "muv", "coupe", "other"]);
const SORTS = [{ value: "new", label: "Newest first" }, { value: "low", label: "Price: low to high" }, { value: "high", label: "Price: high to low" }];
type Sort = "new" | "low" | "high";
/** A short list needs no search box. */
const LONG = 5;

function Photo({ car, style }: { car: CarListingView; style: object }) {
  return car.photoUrls[0] ? <Image source={{ uri: car.photoUrls[0] }} accessibilityIgnoresInvertColors resizeMode="cover" style={style} />
    : <View accessibilityLabel="No photo" style={[style, { alignItems: "center", justifyContent: "center", backgroundColor: stage.plain }]}><FloatingObject name="garage" size={44} /></View>;
}

/** One car for sale: the photo, its name and the price. */
function CarCard({ car, price, onPress }: { car: CarListingView; price: string; onPress: () => void }) {
  const facts = [car.year, car.fuel ? word(car.fuel) : null, kmLabel(car.kmDriven)].filter(Boolean).join(", ");
  return <Pressable accessibilityRole="button" accessibilityLabel={`${car.year} ${car.make} ${car.model}, ${price}`} onPress={onPress} style={({ pressed }) => ({ ...panelBox, overflow: "hidden", opacity: pressed ? 0.85 : 1 })}>
    <Photo car={car} style={{ width: "100%", aspectRatio: 16 / 9 }} />
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 19, fontWeight: "500", color: stage.ink }}>{`${car.make} ${car.model}`}</Text>
        <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: stage.soft }}>{car.status === "reserved" ? `Reserved, ${facts}` : facts}</Text>
      </View>
      <Text style={{ flexShrink: 0, fontSize: 15, lineHeight: 20, fontWeight: "600", color: stage.ink }}>{price}</Text>
    </View>
  </Pressable>;
}

export function CarsHub({ all, mine, error, mineError = false, onRetry, onOpen, onSell }: { all: CarListingView[] | null; mine: CarListingView[]; error: boolean; mineError?: boolean; onRetry: () => void; onOpen: (id: string) => void; onSell: () => void }) {
  const signedIn = useAuth().status === "ready";
  const [query, setQuery] = useState(""), [open, setOpen] = useState(false);
  const [fuel, setFuel] = useState<string | null>(null), [body, setBody] = useState<string | null>(null);
  const [budget, setBudget] = useState("any"), [sort, setSort] = useState<Sort>("new");
  const shown = useMemo(() => filterCars(all ?? [], { query, fuel, body, maxPrice: BUDGETS.find((b) => b.id === budget)?.max ?? Infinity, sort }), [all, query, fuel, body, budget, sort]);
  const filtering = query.trim() !== "" || fuel !== null || body !== null || budget !== "any";
  const clear = () => { setQuery(""); setFuel(null); setBody(null); setBudget("any"); };
  const many = (all?.length ?? 0) >= LONG;
  return <Screen header={<ObjectHeader object="garage" title="Buy and sell" sub="The studio checks every listing" />} bottomClearance={DOCK_ROOM} dock={<Dock price={null} sub="Add photos and your price" main={{ label: "Sell my car", onPress: onSell }} />}>
    {mineError ? <Notice title="Your listings did not load" body="Check your connection before sending one again." action={<Button kind="quiet" label="Try again" onPress={onRetry} />} /> : null}
    {mine.length ? <Section name="Your cars for sale"><Panel>{mine.map((l) => <PanelRow key={l.id} mark={<Photo car={l} style={{ width: 60, height: 44, borderRadius: 10 }} />} title={`${l.year} ${l.make} ${l.model}`} sub={[STATE[l.status] ?? l.status, l.status === "rejected" ? l.rejectionReason : null].filter(Boolean).join(". ")} value={carPriceText(l, signedIn, inr)} onPress={() => onOpen(l.id)} />)}</Panel></Section> : null}
    {error ? <Notice title="Cars did not load" body="Check your connection and try again." action={<Button kind="quiet" label="Try again" onPress={onRetry} />} /> : null}
    {!all && !error ? <View accessibilityLabel="Loading" style={{ gap: 12 }}><Skeleton height={210} /><Skeleton height={210} /></View> : null}
    {all && !all.length ? <StatePanel compact icon="garage" title="No cars for sale yet" body="New cars show here first." /> : null}
    {many ? <View style={{ gap: 10 }}>
      <View style={{ ...panelBox, borderRadius: 22, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 14 }}>
        <NavIcon name="search" color={stage.soft} size={18} cut="transparent" />
        <TextInput accessibilityLabel="Search cars" value={query} onChangeText={setQuery} placeholder="Make, model, year or area" placeholderTextColor={stage.soft} autoCapitalize="none" maxLength={60} style={{ flex: 1, minWidth: 0, color: stage.ink, fontSize: 16, paddingVertical: 8, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}) }} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingBottom: 4 }}>
        {BUDGETS.slice(1).map((b) => { const on = budget === b.id; return <Pressable key={b.id} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={4} onPress={() => setBudget(on ? "any" : b.id)} style={{ ...panelBox, minHeight: 38, borderRadius: 19, paddingHorizontal: 14, justifyContent: "center", ...(on ? { backgroundColor: stage.ink } : {}) }}><Text style={{ fontSize: 13, fontWeight: "500", color: on ? stage.onNight : stage.ink }}>{b.label}</Text></Pressable>; })}
      </ScrollView>
      {open ? <View style={{ gap: 10 }}>
        <SelectField label="Car fuel" value={fuel ?? ""} onChange={(v) => setFuel(v || null)} options={FUELS} />
        <SelectField label="Car body type" value={body ?? ""} onChange={(v) => setBody(v || null)} options={BODIES} />
        <SelectField label="Sort cars" value={sort} onChange={(v) => setSort(v as Sort)} options={SORTS} />
      </View> : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <T role="caption" tone="secondary">{`${shown.length} ${shown.length === 1 ? "car" : "cars"}`}</T>
        <View style={{ flexDirection: "row", gap: 16 }}>
          {filtering ? <LinkAction label="Clear all" onPress={clear} /> : null}
          <LinkAction label={open ? "Fewer filters" : "More filters"} onPress={() => setOpen(!open)} />
        </View>
      </View>
    </View> : null}
    {all?.length && !shown.length ? <StatePanel compact icon="search" title="No cars match" body="Try a wider budget." action={<Button kind="quiet" label="Clear" onPress={clear} />} /> : null}
    {shown.length ? <View style={{ gap: 12 }}>{shown.map((l) => <CarCard key={l.id} car={l} price={carPriceText(l, signedIn, inr, "Ask price")} onPress={() => onOpen(l.id)} />)}</View> : null}
    <T role="caption" tone="secondary">AutoDeck helps buyers and sellers meet. The sale, papers and transfer are between the two of them.</T>
  </Screen>;
}
