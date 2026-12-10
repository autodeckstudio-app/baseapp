import type {PriceBreakdown} from './types/booking';
/** An estimate is not a purchase, work completion, bay reservation, payment,
 * or permission to add later work. Every service remains independent. */
export type VisitIntakeLine={
 id:string;serviceId:string;name:string;workingMinutes:number;
 priceKind:'fixed'|'quote';price:PriceBreakdown|null;
 /** Quote-only amounts must be an explicit office offer, never a catalogue zero. */
 offeredBy:string|null;
};
export type VisitIntake={
 id:string;tenantId:string;studioId:string;customerId:string;vehicleId:string;
 revision:number;status:'draft'|'offered'|'accepted'|'declined'|'expired'|'cancelled';
 lines:VisitIntakeLine[];expiresAt:string|null;
};
const money=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const text=(s:unknown):s is string=>typeof s==='string'&&s.trim().length>0;
export type IntakeIssue='scope_changed'|'invalid_lines'|'quote_needed'|'invalid_price'|'expired'|'not_offered'|'stale_review';
export function visitIntakeIssue(intake:VisitIntake):IntakeIssue|null{
 if(![intake.id,intake.tenantId,intake.studioId,intake.customerId,intake.vehicleId].every(text)||!Number.isSafeInteger(intake.revision)||intake.revision<1)return'scope_changed';
 if(!Array.isArray(intake.lines)||!intake.lines.length||intake.lines.length>20||new Set(intake.lines.map(l=>l.id)).size!==intake.lines.length||new Set(intake.lines.map(l=>l.serviceId)).size!==intake.lines.length)return'invalid_lines';
 let quoteNeeded=false;
 for(const line of intake.lines){
  if(![line.id,line.serviceId,line.name].every(text)||!Number.isSafeInteger(line.workingMinutes)||line.workingMinutes<=0||!['fixed','quote'].includes(line.priceKind))return'invalid_lines';
  if(!line.price||line.priceKind==='quote'&&!text(line.offeredBy)){quoteNeeded=true;continue;}
  const p=line.price;if(![p.total,p.subtotal,p.tax,p.pickupFee,p.dropFee,p.basePrice,p.scopeAdjustment].every(money)||p.pickupFee!==0||p.dropFee!==0||p.currency!=='INR'||p.subtotal+p.tax!==p.total||!Number.isSafeInteger(p.subtotal+p.tax)||line.priceKind==='quote'&&p.total===0)return'invalid_price';
 }
 return quoteNeeded?'quote_needed':null;
}
/** This is a view over offered service amounts. Transport is selected and
 * quoted once separately; no duplicate fee or invented consolidated tender. */
export function visitIntakeTotal(intake:VisitIntake):number|null{
 if(visitIntakeIssue(intake))return null;
 const total=intake.lines.reduce((sum,line)=>sum+(line.price?.total??NaN),0);return Number.isSafeInteger(total)?total:null;
}
export function checkIntakeReview(intake:VisitIntake,review:{revision:number;totalAmount:number;lineIds:readonly string[]},now:number):IntakeIssue|null{
 const issue=visitIntakeIssue(intake);if(issue)return issue;
 if(intake.status!=='offered')return'not_offered';
 if(!intake.expiresAt||!Number.isFinite(Date.parse(intake.expiresAt))||Date.parse(intake.expiresAt)<=now)return'expired';
 if(review.revision!==intake.revision||review.totalAmount!==visitIntakeTotal(intake)||review.lineIds.length!==intake.lines.length||new Set(review.lineIds).size!==intake.lines.length||review.lineIds.some((id,index)=>id!==intake.lines[index]?.id))return'stale_review';
 return null;
}

/** Minimal authenticated view, without staff IDs or private pricing inputs. */
export type VisitIntakeRead={id:string;revision:number;status:VisitIntake['status'];customerId:string;vehicleId:string;studioId:string;expiresAt:string|null;lines:{id:string;serviceId:string;name:string;workingMinutes:number;priceKind:'fixed'|'quote';totalAmount:number|null}[];totalAmount:number|null;visitId:string|null;customerName?:string;vehicleLabel?:string};
export function parseVisitIntakeRead(value:unknown):VisitIntakeRead{
 const i=value as VisitIntakeRead;const fail=()=>{throw new Error('Estimate unavailable. Refresh before reviewing.');};
 if(!i||![i.id,i.customerId,i.vehicleId,i.studioId].every(text)||!Number.isSafeInteger(i.revision)||i.revision<1||!['draft','offered','accepted','declined','expired','cancelled'].includes(i.status)||i.expiresAt!==null&&(!text(i.expiresAt)||!Number.isFinite(Date.parse(i.expiresAt)))||i.visitId!==null&&!text(i.visitId)||!Array.isArray(i.lines)||i.lines.length<2||i.lines.length>20)return fail();
 if(new Set(i.lines.map(l=>l.id)).size!==i.lines.length||new Set(i.lines.map(l=>l.serviceId)).size!==i.lines.length||i.lines.some(l=>!l||![l.id,l.serviceId,l.name].every(text)||!Number.isSafeInteger(l.workingMinutes)||l.workingMinutes<1||!['fixed','quote'].includes(l.priceKind)||l.totalAmount!==null&&!money(l.totalAmount)))return fail();
 const known=i.lines.every(l=>l.totalAmount!==null),sum=known?i.lines.reduce((n,l)=>n+(l.totalAmount??NaN),0):null;
 if(i.totalAmount!==sum||sum!==null&&!money(sum)||i.status==='offered'&&(!known||i.expiresAt===null))return fail();return i;
}

