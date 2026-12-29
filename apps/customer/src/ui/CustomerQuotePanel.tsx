// One quote: what it covers, what it costs, and the customer's answer.
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { askedWork, closedByOffice, priceEnded, QUOTE_CUSTOMER_EVENT_LABEL, QUOTE_LINE_KIND_LABEL, QUOTE_PHASE_LABEL, type Booking, type InspectionAgreement, type VehicleCategory } from "@autodeck/core";
import { formatDateShort } from "@autodeck/ui";
import { stage } from "@autodeck/ui/tokens";
import { getQuoteInspectionTerms, quoteOperationId, SERVICE_QUOTE_JOURNEY_READY, updateServiceQuote, type CustomerQuote } from "../lib/service-quote";
import { Facts } from "./choices";
import { Panel, PanelRow, Section } from "./floor";
import { HalfNow } from "./HalfNow";
import { Button, Loading, Notice, T, rupees } from "./kit";
import { QuoteHighlight, QuoteInspectionHours } from "./QuoteHighlights";
import { QuoteRequestCard } from "./QuoteRequestCard";
import { QuoteSchedule } from "./QuoteSchedule";

const HINT = { "Accept this quote": "Accept this exact quote revision", "Inspect my car first": "Ask for an inspection before deciding", "Decline quote": "Decline this exact quote revision" } as const;
/** One of the three answers. Yes is the black one. */
function Answer({ word, label, disabled, onPress, main = false }: { word: string; label: keyof typeof HINT; disabled: boolean; onPress: () => void; main?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={HINT[label]} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ flexGrow: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: main ? stage.ink : stage.line, backgroundColor: main ? stage.ink : stage.panel, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 })}><Text style={{ fontSize: 13, fontWeight: main ? "600" : "500", color: main ? stage.onNight : stage.ink }}>{word}</Text></Pressable>;
}
const workTime = (minutes: number) => (minutes % 60 ? `${minutes} minutes` : `${minutes / 60} ${minutes === 60 ? "hour" : "hours"}`);
const HEAD: Partial<Record<CustomerQuote["phase"], string>> = { offered: "Review your quote", inspection_confirmed: "Bring your car in", accepted: "Quote accepted" };
const ASK_STUDIO = "Ask the studio to confirm product availability and work.";

