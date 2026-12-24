// What the studio checks before handover, from the same list staff use. Ticks appear as staff make them.
import { Text, View } from "react-native";
import { finalChecksForServices } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import { panelBox, Section } from "./floor";
import { T } from "./kit";
import { NavIcon } from "./NavIcon";

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
/** Staff read "customer's things"; the customer reads "your things". */
const forCustomer = (label: string) => label.replace(/^Customer's /, "Your ").replace(/customer's/g, "your");

export function FinalChecksPane({ services, ticks }: { services: Array<{ name: string; category: string }>; ticks: Record<string, { at: string }> | undefined }) {
  const checks = services.length ? finalChecksForServices(services) : [];
  if (checks.length === 0) return null;
  const done = checks.filter((c) => ticks?.[c.id]).length;
  return <Section name="Checked before handover" side={<T role="caption" tone="secondary">{`${done} of ${checks.length}`}</T>}>
    <View style={{ ...panelBox, paddingHorizontal: 12, paddingVertical: 8 }}>
      {checks.map((c) => {
        const t = ticks?.[c.id], label = forCustomer(c.label);
        return <View key={c.id} accessible accessibilityLabel={`${label}, ${t ? "checked" : "not yet"}`} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 32 }}>
          {t ? <NavIcon name="check" color={stage.ink} size={20} cut={stage.panel} /> : <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: stage.line }} />}
          <Text style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: 18, color: t ? stage.ink : stage.soft }}>{label}</Text>
          {t ? <T role="caption" tone="secondary">{clock(t.at)}</T> : null}
        </View>;
      })}
    </View>
  </Section>;
}
