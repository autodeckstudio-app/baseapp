// The bills of one visit. Each opens in place: who it is from and for, every line, and the total.
import { useState } from "react";
import { View } from "react-native";
import type { VisitInvoiceRead } from "@autodeck/core";
import { Facts } from "./choices";
import { Panel, PanelRow, Section } from "./floor";
import { T, rupees } from "./kit";
import { VisitInvoicePdf } from "./VisitInvoicePdf";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

function Bill({ i }: { i: VisitInvoiceRead }) {
  const from = i.issuerSnapshot;
  return <View style={{ gap: 10 }}>
    <Facts rows={[
      ...i.components.flatMap((c) => c.lineItems.map((l) => ({ label: l.quantity === 1 ? l.description : `${l.quantity} x ${l.description}`, value: rupees(l.total) }))),
      { label: "Subtotal", value: rupees(i.subtotalPaise) },
      !!i.discountPaise && { label: "Discount", value: `-${rupees(i.discountPaise)}` },
      i.taxPaise > 0 && { label: "Tax", value: rupees(i.taxPaise) },
      !!i.roundOffPaise && { label: "Round off", value: rupees(i.roundOffPaise) },
      { label: "Bill total", value: rupees(i.totalPaise), strong: true },
    ]} />
    <Facts rows={[{ label: "For", value: [i.customerSnapshot.name, i.vehicleSnapshot.registrationNumber] }, { label: "From", value: from ? [from.tradeName, from.address, from.phone, ...(from.gstin ? [`GSTIN ${from.gstin}`] : [])].filter(Boolean) : "Not recorded" }]} />
    {i.originalCovered ? <T role="caption" tone="secondary">Included in your plan. No new charge.</T> : <VisitInvoicePdf invoiceId={i.id} />}
  </View>;
}

export function VisitInvoices({ invoices, initiallyOpen = false }: { invoices: VisitInvoiceRead[]; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState<string | null>(initiallyOpen ? invoices[0]?.id ?? null : null);
  if (!invoices.length) return null;
  return <Section name={invoices.length === 1 ? "Your bill" : "Your bills"}>
    {invoices.map((i) => <View key={i.id} style={{ gap: 10 }}>
      <Panel><PanelRow object="document" title={`Bill ${i.invoiceNumber}`} sub={day(i.issuedAt)} value={open === i.id ? null : rupees(i.totalPaise)} word={open === i.id ? "Close" : "Open"} onPress={() => setOpen(open === i.id ? null : i.id)} /></Panel>
      {open === i.id ? <Bill i={i} /> : null}
    </View>)}
  </Section>;
}
