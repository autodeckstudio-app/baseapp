import { HttpsError } from 'firebase-functions/v2/https';

const fail = (): never => { throw new HttpsError('failed-precondition','Original visit transport needs Admin review.'); };
const money = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
type Snapshot = { subtotal:number;membershipDiscount:number|null;pickupFee:number;dropFee:number;taxRatePercent:number;tax:number;total:number;roundOffPaise?:number };

/** Decompose, never reprice. Tax follows the original pipeline's integer order:
 * service, then pickup, then drop. Marginal tax differences sum to the original
 * tax even when rounding each leg independently would invent/lose one paise.
 * Keep the one original invoice round-off on its service component. */
export function originalTransportComponents(pb:Snapshot) {
  if(![pb.subtotal,pb.membershipDiscount??0,pb.pickupFee,pb.dropFee,pb.tax,pb.total].every(money)||
    !Number.isFinite(pb.taxRatePercent)||pb.taxRatePercent<0||pb.taxRatePercent>100||
    !Number.isSafeInteger(pb.roundOffPaise??0)||Math.abs(pb.roundOffPaise??0)>50)return fail();
  const base=pb.subtotal-pb.pickupFee-pb.dropFee-(pb.membershipDiscount??0);
  if(!money(base))return fail();
  const serviceTax=Math.round(base*pb.taxRatePercent/100),throughPickup=Math.round((base+pb.pickupFee)*pb.taxRatePercent/100);
  const fullTax=Math.round((base+pb.pickupFee+pb.dropFee)*pb.taxRatePercent/100);
  if(fullTax!==pb.tax||pb.subtotal-(pb.membershipDiscount??0)+pb.tax+(pb.roundOffPaise??0)!==pb.total)return fail();
  const components={service:{basePaise:base,taxPaise:serviceTax,roundOffPaise:pb.roundOffPaise??0,totalPaise:base+serviceTax+(pb.roundOffPaise??0)},
    pickup:{basePaise:pb.pickupFee,taxPaise:throughPickup-serviceTax,totalPaise:pb.pickupFee+throughPickup-serviceTax},
    drop:{basePaise:pb.dropFee,taxPaise:fullTax-throughPickup,totalPaise:pb.dropFee+fullTax-throughPickup}};
  if(![components.service.totalPaise,components.pickup.totalPaise,components.drop.totalPaise].every(money)||
    components.service.totalPaise+components.pickup.totalPaise+components.drop.totalPaise!==pb.total)return fail();
  return components;
}
