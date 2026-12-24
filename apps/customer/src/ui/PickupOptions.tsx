import { Choice, Choices } from "./choices";

export type PickupOption = "pickup" | "drop" | "both";
const WAYS: ReadonlyArray<{ value: PickupOption | null; title: string; sub?: string }> = [
  { value: null, title: "I bring it" },
  { value: "both", title: "Pick it up and drop it back" },
  { value: "pickup", title: "Only pick it up", sub: "You collect it at the studio" },
  { value: "drop", title: "Only drop it back", sub: "You bring it to the studio" },
];
/** How the car travels. `price` is the server's fee for the chosen way, once it is known. */
export function PickupOptions({ value, price, onChange }: { value: PickupOption | null; price?: string | null; onChange: (value: PickupOption | null) => void }) {
  return <Choices label="How does the car come?">{WAYS.map((w) => <Choice key={w.title} title={w.title} sub={w.sub ?? null} value={value === w.value && w.value ? price ?? null : null} on={value === w.value} onPress={() => onChange(w.value)} />)}</Choices>;
}
