// Staff edit the price of this job's lines (up or down) until a payment or invoice exists.
// A subtle pencil sits next to each price; there is no big edit button.
// The server re-checks everything. The catalogue and Sheet are not changed.
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { colors, spacing, radius, typography, Button } from "@autodeck/ui";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { rupeesToPaise } from "@autodeck/core";
import type { ApprovalRequest, ServiceJob } from "@autodeck/core";
import { setJobPrices } from "../lib/job-price-service";

const rupees = (p: number) => (p / 100).toFixed(2).replace(/\.00$/, "");

export function JobPriceEditor({ job, approvals }: { job: ServiceJob; approvals: ApprovalRequest[] }) {
  const j = job as ServiceJob & { invoiceId?: string; visitInvoiceId?: string; settlementKind?: string; offlineSettlement?: { appliedPaise: number; officeReturnDuePaise: number } };
  const partialPaid = job.paymentStatus === "partial" && (j.offlineSettlement?.appliedPaise ?? 0) > 0 && !j.offlineSettlement?.officeReturnDuePaise;
  const locked = (job.paymentStatus !== "unpaid" && !partialPaid) || ["DELIVERED", "CANCELLED"].includes(job.status) || !!j.invoiceId || !!j.visitInvoiceId || !!j.settlementKind;
  const [open, setOpen] = useState<string | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (locked) return null;

  const pb = job.priceBreakdown;
  const approved = approvals.filter((a) => a.status === "approved");
  const rows: { key: string; label: string; current: number }[] = [
    { key: "main", label: "Main service", current: pb.basePrice + pb.scopeAdjustment },
    ...pb.addOns.map((a) => ({ key: `a:${a.id}`, label: a.name, current: a.price })),
    ...approved.map((a) => ({ key: `x:${a.id}`, label: `${a.serviceName ?? "Added service"}${a.quantity > 1 ? ` (each, x${a.quantity})` : ""}`, current: a.unitPrice })),
  ];
  const input = { ...typography.body, color: colors.textPrimary, backgroundColor: colors.surfaceSunken, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, minHeight: 44 } as const;

  const parsed = rows.map((r) => {
    const raw = vals[r.key];
    if (raw === undefined || raw.trim() === "") return { ...r, next: null as number | null, bad: false };
    const p = rupeesToPaise(raw);
    return { ...r, next: p, bad: p === null };
  });
  const changed = parsed.filter((r) => r.next !== null && r.next !== r.current);
  const anyBad = parsed.some((r) => r.bad);
  const ok = changed.length > 0 && !anyBad && why.trim().length >= 3;

  async function save() {
    setBusy(true); setMsg(null);
    try {
      const main = changed.find((r) => r.key === "main");
      const addOns = changed.filter((r) => r.key.startsWith("a:")).map((r) => ({ id: r.key.slice(2), pricePaise: r.next as number }));
      const extras = changed.filter((r) => r.key.startsWith("x:")).map((r) => ({ approvalId: r.key.slice(2), unitPaise: r.next as number }));
      await setJobPrices({ jobId: job.id, reason: why.trim(), ...(main ? { mainPaise: main.next as number } : {}), ...(addOns.length ? { addOns } : {}), ...(extras.length ? { extras } : {}) });
      setOpen(null); setVals({}); setWhy(""); setMsg("Price updated.");
    } catch (e) { setMsg(readableErrorMessage(e instanceof Error ? e.message : undefined, "Not saved. Try again.") ?? "Not saved. Try again."); }
    finally { setBusy(false); }
  }

  if (open === null) {
    return (
      <View style={{ gap: spacing.xs }}>
        {rows.map((r) => (
          <View key={r.key} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ ...typography.caption, color: colors.textMuted }}>{r.label}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
              <Text style={{ ...typography.body, color: colors.textPrimary }}>Rs {rupees(r.current)}</Text>
              <Pressable onPress={() => setOpen(r.key)} accessibilityLabel={`Edit ${r.label} price`} hitSlop={8}>
                <Text style={{ fontSize: 14, color: colors.textMuted }}>✎</Text>
              </Pressable>
            </View>
          </View>
        ))}
        {msg ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{msg}</Text> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ ...typography.caption, color: colors.textMuted }}>Set the price you will charge. It applies to this job only. {partialPaid ? `The customer has already paid Rs ${rupees(j.offlineSettlement!.appliedPaise)}. Only a price increase is allowed; the difference is collected as the balance due.` : "It can go up or down until a payment or invoice exists."}</Text>
      {parsed.map((r) => (
        <View key={r.key} style={{ gap: spacing.xs }}>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>{r.label} (now Rs {rupees(r.current)})</Text>
          <TextInput value={vals[r.key] ?? ""} onChangeText={(t) => setVals((v) => ({ ...v, [r.key]: t }))} placeholder={rupees(r.current)} keyboardType="decimal-pad" style={input} accessibilityLabel={`${r.label} price in rupees`} autoFocus={r.key === open} />
          {r.bad ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Enter an amount in rupees.</Text> : null}
        </View>
      ))}
      <TextInput value={why} onChangeText={setWhy} placeholder="Reason (kept in the audit log)" style={input} accessibilityLabel="Reason for the price change" />
      <Button label="Save prices" onPress={() => void save()} loading={busy} disabled={!ok || busy} />
      <Button label="Cancel" variant="secondary" size="md" onPress={() => { setOpen(null); setMsg(null); }} />
      {msg ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{msg}</Text> : null}
    </View>
  );
}
