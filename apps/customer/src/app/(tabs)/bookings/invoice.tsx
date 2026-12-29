import { ObjectHeader } from "../../../ui/ObjectHeader";
import {useExperienceTheme} from "@autodeck/ui/native";
import { useState, useEffect } from "react";
import { Linking, Platform, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { problemHref } from "../../../lib/problem-report";
import { doc, getDoc } from "firebase/firestore";
import type { Customer, Invoice, Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { useAuth } from "../../../hooks/useAuth";
import { listenToInvoice, listenToInvoiceByNumber, listenToInvoiceForJob } from "../../../lib/invoice-service";
import { listOwnerKey } from "../../../lib/owner-key";
import { invoiceShareText, whatsappShareUrl } from "../../../lib/invoice-share";
import { billLeftPaise, buildInvoiceHtml, gstSplit, invoiceIsPaid, serviceLabel } from "../../../lib/invoice-display";
import { downloadInvoiceWeb, getInvoicePdfUrl } from "../../../lib/invoice-download";
import { getServiceCatalogue } from "../../../lib/catalogue-service";
import { db } from "../../../lib/firebase";
import { STUDIO_INFO } from "../../../lib/studio-info";
import { Button, Chip, Pane, Loading, Notice, Screen, T, rupees } from "../../../ui/kit";
import { amountInWords } from "../../../lib/amount-words";
import { InvoiceExportAction } from "../../../ui/InvoiceExportAction";
import { HorizonInvoice } from "../../../ui/HorizonInvoice";
import { findMyInvoice, getMyVisitInvoice } from "../../../lib/my-invoice-service";
import { VisitInvoices } from "../../../ui/VisitInvoices";
import type { VisitInvoiceRead } from "@autodeck/core";

// Ivory invoice palette: off-white paper, one orange accent, thin separators.


function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function InvoiceScreen() {
  // Canonical entry: ?invoiceId=<exact invoice>. jobId/tenantId/customerId is
  // the legacy form, still honoured for old links.
  const { invoiceId, number, jobId, tenantId, customerId, returnTo } = useLocalSearchParams<{
    invoiceId?: string;
    returnTo?: string;
    number?: string;
    jobId: string;
    tenantId: string;
    customerId: string;
  }>();
  const router = useRouter();
  const {colors,name}=useExperienceTheme();
  const IVORY=name==="light"?"#F5F8FC":"#202F42",INK=colors.textPrimary,INK_SOFT=colors.textSecondary,ACCENT=colors.textPrimary,HAIRLINE=colors.borderSubtle;
  const originBack = returnTo === "home" ? () => router.navigate("/(tabs)") : undefined;
  const auth = useAuth();
  const compact=useWindowDimensions().width<600;
  const [retryTick,setRetryTick] = useState(0);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [visitInvoice, setVisitInvoice] = useState<VisitInvoiceRead | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [catalogue, setCatalogue] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  useEffect(() => {
    let alive=true;const onData = (inv: Invoice | null) => { if(!alive)return;setError(null); setInvoice(inv); setLoading(false); };
    const onErr = (_err: Error) => { if(!alive)return;setError("Your bill could not load. Check your connection and retry."); setLoading(false); };
    setInvoice(null);setCustomer(null);setVehicle(null);setVisitInvoice(null);setLoading(true); setError(null);
    if (number) {
      if (auth.status === "loading") return undefined;
      const invoiceOwnerKey=listOwnerKey(auth);
      if (auth.status !== "ready"||!invoiceOwnerKey) { setLoading(false); return undefined; }
      // A shared /invoice/<number> link: the server says which invoice it is (one-visit or single-job),
      // for this customer only. If the server cannot answer, single-job invoices still open from the app's own read.
      let stop: (() => void) | null = null;
      const number_ = String(number).toUpperCase();
      void findMyInvoice(number_).then((ref) => {
        if (!alive) return;
        if (!ref) { setLoading(false); return; }
        if (ref.kind === "job") { stop = listenToInvoice(ref.invoiceId, onData, onErr); return; }
        void getMyVisitInvoice(ref.invoiceId).then((v) => { if (alive) { setVisitInvoice(v); setLoading(false); } }, () => onErr(new Error("visit")));
      }, () => { if (alive) stop = listenToInvoiceByNumber(number_, auth.claims.tenantId, invoiceOwnerKey.key, onData, onErr); });
      return () => { alive = false; stop?.(); };
    }
    if (invoiceId){const stop=listenToInvoice(invoiceId, onData, onErr);return()=>{alive=false;stop()};}
    if (!jobId || !tenantId || !customerId) { setLoading(false); return; }
    const stop=listenToInvoiceForJob(jobId, tenantId, customerId, onData, onErr);return()=>{alive=false;stop()};
  }, [invoiceId, number, auth.status,auth.status==='ready'?listOwnerKey(auth)?.key??null:null,auth.status==='ready'?auth.claims.tenantId:null, jobId, tenantId, customerId, retryTick]);

  // Show the readable address (/invoice/INV-2026-00001) once the invoice is known.
  // Old ?invoiceId= links keep working and are tidied here on web.
  useEffect(() => {
    if (Platform.OS !== "web" || !invoice?.invoiceNumber || number) return;
    const w = globalThis as unknown as { history?: { replaceState: (a: unknown, b: string, c: string) => void } };
    try { w.history?.replaceState(null, "", `/invoice/${encodeURIComponent(invoice.invoiceNumber)}${returnTo === "home" ? "?returnTo=home" : ""}`); } catch { /* address bar only */ }
  }, [invoice?.invoiceNumber, number]);

  // Customer-facing service names come from the catalogue (id -> name).
  useEffect(() => {
    let alive = true;
    void getServiceCatalogue().then((all) => { if (alive) setCatalogue(Object.fromEntries(all.map((x) => [x.id, x.name]))); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  // Immutable invoice snapshots win. Reset between invoices and reject stale reads.
  useEffect(() => {
    let alive = true;
    setCustomer(null); setVehicle(null);
    if (!invoice) return () => { alive = false; };
    const snapshots = invoice as unknown as { customerSnapshot?: Customer; vehicleSnapshot?: Vehicle };
    setCustomer(snapshots.customerSnapshot ?? null);
    setVehicle(snapshots.vehicleSnapshot ?? null);
    if (!snapshots.customerSnapshot && invoice.customerId) void getDoc(doc(db, COLLECTIONS.customers(), invoice.customerId)).then((s) => { if (alive && s.exists()) setCustomer(s.data() as Customer); }).catch(() => undefined);
    if (!snapshots.vehicleSnapshot && invoice.vehicleId) void getDoc(doc(db, COLLECTIONS.vehicles(), invoice.vehicleId)).then((s) => { if (alive && s.exists()) setVehicle(s.data() as Vehicle); }).catch(() => undefined);
    return () => { alive = false; };
  }, [invoice]);

  if (loading) return <Loading label="Opening the bill" />;

  if (!error && visitInvoice) {
    return (
      <Screen onBack={originBack} header={<ObjectHeader object="document" title="Bill"/>}>
        <Pane pad="inset">
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <View style={{ gap: 2 }}>
              <T role="caption" tone="secondary">{visitInvoice.invoiceNumber}</T>
              <T role="title">{rupees(visitInvoice.totalPaise)}</T>
            </View>
            <Chip label="Paid" tone="neutral" />
          </View>
        </Pane>
        <Pane pad="inset"><View style={{ gap: 12 }}><VisitInvoices invoices={[visitInvoice]} initiallyOpen /></View></Pane>
      </Screen>
    );
  }

  if (error || !invoice) {
    return (
      <Screen onBack={originBack}>
        <Notice
          title={error ? "Couldn't load the bill" : number ? "This bill isn't on your account" : "No bill yet"}
          body={error ?? (number ? `${String(number).toUpperCase()} belongs to another account. Sign in with the account you used at the studio, or ask the studio to send it again.` : "It's issued once payment is confirmed.")}
          action={error?<Button icon="refresh" label="Retry" onPress={()=>setRetryTick(n=>n+1)}/>:<Button label="Go back" onPress={originBack ?? (() => router.canGoBack() ? router.back() : router.navigate("/(tabs)/bookings"))} />}
        />
      </Screen>
    );
  }

  const { split: gstSplitOn, cgst, sgst } = gstSplit(invoice);
  const paid = invoiceIsPaid(invoice), left = billLeftPaise(invoice), net = invoice.total - (invoice.removedLines ?? []).reduce((n, l) => n + l.amountPaise, 0);
  const statusLabel = invoice.settlementKind === "membership_covered" ? "Membership-covered" : invoice.status === "void" ? "Void" : paid ? "Paid" : left > 0 && left < invoice.total ? `${rupees(left)} left to pay` : "Not paid";

  const docInput = { invoice, catalogue, studio: { name: STUDIO_INFO.name, address: STUDIO_INFO.address, phone: STUDIO_INFO.phone }, customer, vehicle };
  if (Platform.OS === "web") return (
    <Screen onBack={originBack} header={<ObjectHeader object="document" title="Bill"/>}>
      <Pane pad="inset">
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <View style={{ gap: 2 }}>
            <T role="caption" tone="secondary">{invoice.invoiceNumber}</T>
            <T role="title">{rupees(net)}</T>
          </View>
          <Chip label={statusLabel} tone={paid ? "premium" : "neutral"} />
        </View>
      </Pane>
      <HorizonInvoice html={buildInvoiceHtml({ ...docInput, appearance: "screen" })} />
      <View testID="invoice-actions" style={{flexDirection:"row",alignItems:"center",gap:12,flexWrap:"wrap"}}>
      <Button icon="download" label={pdfBusy ? "Preparing PDF..." : "Download PDF"} disabled={pdfBusy} onPress={() => {
        // Server PDF when this bill has one, else the bill in its own tab with Save as PDF.
        const id = invoice.id;
        setPdfBusy(true);
        void downloadInvoiceWeb(buildInvoiceHtml(docInput), invoice.pdfStatus === "ready" && invoice.pdfPaid && !invoice.removedLines?.length ? () => getInvoicePdfUrl(id) : null).finally(() => setPdfBusy(false));
      }} />
      <Button kind="quiet" icon="share" label="Share" onPress={() => {
        const text = invoiceShareText({ number: invoice.invoiceNumber, totalPaise: invoice.total, studioName: STUDIO_INFO.name, studioPhone: STUDIO_INFO.phone });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const nav = (globalThis as any).navigator;
        if (nav?.share) void nav.share({ title: `Invoice ${invoice.invoiceNumber}`, text }).catch(() => undefined);
        else void Linking.openURL(whatsappShareUrl(text));
      }} />
      </View>
      <Button kind="quiet" label="Report a problem" onPress={() => router.push(problemHref(`Bill ${invoice.invoiceNumber}`))} />
    </Screen>
  );

  return (
    <Screen onBack={originBack} header={<ObjectHeader object="document" title="Bill"/>}>
      <Pane pad="inset"><View style={{gap:10}}><T role="caption" tone="secondary">{invoice.invoiceNumber}</T><T role="title">{rupees(net)}</T><View style={{alignSelf:"flex-start"}}><Chip label={statusLabel} tone={paid ? "premium" : "neutral"}/></View></View></Pane>
      <View style={{ backgroundColor: IVORY, borderRadius: 24, padding: compact?20:28, gap: 20, width: "100%", maxWidth: 720, alignSelf: "center" }}>
        {/* Header: brand left, invoice identity right */}
        <View style={{ flexDirection: "column", alignItems: "flex-start", gap: 16 }}>
          <View style={{ gap: 4 }}>
            <T role="heading" style={{ color: ACCENT, letterSpacing: 1 }}>{STUDIO_INFO.name.toUpperCase()}</T>
            <T role="caption" style={{ color: INK_SOFT }}>{STUDIO_INFO.address}</T>
            {STUDIO_INFO.phone ? <T role="caption" style={{ color: INK_SOFT }}>{STUDIO_INFO.phone}</T> : null}
          </View>
          <View style={{ alignItems: "flex-start", gap: 4, width:"100%" }}>
            <T role="display" style={{ color: INK, letterSpacing: 4, fontSize: 16 }}>INVOICE</T>
            <T role="bodyStrong" style={{ color: INK }}>{invoice.invoiceNumber}</T>
            <T role="caption" style={{ color: INK_SOFT }}>{invoice.issuedAt ? formatDate(invoice.issuedAt) : "-"}</T>
          </View>
        </View>

        <View style={{ height: 2, backgroundColor: ACCENT, opacity: 0.85 }} />

        {/* Bill to */}
        <View style={{ gap: 4 }}>
          <T role="caption" style={{ color: ACCENT, letterSpacing: 1 }}>BILL TO</T>
          <T role="bodyStrong" style={{ color: INK }}>{customer?.name ?? "Customer"}</T>
          {customer?.phone ? <T role="caption" style={{ color: INK_SOFT }}>{customer.phone}</T> : null}
          {vehicle ? (
            <T role="caption" style={{ color: INK_SOFT }}>
              {`${vehicle.make} ${vehicle.model} - ${vehicle.registrationNumber}`}
            </T>
          ) : null}
        </View>

        {/* Services */}
        <View>
          {!compact?<View style={{ flexDirection: "row", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: HAIRLINE }}>
            <T role="caption" style={{ color: INK_SOFT, flex: 1, letterSpacing: 1 }}>SERVICE</T>
            <T role="caption" style={{ color: INK_SOFT, width: 40, textAlign: "center", letterSpacing: 1 }}>QTY</T>
            <T role="caption" style={{ color: INK_SOFT, width: 90, textAlign: "right", letterSpacing: 1 }}>PRICE</T>
            <T role="caption" style={{ color: INK_SOFT, width: 100, textAlign: "right", letterSpacing: 1 }}>AMOUNT</T>
          </View>:null}
          {invoice.lineItems.map((li, i) => (
            compact?<View key={i} style={{gap:8,paddingVertical:12,borderBottomWidth:1,borderBottomColor:HAIRLINE}}>
              <T style={{color:INK}}>{serviceLabel(li,catalogue)}</T>
              <View style={{flexDirection:"row",justifyContent:"space-between",gap:8}}><T role="caption" style={{color:INK_SOFT}}>Qty {li.quantity} × {rupees(li.unitPrice)}</T><T role="bodyStrong" style={{color:INK}}>{rupees(li.total)}</T></View>
            </View>:
            <View key={i} style={{ flexDirection: "row", alignItems: "baseline", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: HAIRLINE }}>
              <T role="body" style={{ color: INK, flex: 1, paddingRight: 8 }}>{serviceLabel(li, catalogue)}</T>
              <T role="body" style={{ color: INK_SOFT, width: 40, textAlign: "center" }}>{li.quantity}</T>
              <T role="body" style={{ color: INK_SOFT, width: 90, textAlign: "right" }}>{rupees(li.unitPrice)}</T>
              <T role="bodyStrong" style={{ color: INK, width: 100, textAlign: "right" }}>{rupees(li.total)}</T>
            </View>
          ))}
        </View>

        {/* Totals */}
        <View style={{ alignSelf: "flex-end", width: "100%", maxWidth: 320, gap: 6 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <T role="body" style={{ color: INK_SOFT }}>Subtotal</T>
            <T role="body" style={{ color: INK }}>{rupees(invoice.subtotal)}</T>
          </View>
          {invoice.discount ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <T role="body" style={{ color: INK_SOFT }}>{invoice.discountDescription ?? "Discount"}</T>
              <T role="body" style={{ color: INK }}>{`- ${rupees(invoice.discount)}`}</T>
            </View>
          ) : null}
          {gstSplitOn ? (
            <>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <T role="body" style={{ color: INK_SOFT }}>CGST 9%</T>
                <T role="body" style={{ color: INK }}>{rupees(cgst)}</T>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <T role="body" style={{ color: INK_SOFT }}>SGST 9%</T>
                <T role="body" style={{ color: INK }}>{rupees(sgst)}</T>
              </View>
            </>
          ) : invoice.tax > 0 ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <T role="body" style={{ color: INK_SOFT }}>{invoice.taxDescription}</T>
              <T role="body" style={{ color: INK }}>{rupees(invoice.tax)}</T>
            </View>
          ) : null}
          {invoice.roundOffPaise ? <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T role="body" style={{ color: INK_SOFT }}>Round off</T><T role="body" style={{ color: INK }}>{rupees(invoice.roundOffPaise)}</T></View> : null}
          <View style={{ height: 1, backgroundColor: HAIRLINE, marginVertical: 4 }} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
            <T role="heading" style={{ color: INK }}>Total</T>
            <T role="heading" style={{ color: ACCENT }}>{rupees(invoice.total)}</T>
          </View>
          <T role="caption" style={{ color: INK_SOFT, textAlign: "right" }}>{amountInWords(invoice.total)}</T>
        </View>

        {/* Footer: accurate payment status + thank-you */}
        <View style={{ borderTopWidth: 1, borderTopColor: HAIRLINE, paddingTop: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <T role="caption" style={{ color: INK_SOFT, flex: 1 }}>Thank you for choosing {STUDIO_INFO.name}.</T>
          <View style={{ borderRadius: 9999, borderWidth: 1, borderColor: invoice.status === "void" ? INK_SOFT : ACCENT, paddingHorizontal: 14, paddingVertical: 6 }}>
            <T role="caption" style={{ color: invoice.status === "void" ? INK_SOFT : ACCENT, letterSpacing: 1 }}>{statusLabel.toUpperCase()}</T>
          </View>
        </View>

        {invoice.status === "void" ? (
          <T role="caption" style={{ color: INK_SOFT }}>{invoice.voidedReason ? `Void reason: ${invoice.voidedReason}` : "This bill was voided."}</T>
        ) : null}
      </View>

      {auth.status === "ready" && listOwnerKey(auth)?.key === invoice.customerId && auth.claims.tenantId === invoice.tenantId ? <InvoiceExportAction key={`${auth.status === "ready" ? auth.user.uid : ""}:${invoice.id}`} html={buildInvoiceHtml(docInput)} /> : null}
      <Button kind="quiet" label="Report a problem" onPress={() => router.push(problemHref(`Bill ${invoice.invoiceNumber}`))} />
      <Button label="Go back" kind="quiet" onPress={originBack ?? (() => router.canGoBack() ? router.back() : router.navigate("/(tabs)/bookings"))} />
    </Screen>
  );
}
