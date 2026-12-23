import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { InventoryItem } from "@autodeck/core";
import { colors, spacing, typography, Button, TextInput } from "@autodeck/ui";
import { listJobUses, listMaterials, parseQty, recordUse, UNIT_LABEL, type MaterialUse } from "../lib/materials-service";

// "Materials used" on the job's Work tab: staff note film, chemicals and parts taken for this car.
// Each entry takes the amount off the office's stock count at once.
export function JobMaterials({ jobId, studioId, locked }: { jobId: string; studioId: string; locked: boolean }) {
  const [items, setItems] = useState<InventoryItem[] | null>(null);
  const [uses, setUses] = useState<MaterialUse[]>([]);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [qty, setQty] = useState("");
  const [wasted, setWasted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const list = await listMaterials(studioId);
      // Store goods are sold, not used up; the Counter handles them.
      setItems(list.filter((i) => i.category !== "RETAIL"));
      setUses(await listJobUses(studioId, list, jobId));
    } catch { setLoadError(true); setItems([]); }
  }, [studioId, jobId]);
  useEffect(() => { void load(); }, [load]);

  const chosen = items?.find((i) => i.id === pick) ?? null;
  const unit = chosen ? UNIT_LABEL[chosen.unit] ?? chosen.unit.toLowerCase() : "";

  async function save() {
    if (!chosen) { setMsg("Choose what you used."); return; }
    const n = parseQty(qty);
    if (n === null) { setMsg("Enter how much, like 12 or 2.5."); return; }
    if (n > chosen.stockQty) { setMsg(`Only ${chosen.stockQty} ${unit} left. Tell the office.`); return; }
    setBusy(true); setMsg(null);
    try {
      const left = await recordUse({ itemId: chosen.id, qty: n, jobId, wasted });
      setQty(""); setPick(null); setWasted(false); setOpen(false);
      setMsg(`Saved. ${left} ${unit} left.`);
      await load();
    } catch (err) {
      setMsg(err instanceof Error && /Insufficient/.test(err.message) ? "Not enough in stock. Tell the office." : "Could not save. Try again.");
    } finally { setBusy(false); }
  }

  if (items === null) return null;
  if (!loadError && items.length === 0 && uses.length === 0) return null; // office has not set up stock yet

  const chip = (on: boolean) => ({ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.accent : colors.divider, backgroundColor: on ? "rgba(236,134,56,.12)" : "transparent" });

  return (
    <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
      <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>Materials used</Text>
      {loadError ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Stock list unavailable right now.</Text> : null}
      {uses.length === 0 && !loadError ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Nothing noted yet.</Text> : null}
      {uses.map((u, i) => (
        <View key={`${u.itemId}-${u.at}-${i}`} style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
          <Text style={{ ...typography.body, color: colors.textPrimary, flex: 1 }}>{u.name}{u.wasted ? " · wasted" : ""}</Text>
          <Text style={{ ...typography.body, color: colors.textPrimary }}>{u.qty} {UNIT_LABEL[u.unit] ?? u.unit.toLowerCase()}</Text>
        </View>
      ))}
      {msg && !open ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{msg}</Text> : null}
      {locked || loadError || items.length === 0 ? null : !open ? (
        <Button label="Add material" onPress={() => { setOpen(true); setMsg(null); }} />
      ) : (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {items.map((i) => (
              <Pressable key={i.id} accessibilityRole="radio" accessibilityState={{ selected: pick === i.id }} onPress={() => setPick(i.id)} style={chip(pick === i.id)}>
                <Text style={{ ...typography.caption, color: colors.textPrimary }}>{i.name}</Text>
              </Pressable>
            ))}
          </View>
          {chosen ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{chosen.stockQty} {unit} in stock</Text> : null}
          <TextInput label={unit ? `How much (${unit})` : "How much"} keyboardType="decimal-pad" value={qty} onChangeText={setQty} />
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: wasted }} onPress={() => setWasted((w) => !w)} style={{ ...chip(wasted), alignSelf: "flex-start" }}>
            <Text style={{ ...typography.caption, color: colors.textPrimary }}>Wasted, not used on the car</Text>
          </Pressable>
          {msg ? <Text style={{ ...typography.caption, color: colors.error }}>{msg}</Text> : null}
          <Button label="Save" loading={busy} disabled={busy} onPress={() => void save()} />
          <Button label="Cancel" onPress={() => { setOpen(false); setMsg(null); }} />
        </View>
      )}
    </View>
  );
}
