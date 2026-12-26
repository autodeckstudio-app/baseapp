/** One quote record for garage inspections and custom quotes (docs/GARAGE-QUOTES-PLAN.md). A quote is NOT a booking or bay reservation. */
import{quoteDraftProblem,quoteDraftSubtotal,type QuoteDraftLine}from'./quote-draft.js';
export type QuotePhase='requested'|'offered'|'inspection_requested'|'inspection_confirmed'|'inspection_arrived'|'inspection_completed'|'accepted'|'declined'|'visit_booked';
export type QuoteActor={uid:string;tenantId:string;role:'customer'|'admin'|'staff';studioIds:readonly string[]};
export type QuoteScope={serviceId:string|null;productKey:string|null;vehicleId:string;coverage:string};
export type QuoteOffer={revision:number;totalPaise:number;workingMinutes:number;included:string;excluded:string;termsVersion:string;/** We must order the product: the customer pays half first and picks a time once it is here. */mustOrder?:boolean;/** Approved part and labour lines; totalPaise is their sum. */lines?:QuoteDraftLine[]};
/** Staff quote on an inspected car, waiting for the office. Never shown to the customer until the office sends it as the offer. */
export type JourneyDraft={revision:number;state:'with_office'|'returned'|'sent';lines:QuoteDraftLine[];findings:string;returnNote:string|null;submittedBy:string;submittedAt:number};
export type QuoteHistoryEntry={at:number;by:QuoteActor['role'];event:QuoteCommand['kind'];note?:string};
export const QUOTE_HISTORY_LIMIT=50;
/** What the customer's copy of the timeline calls a step: no staff-only words, no notes. */
export type QuoteEventKind=QuoteCommand['kind']|'requested';
export type QuoteTimelineEntry={at:number;by:string;event:QuoteEventKind;note?:string};
/** One line per quote step, so the studio, the office and the customer read the same words. */
export const QUOTE_PHASE_LABEL:Record<QuotePhase,string>={requested:'Needs a quote',inspection_requested:'Walk-in requested',inspection_confirmed:'Inspection expected',inspection_arrived:'Car with the team',inspection_completed:'Inspection complete',offered:'Awaiting the customer',accepted:'Accepted',declined:'Declined',visit_booked:'Service booked'};
export const QUOTE_EVENT_LABEL:Record<QuoteEventKind,string>={requested:'Quote requested',request_inspection:'Inspection requested',confirm_inspection:'Free walk-in confirmed',arrive:'Car arrived for inspection',findings:'Findings shared',draft:'Staff quote sent to the office',return_draft:'Quote sent back to staff',offer:'Price sent to the customer',answer:'Customer answered',office_answer:'Office recorded the answer',reopen:'Quote reopened',close:'Closed by the office',record_booking:'Service time booked'};
/** The customer's timeline label for the same step, in their words. */
export const QUOTE_CUSTOMER_EVENT_LABEL:Record<QuoteEventKind,string>={...QUOTE_EVENT_LABEL,offer:'Your price is ready',office_answer:'Studio recorded your answer',findings:'What we found',close:'Closed by the studio'};
export const QUOTE_CHANNEL_LABEL={phone:'On the phone',whatsapp:'On WhatsApp',in_person:'At the counter'} as const;
export type InspectionAgreement={version:string;feePaise:0;hoursText:string;hoursValidUntil:number};
export type QuoteReference={surface?:string;requestedWork?:string;key:string;brand:string|null;name:string;group:'ppf'|'coatings'};
export type QuoteJourney={requestedReference?:QuoteReference;id:string;tenantId:string;studioId:string;customerId:string;scope:QuoteScope;version:number;phase:QuotePhase;offer:QuoteOffer|null;inspection:InspectionAgreement|null;findings:string|null;acceptedRevision:number|null;bookingId:string|null;operations:Record<string,string>;draft?:JourneyDraft|null;history?:QuoteHistoryEntry[];inspectionBookingId?:string|null;officeAnswer?:{channel:'phone'|'whatsapp'|'in_person';note:string;by:string;at:number}|null};
export type QuoteCommand=
 |{kind:'request_inspection'}
 |{kind:'offer';offer:QuoteOffer;binding?:{serviceId:string;productKey:string|null;coverage:string}}
 |{kind:'answer';decision:'accept'|'inspect'|'decline';offerRevision:number;acknowledgeReferenceMismatch?:boolean}
 |{kind:'confirm_inspection';agreement:InspectionAgreement}
 |{kind:'arrive'}|{kind:'findings';text:string}
 |{kind:'record_booking';bookingId:string;offerRevision:number;acceptedTermsVersion:string}
 |{kind:'draft';draftRevision:number;lines:QuoteDraftLine[];findings:string}
 |{kind:'return_draft';draftRevision:number;note:string}
 |{kind:'reopen';note?:string}
 /** The office will not do this work: no price, or the price is taken back. The customer cannot open it again; the office can still send a price later. */
 |{kind:'close'}
 |{kind:'office_answer';decision:'accept'|'decline';offerRevision:number;channel:'phone'|'whatsapp'|'in_person';note:string};