export function CustomerQuotePanel({quote,onChange,vehicleCategory,category,onBooked,compact=false,serviceName,vehicleLabel,carQuotes}:{quote:CustomerQuote;onChange:(q:CustomerQuote)=>void;vehicleCategory?:VehicleCategory|null|undefined;category?:string|undefined;onBooked?:(b:Booking)=>void;compact?:boolean;serviceName?:string|undefined;vehicleLabel?:string|undefined;carQuotes?:CustomerQuote[]|undefined}){
 const [expanded,setExpanded]=useState(false);useEffect(()=>setExpanded(false),[quote.id,quote.phase,quote.offer?.revision,quote.scope.vehicleId]);
 const[referenceConsent,setReferenceConsent]=useState(false);const[busy,setBusy]=useState(false),[error,setError]=useState(false),[termsErr,setTermsErr]=useState(false),[terms,setTerms]=useState<InspectionAgreement|null>(null);useEffect(()=>setReferenceConsent(false),[quote.id,quote.offer?.revision,quote.scope.serviceId,quote.requestedReference?.key]);const scopeKey=JSON.stringify([quote.id,quote.phase,quote.offer?.revision,quote.scope.serviceId,quote.scope.vehicleId]);const scopeRef=useRef(scopeKey);scopeRef.current=scopeKey;useEffect(()=>{setTerms(null);setTermsErr(false);setError(false);setBusy(false);pending.current=null},[scopeKey]);const guard=useRef(false),pending=useRef<{key:string;id:string}|null>(null);
 async function answer(command:Parameters<typeof updateServiceQuote>[2]){if(guard.current)return;const scope=scopeKey;guard.current=true;setBusy(true);setError(false);const key=JSON.stringify(command);if(pending.current?.key!==key)pending.current={key,id:quoteOperationId()};try{const q=await updateServiceQuote(quote,pending.current.id,command);if(scopeRef.current===scope){pending.current=null;onChange(q)}}catch{if(scopeRef.current===scope)setError(true)}finally{guard.current=false;if(scopeRef.current===scope)setBusy(false)}}
 useEffect(()=>{if(quote.phase==='inspection_requested'&&!terms&&!termsErr&&!busy)void showTerms()},[quote.phase,terms,termsErr,busy]);
 async function showTerms(){if(guard.current)return;const scope=scopeKey;guard.current=true;setBusy(true);setTermsErr(false);try{const next=await getQuoteInspectionTerms(quote.id);if(scopeRef.current===scope)setTerms(next)}catch{if(scopeRef.current===scope)setTermsErr(true)}finally{guard.current=false;if(scopeRef.current===scope)setBusy(false)}}
 if(!['requested','offered','inspection_requested','inspection_confirmed','inspection_arrived','inspection_completed','accepted','declined','visit_booked'].includes(quote.phase))return <Notice title="Request status unavailable" body="Refresh your requests before taking an action."/>;
 /** The customer's own steps only: staff-only steps and internal notes never reach this list, even if a view carried them. */
 /** Every other quote on the same car, so the customer sees the car's story and not one request in isolation. */
 const otherCarQuotes=(carQuotes??[]).filter(o=>o.id!==quote.id&&o.scope.vehicleId===quote.scope.vehicleId);
 const customerTimeline=(quote.history??[]).filter(h=>h.event!=='draft'&&h.event!=='return_draft');
 const title=quote.requestedReference?[quote.requestedReference.brand,quote.requestedReference.name].filter(Boolean).join(' '):serviceName||askedWork(quote.scope.coverage).work||'Service request';
 const ended=priceEnded(quote,Date.now());
 if(compact&&!expanded&&(ended||['requested','inspection_confirmed','inspection_arrived','inspection_completed','declined','visit_booked'].includes(quote.phase)))return <View style={{gap:10}}><QuoteRequestCard quote={quote} title={title} vehicleLabel={vehicleLabel} busy={busy} onInspect={()=>void answer({kind:'request_inspection'})} onReopen={()=>void answer({kind:'reopen'})} onDetails={()=>setExpanded(true)}/>{error?<Notice title="Could not update your request" body="Refresh and try again. What you see above is still true."/>:null}</View>;
 const offer = quote.offer, reference = quote.requestedReference, asked = askedWork(quote.scope.coverage).answers;
 const head = ended ? "This price has ended" : HEAD[quote.phase] ?? "Your quote request";
 const wanted = reference?.requestedWork?.trim() === ASK_STUDIO ? undefined : reference?.requestedWork || undefined;
 const scopeLine = asked || (quote.scope.coverage && ![title, reference?.name, reference?.requestedWork].includes(quote.scope.coverage) ? quote.scope.coverage : "");
 // The part and labour lines already say what is included, so the same words are not listed twice.
 const sameWords = !!offer?.lines?.length && offer.included.trim() === offer.lines.map((l) => l.label).join(", ");
 const included = offer && !sameWords ? offer.included.split(/\r?\n/).filter((line) => line.trim()) : [];
 return <View style={{ gap: 14 }}>
  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
   <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
    <Text accessibilityRole="header" style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", color: stage.ink }}>{compact ? title : head}</Text>
    {compact ? <T role="caption" tone="secondary">{[head, vehicleLabel].filter(Boolean).join(", ")}</T> : null}
   </View>
   {offer && offer.revision > 1 ? <View accessible accessibilityLabel={`Quote version ${offer.revision}`} style={{ flexShrink: 0, paddingTop: 2 }}><T role="caption" tone="secondary">{`Version ${offer.revision}`}</T></View> : null}
  </View>
  {ended ? <><T>Prices change, so we hold one for a few days. Ask again and we send you a new one.</T><Button label="Ask again" disabled={busy} onPress={() => void answer({ kind: "reopen" })} /></> : null}
  {quote.phase === "accepted" && !ended ? (quote.scope.serviceId && SERVICE_QUOTE_JOURNEY_READY && vehicleCategory && category && onBooked
   ? offer?.mustOrder ? <HalfNow quote={quote} vehicleCategory={vehicleCategory} /> : <QuoteSchedule quote={quote} vehicleCategory={vehicleCategory} category={category} onBooked={onBooked} />
   : <Notice title="Now pick a time" body="Nothing is booked yet. Call or message the studio to choose when." />) : null}
  {compact && expanded ? <Button kind="quiet" label="Hide details" onPress={() => setExpanded(false)} /> : null}
  {reference && (!compact || wanted) ? <Panel><PanelRow object="services" title={compact ? "You asked for" : [reference.brand, reference.name].filter(Boolean).join(" ")} sub={wanted} /></Panel> : null}
  {reference && quote.scope.serviceId ? <T role="caption" tone="secondary">The proposed product may differ. Review the product and work below.</T> : null}
  {scopeLine ? <T role="caption" tone="secondary">{scopeLine}</T> : null}
  {offer ? <Facts rows={[{ label: "Quoted total", value: rupees(offer.totalPaise), strong: true }, { label: "Time to do the work", value: workTime(offer.workingMinutes) }, offer.mustOrder && quote.phase !== "accepted" && { label: "We order this for you", value: "Pay half first" }, !!offer.goodTill && !ended && ["offered", "accepted"].includes(quote.phase) && { label: "Price is good till", value: formatDateShort(new Date(offer.goodTill).toISOString()) }]} /> : null}
  {included.length ? <Section name="Included work"><Panel>{included.map((line, i) => <PanelRow key={i} title={line} />)}</Panel></Section> : null}
  {offer?.lines?.length ? <Section name="What the price covers"><Panel>{offer.lines.map((l, i) => <PanelRow key={i} title={l.label} sub={QUOTE_LINE_KIND_LABEL[l.kind]} value={rupees(l.amountPaise)} />)}</Panel></Section> : null}
  {offer?.excluded ? <T role="caption" tone="secondary">{`Not included: ${offer.excluded}`}</T> : null}
  {quote.findings ? <Section name="What we found"><T>{quote.findings}</T></Section> : null}
  {quote.phase === "requested" ? <>
   <Panel><PanelRow object="document" title="Work and price to be confirmed" sub="The studio checks what is in stock" /><PanelRow object="bookings" title="No slot or bay is reserved." /></Panel>
   <Button kind="quiet" label="Inspect my car first" disabled={busy} onPress={() => void answer({ kind: "request_inspection" })} />
  </> : null}
  {quote.phase === "offered" && offer && !ended ? <View style={{ gap: 10 }}>
   {reference ? <Button kind="quiet" label={referenceConsent ? "Product difference reviewed" : "Review product difference"} onPress={() => setReferenceConsent(!referenceConsent)} /> : null}
   <View style={{ flexDirection: "row", gap: 8 }}>
    <Answer main word="Accept" label="Accept this quote" disabled={busy || (!!reference && !referenceConsent)} onPress={() => void answer({ kind: "answer", decision: "accept", offerRevision: offer.revision, ...(reference ? { acknowledgeReferenceMismatch: referenceConsent } : {}) })} />
    {quote.findings ? null : <Answer word="Check my car" label="Inspect my car first" disabled={busy} onPress={() => void answer({ kind: "answer", decision: "inspect", offerRevision: offer.revision })} />}
    <Answer word="No" label="Decline quote" disabled={busy} onPress={() => void answer({ kind: "answer", decision: "decline", offerRevision: offer.revision })} />
   </View>
  </View> : null}
  {quote.phase === "inspection_requested" ? <>
   <QuoteHighlight icon="garage" title="Free walk-in inspection" />
   {terms ? <><QuoteInspectionHours hours={terms.hoursText} /><Button label="Confirm free walk-in" disabled={busy} onPress={() => void answer({ kind: "confirm_inspection", agreedVersion: terms.version })} /></>
    : termsErr ? <><T tone="secondary">Opening hours could not be loaded.</T><Button kind="quiet" label="Try again" disabled={busy} onPress={() => setTermsErr(false)} /></> : <Loading inside label="Opening hours" />}
  </> : null}
  {quote.phase === "inspection_confirmed" ? <>
   <QuoteHighlight icon="garage" title="Free inspection" detail="The team checks your car and tells you what it found" />
   <QuoteInspectionHours hours={quote.inspection?.hoursText} />
   <QuoteHighlight icon="ceramic" title="You approve before service starts" detail="The new price shows here" />
  </> : null}
  {quote.phase === "inspection_arrived" ? <T>Your car is with the team. What they find, and the price, show here.</T> : null}
  {quote.phase === "inspection_completed" ? <T>Inspection complete. Your new price is on its way.</T> : null}
  {closedByOffice(quote) ? <T>We are not able to do this one. Message us if you want to talk about it.</T> : quote.phase === "declined" ? <><T>You said no. No work or booking was started.</T><Button kind="quiet" label="Ask the studio to reopen this quote" disabled={busy} onPress={() => void answer({ kind: "reopen" })} /></> : null}
  {quote.phase === "visit_booked" ? <T>{`Your visit is booked. Reference: ${quote.bookingId}`}</T> : null}
  {customerTimeline.length ? <Section name="History"><Panel>{customerTimeline.map((h, i) => <PanelRow key={i} title={QUOTE_CUSTOMER_EVENT_LABEL[h.event] ?? "Quote updated"} value={new Date(h.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} />)}</Panel></Section> : null}
  {otherCarQuotes.length ? <Section name="Earlier quotes on this car"><Panel>{otherCarQuotes.map((o) => <PanelRow key={o.id} title={askedWork(o.scope.coverage).work || "Service request"} sub={QUOTE_PHASE_LABEL[o.phase]} value={o.offer ? rupees(o.offer.totalPaise) : "No price yet"} />)}</Panel></Section> : null}
  {error ? <Notice title="Could not update your request" body="Refresh and try again. What you see above is still true." /> : null}
 </View>;
}