/** Customer asked for a new estimate after the last one lapsed. Carries no amount. */
export type VisitIntakeNewQuoteRequest={intakeId:string;revision:number;requestedAt:string};
export function parseNewQuoteRequest(v:unknown):VisitIntakeNewQuoteRequest{const r=v as VisitIntakeNewQuoteRequest;if(!r||!text(r.intakeId)||!Number.isSafeInteger(r.revision)||r.revision<1||!Number.isFinite(Date.parse(r.requestedAt)))throw Error('Request not confirmed.');return r}
export type VisitIntakeCursor={id:string;createdAt:string};
/** An estimate whose customer or car no longer resolves. It cannot be quoted or
 * answered, so it is reported beside the office queue instead of failing it. */
export type VisitIntakeOrphan={id:string;customerId:string;customerName:string;revision:number;status:'draft'|'offered';expiresAt:string|null;totalAmount:number|null;reason:'car_missing'|'customer_missing'};
function parseIntakeOrphan(value:unknown):VisitIntakeOrphan{
 const o=value as VisitIntakeOrphan;const fail=()=>{throw new Error('Estimates unavailable. Refresh before reviewing.');};
 if(!o||![o.id,o.customerId,o.customerName].every(text)||!Number.isSafeInteger(o.revision)||o.revision<1||!['draft','offered'].includes(o.status)||o.expiresAt!==null&&(!text(o.expiresAt)||!Number.isFinite(Date.parse(o.expiresAt)))||o.totalAmount!==null&&!money(o.totalAmount)||!['car_missing','customer_missing'].includes(o.reason))return fail();
 return o;
}
export function parseVisitIntakePage(value:unknown):{intakes:VisitIntakeRead[];nextCursor:VisitIntakeCursor|null}{
 const p=value as {intakes:unknown[];nextCursor:VisitIntakeCursor|null};
 if(!p||!Array.isArray(p.intakes)||p.intakes.length>20||p.nextCursor!==null&&(!p.nextCursor||typeof p.nextCursor.id!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(p.nextCursor.id)||!Number.isFinite(Date.parse(p.nextCursor.createdAt))))throw Error('Estimates unavailable. Refresh before reviewing.');
 const intakes=p.intakes.map(parseVisitIntakeRead);if(new Set(intakes.map(i=>i.id)).size!==intakes.length||p.nextCursor!==null&&(intakes.length!==20||p.nextCursor.id!==intakes[19]?.id))throw Error('Estimate page changed. Refresh before reviewing.');return{intakes,nextCursor:p.nextCursor};
}
/** Office queue read: the same page plus the rows that could not be resolved. */
export function parseStaffVisitIntakePage(value:unknown):{intakes:VisitIntakeOfficeRow[];nextCursor:VisitIntakeCursor|null;orphaned:VisitIntakeOrphan[]}{
 const page=parseVisitIntakePage(value),raw=(value as {orphaned?:unknown}).orphaned;
 const orphaned=raw===undefined?[]:Array.isArray(raw)&&raw.length<=20?raw.map(parseIntakeOrphan):(()=>{throw Error('Estimates unavailable. Refresh before reviewing.')})();
 if(new Set(orphaned.map(o=>o.id)).size!==orphaned.length)throw Error('Estimate page changed. Refresh before reviewing.');return{intakes:page.intakes.map(parseVisitIntakeOfficeRow),nextCursor:page.nextCursor,orphaned};
}

/** Office-only fields: how many times this estimate was sent and the last amount.
 * Never part of the customer view. */