export class QuoteJourneyError extends Error{constructor(public code:'permission-denied'|'conflict'|'invalid'|'failed-precondition',message:string){super(message)}}
const fail=(code:QuoteJourneyError['code'],message:string):never=>{throw new QuoteJourneyError(code,message)};
const text=(s:unknown,max=2000):s is string=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
function access(q:QuoteJourney,a:QuoteActor){if(a.tenantId!==q.tenantId)fail('permission-denied','Wrong tenant');if(a.role==='customer'){if(a.uid!==q.customerId)fail('permission-denied','Not your request')}else if(!a.studioIds.includes(q.studioId))fail('permission-denied','Studio access required')}
function role(a:QuoteActor,...roles:QuoteActor['role'][]){if(!roles.includes(a.role))fail('permission-denied','This action is not available to this role')}
export function createQuoteJourney(input:Omit<QuoteJourney,'version'|'phase'|'offer'|'inspection'|'findings'|'acceptedRevision'|'bookingId'|'operations'>,actor:QuoteActor):QuoteJourney{
 if(actor.role!=='customer'||input.customerId!==actor.uid||input.tenantId!==actor.tenantId)fail('permission-denied','Customer identity required');
 if(!text(input.id,120)||!text(input.studioId,120)||!(text(input.scope.serviceId,120)||input.scope.serviceId===null&&input.requestedReference&&text(input.requestedReference.key,160)&&text(input.requestedReference.name,200)&&['ppf','coatings'].includes(input.requestedReference.group))||!text(input.scope.vehicleId,120)||!text(input.scope.coverage)||input.scope.productKey!==null&&!text(input.scope.productKey,160))fail('invalid','Exact service, car and work scope required');
 return {...input,scope:{...input.scope},version:1,phase:'requested',offer:null,inspection:null,findings:null,acceptedRevision:null,bookingId:null,operations:{}};
}
/** A car the studio received for a free garage inspection (plan step 5): the quote record starts with the car already here,
 * so staff can write the quote straight away. Only studio staff or the office open it; the customer is the car's owner. */
