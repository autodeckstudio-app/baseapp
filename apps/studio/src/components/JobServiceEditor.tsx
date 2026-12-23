// Staff change the main service on this job before work, payment or invoice.
// A quiet "Change" sits next to the service name; there is no big button.
// The server re-checks everything and prices it. Only this job changes: the
// catalogue and the price sheet are never touched.
import { L } from "../lib/language";
import { useRef, useState } from "react";
import { Pressable, Text, TextInput, TouchableOpacity, View } from "react-native";
import { colors, spacing, radius, typography, Button } from "@autodeck/ui";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { rupeesToPaise } from "@autodeck/core";
import type { Service, ServiceJob } from "@autodeck/core";
import { changeJobService } from "../lib/job-price-service";
import { previewServicePrice } from "../lib/walkin-service";
import { usePublishedServices } from "../hooks/usePublishedServices";
import { pickList } from "../lib/pick-list";

const rupees = (p: number) => (p / 100).toFixed(2).replace(/\.00$/, "");
const OPEN = ["PENDING_VEHICLE", "STANDBY", "VEHICLE_RECEIVED"];

/** Hidden, not disabled, whenever the server would refuse for a reason visible on the job itself. */
export function serviceChangeLocked(job: ServiceJob): boolean {
  const j = job as ServiceJob & { invoiceId?: string; visitInvoiceId?: string; settlementKind?: string; visitId?: string; cashReconciliationId?: string; offlineSettlement?: unknown; combinedPayment?: unknown };
  return job.paymentStatus !== "unpaid" || !!j.invoiceId || !!j.visitInvoiceId || !!j.settlementKind || !!j.visitId || !!j.cashReconciliationId || !!j.offlineSettlement || !!j.combinedPayment
    || ["DELIVERED", "CANCELLED"].includes(job.status) || !OPEN.includes(job.status) || Object.keys(job.finalChecks ?? {}).length > 0;
}

export function JobServiceEditor({ job, serviceName, owner, tenantId }: { job: ServiceJob; serviceName: string | null; owner: string | null; tenantId: string | null }) {
  const [open, setOpen] = useState(false);
  const catalogue = usePublishedServices(owner, tenantId, open);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Service | null>(null);
  const [catalogPaise, setCatalogPaise] = useState<number | null>(null);
  const [price, setPrice] = useState("");
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const pickedId = useRef<string | null>(null);
  if (serviceChangeLocked(job)) return null;

  const choices = catalogue.services.filter((s) => s.id !== job.serviceId && s.active && s.priceOnRequest !== true && s.catalogueEntryKind !== "enquiry" && !s.customerMenu?.bookingMode);
  const typed = price.trim() === "" ? null : rupeesToPaise(price);
  const badPrice = price.trim() !== "" && typed === null;
  const ok = !!picked && catalogue.isCurrent() && choices.some((s) => s.id === picked.id) && !badPrice && why.trim().length >= 3 && !busy;
  const input = { ...typography.body, color: colors.textPrimary, backgroundColor: colors.surfaceSunken, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, minHeight: 44 } as const;

  function reset() { pickedId.current = null; setOpen(false); setPicked(null); setCatalogPaise(null); setPrice(""); setWhy(""); setQuery(""); }

  function pick(s: Service) {
    pickedId.current = s.id; setPicked(s); setCatalogPaise(null); setPrice(""); setMsg(null);
    // Prefill from the server's own pricing engine for this car; never computed here.
    void previewServicePrice(s.id, job.priceBreakdown.vehicleCategory).then((r) => {
      const p = r.breakdown.basePrice + r.breakdown.scopeAdjustment;
      if (pickedId.current === s.id) { setCatalogPaise(p); setPrice((cur) => (cur.trim() === "" ? rupees(p) : cur)); }
    }).catch(() => undefined);
  }

  async function save() {
    if (!picked) return;
    setBusy(true); setMsg(null);
    try {
      // An untouched prefill is the catalogue price: let the server price it.
      const pricePaise = typed !== null && typed !== catalogPaise ? typed : undefined;
      await changeJobService({ jobId: job.id, serviceId: picked.id, reason: why.trim(), expectedUpdatedAt: job.updatedAt, ...(pricePaise !== undefined ? { pricePaise } : {}) });
      reset(); setMsg("Service changed.");
    } catch (e) { setMsg(readableErrorMessage(e instanceof Error ? e.message : undefined, "Not saved. Try again.") ?? "Not saved. Try again."); }
    finally { setBusy(false); }
  }

  if (!open) {
    return (
      <View style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>Service</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexShrink: 1 }}>
            <Text style={{ ...typography.body, color: colors.textPrimary, flexShrink: 1 }} numberOfLines={1}>{serviceName ?? job.lines?.[0]?.name ?? "Service"}</Text>
            <Pressable onPress={() => { setOpen(true); setMsg(null); }} accessibilityRole="button" accessibilityLabel="Change service" hitSlop={8}>
              <Text style={{ ...typography.caption, color: colors.textMuted, textDecorationLine: "underline" }}><L>Change</L></Text>
            </Pressable>
          </View>
        </View>
        {msg ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{msg}</Text> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ ...typography.captionMedium, color: colors.textSecondary }}>Change service</Text>
      <Text style={{ ...typography.caption, color: colors.textMuted }}>Only this job changes. The catalogue and price sheet are not touched.</Text>
      <Text style={{ ...typography.caption, color: colors.textMuted }}>New service</Text>
      {choices.length > 6 ? <TextInput value={query} onChangeText={setQuery} placeholder="Find a service, e.g. foam" style={input} accessibilityLabel="Find a service" /> : null}
      {catalogue.loading ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Checking the accepted service list…</Text> : null}
      {catalogue.error ? <><Text style={{ ...typography.caption, color: colors.textMuted }}>{catalogue.error}</Text><Button label="Refresh services" variant="secondary" size="md" onPress={catalogue.refresh} /></> : null}
      <View style={{ gap: spacing.xs }}>
        {pickList(choices, query, picked?.id ?? null).map((s) => {
          const selected = picked?.id === s.id;
          return (
            <TouchableOpacity key={s.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => pick(s)}
              style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: selected ? colors.accent : colors.border, backgroundColor: selected ? colors.accentMuted : colors.surface }}>
              <Text style={{ ...typography.body, color: selected ? colors.accentPressed : colors.textPrimary }} numberOfLines={1}>{s.name}</Text>
            </TouchableOpacity>
          );
        })}
        {choices.length > 6 && query.trim() && pickList(choices, query, null).length === 0 ? <Text style={{ ...typography.caption, color: colors.textMuted }}>No service matches “{query.trim()}”.</Text> : null}
      </View>
      {picked ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>New price{catalogPaise !== null ? ` (catalogue ₹${rupees(catalogPaise)} for this car)` : " (leave empty for the catalogue price)"}</Text>
          <TextInput value={price} onChangeText={setPrice} placeholder={catalogPaise !== null ? rupees(catalogPaise) : "Catalogue price"} keyboardType="decimal-pad" style={input} accessibilityLabel="New price in rupees" />
          {badPrice ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Enter an amount in rupees.</Text> : null}
        </View>
      ) : null}
      <TextInput value={why} onChangeText={setWhy} placeholder="Reason (kept in the audit log)" style={input} accessibilityLabel="Reason for the service change" />
      <Button label="Change service" onPress={() => void save()} loading={busy} disabled={!ok} />
      <Button label="Cancel" variant="secondary" size="md" onPress={() => { reset(); setMsg(null); }} />
      {msg ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{msg}</Text> : null}
    </View>
  );
}
