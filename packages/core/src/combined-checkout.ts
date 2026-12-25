import{cancellationTerms}from'./cancellation-policy.js';
import{advanceSplit}from'./advance-split.js';
export type CombinedPaymentChoice='advance20'|'full';
export type CombinedPaymentSnapshot={version:2|3;choice:CombinedPaymentChoice;totalPaise:number;payNowPaise:number;balancePaise:number;/** Advance paid before a service was taken off. It stays paid and counts towards the smaller bill. */heldAdvancePaise?:number};
/** Version2 only. Legacy records must keep their original service-only basis. */
export function combinedCheckoutAmounts(total:number,choice:CombinedPaymentChoice):CombinedPaymentSnapshot{if(!Number.isSafeInteger(total)||total<0)throw Error('Combined total is invalid.');if(choice!=='advance20'&&choice!=='full')throw Error('Choose an online payment option.');const payNow=choice==='full'?total:advanceSplit(total,0,'service_total_only','ceil').advancePaise;if(!Number.isSafeInteger(payNow)||payNow>total)throw Error('Advance rounding exceeds the total.');return{version:2,choice,totalPaise:total,payNowPaise:payNow,balancePaise:total-payNow}}
/** New checkout policy only. Integer paise, nearest rupee, half up; never used to rewrite stored legacy totals. */
export function nearestRupeePaise(value:number):number{if(!Number.isSafeInteger(value)||value<0)throw Error('Total needs review.');const remainder=value%100,result=value-remainder+(remainder>=50?100:0);if(!Number.isSafeInteger(result))throw Error('Rounded total needs review.');return result}
export function roundedCombinedCheckoutAmounts(total:number,choice:CombinedPaymentChoice):CombinedPaymentSnapshot{const rounded=nearestRupeePaise(total);if(choice!=='advance20'&&choice!=='full')throw Error('Choose an online payment option.');const payNow=choice==='full'?rounded:nearestRupeePaise(rounded/5);return{version:3,choice,totalPaise:rounded,payNowPaise:payNow,balancePaise:rounded-payNow}}
/** Explicit accounting adjustment. Service/discount/GST values remain unchanged. Repeated application is stable. */
export function roundedCombinedBreakdown<T extends{subtotal:number;membershipDiscount:number|null;tax:number;total:number;roundOffPaise?:number}>(pb:T):T&{roundOffPaise:number}{const exact=pb.subtotal-(pb.membershipDiscount??0)+pb.tax;if(![pb.subtotal,pb.membershipDiscount??0,pb.tax,exact].every(n=>Number.isSafeInteger(n)&&n>=0)||pb.total!==exact+(pb.roundOffPaise??0))throw Error('Price snapshot needs review.');const total=nearestRupeePaise(exact);return{...pb,total,roundOffPaise:total-exact}}
export type BookingTransportSnapshot={tariffVersion?:string;quoteId:string;kind:'pickup'|'drop'|'both';lat:number;lng:number;expiresAt:string;pickupFeePaise:number;dropFeePaise:number;feePaise:number;legs:ReadonlyArray<Readonly<{leg:'pickup'|'drop';roadMeters:number;feePaise:number}>>};
/** Reconstruct transport tax in exactly the existing pricing pipeline's integer order. */
export function combinedBreakdown<T extends{subtotal:number;pickupFee:number;dropFee:number;membershipDiscount:number|null;taxRatePercent:number;tax:number;total:number;roundOffPaise?:number}>(pb:T,pickup:number,drop:number):T{if(![pickup,drop,pb.subtotal,pb.pickupFee,pb.dropFee,pb.membershipDiscount??0].every(n=>Number.isSafeInteger(n)&&n>=0)||!Number.isFinite(pb.taxRatePercent)||pb.taxRatePercent<0)throw Error('Invalid price snapshot');const subtotal=pb.subtotal-pb.pickupFee-pb.dropFee+pickup+drop,taxable=subtotal-(pb.membershipDiscount??0);if(taxable<0)throw Error('Invalid discount');const tax=Math.round(taxable*pb.taxRatePercent/100);return{...pb,...(pb.roundOffPaise!==undefined?{roundOffPaise:0}:{}),subtotal,pickupFee:pickup,dropFee:drop,tax,total:taxable+tax}}