export function createInspectionQuote(input:{id:string;tenantId:string;studioId:string;customerId:string;scope:QuoteScope;inspectionBookingId:string},actor:QuoteActor,now:number):QuoteJourney{
 if(!['staff','admin'].includes(actor.role)||actor.tenantId!==input.tenantId||actor.role==='staff'&&!actor.studioIds.includes(input.studioId))fail('permission-denied','Studio staff of this studio required');
 if(!text(input.id,120)||!text(input.studioId,120)||!text(input.customerId,120)||!text(input.scope.serviceId,120)||!text(input.scope.vehicleId,120)||!text(input.scope.coverage)||input.scope.productKey!==null&&!text(input.scope.productKey,160)||!text(input.inspectionBookingId,120))fail('invalid','Exact service, car and inspection visit required');
 return{id:input.id,tenantId:input.tenantId,studioId:input.studioId,customerId:input.customerId,scope:{...input.scope},version:1,phase:'inspection_arrived',offer:null,inspection:null,findings:null,acceptedRevision:null,bookingId:null,operations:{},inspectionBookingId:input.inspectionBookingId,history:[{at:now,by:actor.role,event:'arrive'}]};
}
/** The office said no to this one, not the customer. */
export const closedByOffice=(q:{phase:string;history?:readonly{event:string}[]|undefined}):boolean=>q.phase==='declined'&&q.history?.[q.history.length-1]?.event==='close';
/** Authority and identities must be resolved by the server adapter, never client-supplied claims. */
export function transitionQuote(q:QuoteJourney,a:QuoteActor,expectedVersion:number,operationId:string,command:QuoteCommand,now:number):{journey:QuoteJourney;replayed:boolean}{
 access(q,a);if(!Number.isFinite(now)||!text(operationId,120)||['__proto__','prototype','constructor'].includes(operationId))fail('invalid','Valid operation and time required');
 const body=JSON.stringify({actor:a.uid,command});const prior=Object.prototype.hasOwnProperty.call(q.operations,operationId)?q.operations[operationId]:undefined;
 if(prior!==undefined){if(prior!==body)fail('conflict','Operation ID was already used for another action');return{journey:q,replayed:true}}
 if(Object.keys(q.operations).length>=100)fail('failed-precondition','This request needs a studio review before more changes.');
 if(q.version!==expectedVersion)fail('conflict','The request changed. Refresh before trying again.');
 const next:QuoteJourney={...q,scope:{...q.scope},operations:{...q.operations,[operationId]:body},version:q.version+1};
 switch(command.kind){
 case'request_inspection':role(a,'customer');if(q.phase!=='requested')fail('failed-precondition','Inspection can be requested before an offer');next.phase='inspection_requested';break;
 case'offer':role(a,'admin');if(!['requested','offered','inspection_completed','declined'].includes(q.phase))fail('failed-precondition','An offer cannot change in this state');if(!Number.isSafeInteger(command.offer.totalPaise)||command.offer.totalPaise<=0||!Number.isSafeInteger(command.offer.workingMinutes)||command.offer.workingMinutes<=0||!text(command.offer.included)||typeof command.offer.excluded!=='string'||command.offer.excluded.length>2000||!text(command.offer.termsVersion,120)||command.offer.revision!==(q.offer?.revision??0)+1)fail('invalid','A complete exact offer with the next revision is required');if(q.scope.serviceId===null){if(!q.requestedReference||!command.binding||!text(command.binding.serviceId,120)||!text(command.binding.coverage)||command.binding.productKey!==null&&!text(command.binding.productKey,160))fail('failed-precondition','Select a verified published offering first');next.scope={...q.scope,...command.binding}}else if(command.binding)fail('failed-precondition','Published offering is already fixed');if(command.offer.lines!==undefined){if(!q.draft||q.draft.state!=='with_office'||JSON.stringify(command.offer.lines)!==JSON.stringify(q.draft.lines))fail('conflict','Send the exact staff quote the office reviewed');if(command.offer.totalPaise!==quoteDraftSubtotal(command.offer.lines))fail('invalid','The total must be the sum of the lines');next.draft={...(q.draft as JourneyDraft),state:'sent',returnNote:null}}next.offer={...command.offer,...(command.offer.lines?{lines:command.offer.lines.map(l=>({...l}))}:{})};next.acceptedRevision=null;next.officeAnswer=null;next.phase='offered';break;
 case'answer':role(a,'customer');if(q.phase!=='offered'||!q.offer||command.offerRevision!==q.offer.revision)fail('conflict','Review the current offer first');if(command.decision==='accept'){if(q.requestedReference&&command.acknowledgeReferenceMismatch!==true)fail('failed-precondition','The proposed offering is not verified as your requested range. Review and acknowledge the difference first.');next.phase='accepted';next.acceptedRevision=command.offerRevision}else if(command.decision==='inspect')next.phase='inspection_requested';else if(command.decision==='decline')next.phase='declined';else fail('invalid','Unknown decision');break;
 case'confirm_inspection':role(a,'customer');if(q.phase!=='inspection_requested')fail('failed-precondition','Inspection has not been requested');if(command.agreement.feePaise!==0||!text(command.agreement.version,120)||!text(command.agreement.hoursText)||!Number.isFinite(command.agreement.hoursValidUntil)||command.agreement.hoursValidUntil<=now)fail('invalid','Current free walk-in terms and verified opening hours required');next.inspection={...command.agreement};next.phase='inspection_confirmed';break;
 case'arrive':role(a,'staff','admin');if(q.phase!=='inspection_confirmed')fail('failed-precondition','Confirmed walk-in required');next.phase='inspection_arrived';break;
 case'findings':role(a,'staff','admin');if(q.phase!=='inspection_arrived'||!text(command.text))fail('failed-precondition','Actual arrival and customer-visible findings required');next.findings=command.text.trim();next.phase='inspection_completed';break;
 case'record_booking':role(a,'admin');if(q.phase!=='accepted'||!q.offer||q.acceptedRevision!==q.offer.revision||command.offerRevision!==q.offer.revision||command.acceptedTermsVersion!==q.offer.termsVersion||!text(command.bookingId,120))fail('failed-precondition','Accepted current offer and canonical booking required');next.bookingId=command.bookingId;next.phase='visit_booked';break;
 case'draft':{role(a,'staff','admin');if(!['inspection_arrived','inspection_completed','declined'].includes(q.phase))fail('failed-precondition','The car must be inspected before a quote, and a sent quote changes only after a no');if(command.draftRevision!==(q.draft?.revision??0))fail('conflict','Someone else updated this quote. Refresh and check it.');const lines=command.lines.map(l=>({kind:l.kind,label:typeof l.label==='string'?l.label.trim():'',amountPaise:l.amountPaise}));const findings=typeof command.findings==='string'?command.findings.trim():'';const problem=quoteDraftProblem(lines,findings);if(problem)fail('invalid',problem);next.draft={revision:(q.draft?.revision??0)+1,state:'with_office',lines,findings,returnNote:null,submittedBy:a.uid,submittedAt:now};next.findings=findings;next.phase='inspection_completed';break}
 case'return_draft':role(a,'admin');if(!q.draft||q.draft.state!=='with_office'||command.draftRevision!==q.draft.revision)fail('conflict','Review the current staff quote first');if(!text(command.note,500))fail('invalid','Say what staff should change');next.draft={...(q.draft as JourneyDraft),state:'returned',returnNote:command.note.trim()};break;
 case'reopen':role(a,'customer','admin');if(a.role==='customer'&&closedByOffice(q))fail('failed-precondition','The studio closed this request. Message us if you still want it.');if(q.phase!=='declined'||!q.offer)fail('failed-precondition','Only a quote the customer said no to can be reopened');if(command.note!==undefined&&!text(command.note,500))fail('invalid','Keep the note short');next.phase='offered';next.acceptedRevision=null;next.officeAnswer=null;break;
 case'close':role(a,'admin');if(['declined','visit_booked'].includes(q.phase)||q.bookingId)fail('failed-precondition','This request is already closed or booked');next.phase='declined';next.acceptedRevision=null;break;
 case'office_answer':role(a,'admin');if(q.phase!=='offered'||!q.offer||command.offerRevision!==q.offer.revision)fail('conflict','Review the current offer first');if(!['phone','whatsapp','in_person'].includes(command.channel)||!text(command.note,300)||command.note.trim().length<3)fail('invalid','Say how and when the customer answered');if(command.decision==='accept'){next.phase='accepted';next.acceptedRevision=command.offerRevision}else if(command.decision==='decline')next.phase='declined';else fail('invalid','Unknown decision');next.officeAnswer={channel:command.channel,note:command.note.trim(),by:a.uid,at:now};break;
 default:fail('invalid','Unknown command');
 }
 const note=command.kind==='return_draft'||command.kind==='office_answer'?command.note.trim():command.kind==='reopen'&&command.note?command.note.trim():undefined;
 next.history=[...(q.history??[]),{at:now,by:a.role,event:command.kind,...(note?{note}:{})}].slice(-QUOTE_HISTORY_LIMIT);
 return{journey:next,replayed:false};
}