export type VisitIntakeOfficeRow=VisitIntakeRead&{offerCount:number;lastOfferedAt:string|null;lastOfferedTotalPaise:number|null;newQuoteRequestedAt:string|null};
export type VisitIntakeRevisionSummary={revision:number;status:VisitIntake['status'];totalAmount:number|null;at:string|null};
export type VisitIntakeHistoryRow={id:string;status:VisitIntake['status'];revision:number;createdAt:string;expiresAt:string|null;totalAmount:number|null;offerCount:number;lastOfferedAt:string|null;lastOfferedTotalPaise:number|null;revisions:VisitIntakeRevisionSummary[]};
export type VisitIntakeHistory={customerId:string;estimates:VisitIntakeHistoryRow[]};
const stamp=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const intakeStatus=(v:unknown):v is VisitIntake['status']=>['draft','offered','accepted','declined','expired','cancelled'].includes(v as string);
export function parseVisitIntakeOfficeRow(value:unknown):VisitIntakeOfficeRow{
 const row=parseVisitIntakeRead(value) as VisitIntakeOfficeRow&{offerCount?:unknown;lastOfferedAt?:unknown;lastOfferedTotalPaise?:unknown};
 const asked=(row as {newQuoteRequestedAt?:unknown}).newQuoteRequestedAt===undefined?null:(row as {newQuoteRequestedAt?:unknown}).newQuoteRequestedAt;if(asked!==null&&!stamp(asked))throw Error('Estimates unavailable. Refresh before reviewing.');const count=row.offerCount===undefined?0:row.offerCount,at=row.lastOfferedAt===undefined?null:row.lastOfferedAt,last=row.lastOfferedTotalPaise===undefined?null:row.lastOfferedTotalPaise;
 if(!Number.isSafeInteger(count)||(count as number)<0||at!==null&&!stamp(at)||last!==null&&!money(last))throw Error('Estimates unavailable. Refresh before reviewing.');
 return{...row,offerCount:count as number,lastOfferedAt:at as string|null,lastOfferedTotalPaise:last as number|null,newQuoteRequestedAt:asked as string|null};
}
export function parseVisitIntakeHistory(value:unknown):VisitIntakeHistory{
 const fail=()=>{throw Error('Estimate history unavailable. Refresh before reviewing.');};
 const h=value as {customerId:unknown;estimates:unknown};
 if(!h||!text(h.customerId)||!Array.isArray(h.estimates)||h.estimates.length>100)return fail();
 const estimates=h.estimates.map(raw=>{
  const e=raw as VisitIntakeHistoryRow;
  if(!e||!text(e.id)||!intakeStatus(e.status)||!Number.isSafeInteger(e.revision)||e.revision<1||!stamp(e.createdAt)||e.expiresAt!==null&&!stamp(e.expiresAt)||e.totalAmount!==null&&!money(e.totalAmount)||!Number.isSafeInteger(e.offerCount)||e.offerCount<0||e.lastOfferedAt!==null&&!stamp(e.lastOfferedAt)||e.lastOfferedTotalPaise!==null&&!money(e.lastOfferedTotalPaise)||!Array.isArray(e.revisions)||e.revisions.length>50)return fail();
  for(const r of e.revisions)if(!r||!Number.isSafeInteger(r.revision)||r.revision<1||!intakeStatus(r.status)||r.totalAmount!==null&&!money(r.totalAmount)||r.at!==null&&!stamp(r.at))return fail();
  return e;
 });
 if(new Set(estimates.map(e=>e.id)).size!==estimates.length)return fail();
 return{customerId:h.customerId,estimates};
}
/** The office row copy: how many times a quote went out, the last amount and
 * revision, and every earlier amount, so a new quote never drifts. */
export function intakeOfferLine(row:{offerCount:number;lastOfferedTotalPaise:number|null;revision:number;revisions:{revision:number;totalAmount:number|null}[]},format:(paise:number)=>string):string{
 const earlier=row.revisions.filter(r=>r.revision<row.revision&&r.totalAmount!==null).sort((a,b)=>b.revision-a.revision).map(r=>`${format(r.totalAmount as number)} (rev ${r.revision})`);
 const last=row.lastOfferedTotalPaise===null?null:`last ${format(row.lastOfferedTotalPaise)} (rev ${row.revision})`;
 if(!row.offerCount)return last??'Not sent yet';
 return [`Sent ${row.offerCount} ${row.offerCount===1?'time':'times'}`,last,earlier.length?`earlier ${earlier.join(', ')}`:null].filter(Boolean).join(' · ');
}
/** One office/studio wording for an estimate's state, expired and cancelled marked. */
export function intakeStateLabel(status:VisitIntake['status'],expiresAt:string|null,now:number):string{
 if(status==='cancelled')return'Cancelled';if(status==='accepted')return'Accepted';if(status==='declined')return'Declined';if(status==='expired')return'Expired';if(status==='draft')return'Quote needed';
 return expiresAt&&Date.parse(expiresAt)<=now?'Expired':'Awaiting customer approval';
}