/** Integrity check only: never substitute the snapshot for captured-payment evidence. */
export function checkedCombinedPayment(snapshot:CombinedPaymentSnapshot,total:number):CombinedPaymentSnapshot{if(snapshot.heldAdvancePaise!==undefined){const held=snapshot.heldAdvancePaise,payNow=Math.min(held,total);if(snapshot.choice!=='advance20'||![2,3].includes(snapshot.version)||!Number.isSafeInteger(held)||held<=0||!Number.isSafeInteger(total)||total<0||snapshot.version===3&&total%100!==0||snapshot.totalPaise!==total||snapshot.payNowPaise!==payNow||snapshot.balancePaise!==total-payNow)throw Error('Combined payment snapshot needs review.');return{...snapshot}}const checked=snapshot.version===3?roundedCombinedCheckoutAmounts(total,snapshot.choice):combinedCheckoutAmounts(total,snapshot.choice);if(![2,3].includes(snapshot.version)||snapshot.version===3&&total%100!==0||snapshot.totalPaise!==checked.totalPaise||snapshot.payNowPaise!==checked.payNowPaise||snapshot.balancePaise!==checked.balancePaise)throw Error('Combined payment snapshot needs review.');return checked}
/** The late fee for a service taken off stays on the bill as its own line, told apart by this prefix. */
export const REMOVAL_FEE_PREFIX = "late_fee:";
type ServicePrice = { subtotal: number; pickupFee: number; dropFee: number; membershipDiscount: number | null; taxRatePercent: number; addOns?: readonly { id: string; price: number }[] };
/** Late fees already on the bill, with tax. They are kept whole and never charged a second fee. */
export function removalFeesPaise(pb: ServicePrice): number {
  const fees = (pb.addOns ?? []).filter((a) => a.id.startsWith(REMOVAL_FEE_PREFIX)).reduce((n, a) => n + a.price, 0);
  return fees + Math.round((fees * pb.taxRatePercent) / 100);
}

/** No-show retention keeps its original service-only basis, independent of the new deposit basis. */
export function combinedNoShowAmounts(pb: ServicePrice, captured: number) {
  const service = pb.subtotal - pb.pickupFee - pb.dropFee - (pb.membershipDiscount ?? 0);
  if (!Number.isSafeInteger(service) || service < 0 || !Number.isSafeInteger(captured) || captured < 0 || !Number.isFinite(pb.taxRatePercent) || pb.taxRatePercent < 0) throw Error("No-show price snapshot needs review.");
  const serviceTotalPaise = service + Math.round((service * pb.taxRatePercent) / 100), fees = removalFeesPaise(pb);
  const retainedPaise = Math.min(captured, Math.round((serviceTotalPaise - fees) * 0.2) + fees);
  return { serviceTotalPaise, retainedPaise, refundReviewPaise: captured - retainedPaise };
}

/** Combined late cancellation: existing window/rate, approved SERVICE including GST basis only. Used transport needs separate review. */
export function combinedCancellationTerms(pb: ServicePrice, i: { categories: ReadonlyArray<string | null | undefined>; scheduledAtMs: number; nowMs: number }) {
  const serviceTotalPaise = combinedNoShowAmounts(pb, 0).serviceTotalPaise, fees = removalFeesPaise(pb);
  const terms = cancellationTerms({ ...i, totalPaise: serviceTotalPaise - fees });
  // With fees on the bill the flat wash fee can never be more than what the rest costs.
  return { ...terms, feePaise: fees ? Math.min(terms.feePaise, serviceTotalPaise - fees) + fees : terms.feePaise, serviceTotalPaise };
}
