import{assertWritesPrices}from'../../lib/roster.js';
import{isOpenQuoteJourney}from'../../lib/quote-duplicate.js';
import{createHash}from'node:crypto';
/** NEW isolated candidate. No deployment, indexes or client collection access activated. */
import{onCall,HttpsError}from'firebase-functions/v2/https';
import{getFirestore}from'firebase-admin/firestore';
import{z}from'zod';
import{pricedByRequest,customerOfferingVisible,referenceServiceFamily,REFERENCE_RANGES,customerCatalogueEligible,createQuoteJourney,transitionQuote,priceStage,priceGoodTill,rulesInForce,QuoteJourneyError,type QuoteActor,type QuoteJourney,type QuoteCommand,type StudioConfig}from'@autodeck/core';
import{COLLECTIONS}from'@autodeck/database';
import{extractUser,extractCustomerUser,assertRole,assertStudio}from'../../middleware/auth.js';
import{requireCustomerDocId}from'../../lib/customer-identity.js';
import{enforceRateLimit,subjectFrom}from'../../middleware/rateLimit.js';
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import{writeAuditLog}from'../../middleware/audit.js';
import type{AuthorizedUser}from'@autodeck/auth';
import type{Transaction}from'firebase-admin/firestore';
const options={region:'asia-south1',enforceAppCheck: shouldEnforceAppCheck()};
const id=z.string().trim().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/);
const scope=z.object({serviceId:id,productKey:z.string().trim().min(1).max(160).nullable(),vehicleId:id,coverage:z.string().trim().min(1).max(2000)}).strict();
const line=z.object({kind:z.enum(['part','labour']),label:z.string().max(200),amountPaise:z.number().int().safe()}).strict();
const offer=z.object({revision:z.number().int().positive(),totalPaise:z.number().int().positive().safe(),workingMinutes:z.number().int().positive().max(43200),included:z.string().trim().min(1).max(2000),excluded:z.string().max(2000),termsVersion:id,mustOrder:z.boolean().optional(),lines:z.array(line).min(1).max(30).optional()}).strict();
const command=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('offer'),offer,binding:z.object({serviceId:id,productKey:z.string().min(1).max(160).nullable(),coverage:z.string().min(1).max(2000)}).strict().optional()}).strict(),
 z.object({kind:z.literal('answer'),decision:z.enum(['accept','inspect','decline']),offerRevision:z.number().int().positive(),acknowledgeReferenceMismatch:z.boolean().optional()}).strict(),
 z.object({kind:z.literal('request_inspection')}).strict(),
 z.object({kind:z.literal('confirm_inspection'),agreedVersion:z.string().min(1).max(200)}).strict(),
 z.object({kind:z.literal('arrive')}).strict(),
 z.object({kind:z.literal('findings'),text:z.string().trim().min(1).max(2000)}).strict(),
 z.object({kind:z.literal('draft'),draftRevision:z.number().int().min(0),lines:z.array(line).min(1).max(30),findings:z.string().max(2000),mustOrder:z.boolean().optional()}).strict(),
 z.object({kind:z.literal('return_draft'),draftRevision:z.number().int().positive(),note:z.string().max(500)}).strict(),
 z.object({kind:z.literal('reopen'),note:z.string().max(500).optional()}).strict(),
 z.object({kind:z.literal('close')}).strict(),
 z.object({kind:z.literal('extend')}).strict(),
 z.object({kind:z.literal('office_answer'),decision:z.enum(['accept','decline']),offerRevision:z.number().int().positive(),channel:z.enum(['phone','whatsapp','in_person']),note:z.string().max(300)}).strict(),
]);
function parse<T>(schema:z.ZodType<T>,v:unknown):T{const r=schema.safeParse(v);if(!r.success)throw new HttpsError('invalid-argument','Check the request and try again.');return r.data}
const collection='serviceQuoteJourneys';
function domainError(e:unknown):never{if(e instanceof QuoteJourneyError)throw new HttpsError(e.code==='invalid'?'invalid-argument':e.code==='conflict'?'aborted':e.code,e.message);throw e}
/** Customers only receive this explicit allowlist. No job, staff or private notes are embedded. */
export function quoteCustomerView(q:QuoteJourney){return{...(q.requestedReference?{requestedReference:{...(q.requestedReference.surface?{surface:q.requestedReference.surface}:{}),...(q.requestedReference.requestedWork?{requestedWork:q.requestedReference.requestedWork}:{}),key:q.requestedReference.key,brand:q.requestedReference.brand,name:q.requestedReference.name,group:q.requestedReference.group}}:{}),id:q.id,studioId:q.studioId,scope:{serviceId:q.scope.serviceId,productKey:q.scope.productKey,vehicleId:q.scope.vehicleId,coverage:q.scope.coverage},version:q.version,phase:q.phase,offer:q.offer?{revision:q.offer.revision,totalPaise:q.offer.totalPaise,workingMinutes:q.offer.workingMinutes,included:q.offer.included,excluded:q.offer.excluded,termsVersion:q.offer.termsVersion,...(q.offer.mustOrder?{mustOrder:true}:{}),...(q.offer.goodTill!==undefined?{goodTill:q.offer.goodTill}:{}),...(q.offer.lines?{lines:q.offer.lines.map(l=>({kind:l.kind,label:l.label,amountPaise:l.amountPaise}))}:{})}:null,history:customerHistory(q),inspection:q.inspection?{version:q.inspection.version,feePaise:q.inspection.feePaise,hoursText:q.inspection.hoursText,hoursValidUntil:q.inspection.hoursValidUntil}:null,findings:q.findings,acceptedRevision:q.acceptedRevision,bookingId:q.bookingId}}
/** Staff-only steps (draft, sent back) and every note stay off the customer's timeline. */
const STAFF_ONLY_EVENTS=new Set(['draft','return_draft']);
function customerHistory(q:QuoteJourney){return(q.history??[]).filter(h=>!STAFF_ONLY_EVENTS.has(h.event)).map(h=>({at:h.at,by:h.by==='customer'?'customer' as const:'studio' as const,event:h.event}))}
/** Staff and office also see the staff quote, the full timeline with notes, and how the office recorded a customer's answer. */
// Staff need customerId: Admin "History for this customer" queries by it. Customers never see it.
export function quoteStaffView(q:QuoteJourney){return{...quoteCustomerView(q),customerId:q.customerId,draft:q.draft?{revision:q.draft.revision,state:q.draft.state,lines:q.draft.lines.map(l=>({...l})),findings:q.draft.findings,returnNote:q.draft.returnNote,submittedAt:q.draft.submittedAt,...(q.draft.mustOrder?{mustOrder:true}:{})}:null,history:(q.history??[]).map(h=>({...h})),officeAnswer:q.officeAnswer??null,inspectionBookingId:q.inspectionBookingId??null}}
/** One audit entry per quote step, in the same transaction as the change. Alerts are built from these. */
export function auditQuoteStep(t:Transaction,user:AuthorizedUser,before:QuoteJourney|null,after:QuoteJourney,kind:QuoteCommand['kind']|'requested',extra:Record<string,unknown>={}){
 writeAuditLog(t,{action:`serviceQuote.${kind}`,entityType:'ServiceQuote',entityId:after.id,user,studioId:after.studioId,before:before?{phase:before.phase,version:before.version,offerRevision:before.offer?.revision??null,draftRevision:before.draft?.revision??null}:null,after:{phase:after.phase,version:after.version,offerRevision:after.offer?.revision??null,draftRevision:after.draft?.revision??null,draftState:after.draft?.state??null,totalPaise:after.offer?.totalPaise??null,customerId:after.customerId},metadata:extra});
}
/** hoursValidUntil is display-cache freshness, not an inspection appointment expiry or fee. Staff record actual arrival. */
export function hoursAgreement(config:StudioConfig,now:number){
 if(!config.updatedAt||!config.timezone||!Array.isArray(config.operatingHours)||config.operatingHours.length!==7)throw new HttpsError('failed-precondition','The studio needs to confirm opening hours.');
 const names=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
 const seen=new Set<number>();const lines=config.operatingHours.map(h=>{if(seen.has(h.dayOfWeek)||!names[h.dayOfWeek]||!/^([01]\d|2[0-3]):[0-5]\d$/.test(h.open)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(h.close))throw new HttpsError('failed-precondition','Opening hours need a studio review.');seen.add(h.dayOfWeek);return`${names[h.dayOfWeek]} ${h.closed?'closed':`${h.open}-${h.close}`}`});
 const hoursText=`${lines.join(' · ')} (${config.timezone}). ${config.holidays.length?`Closed: ${config.holidays.join(', ')}.`:''} No slot or bay reserved.`;
 return{version:`free-walkin-v1:${createHash('sha256').update(JSON.stringify({hoursText,timezone:config.timezone,feePaise:0})).digest('hex')}`,feePaise:0 as const,hoursText,hoursValidUntil:now+24*60*60*1000};
}
export const requestServiceQuote=onCall(options,async req=>{
 const user=extractCustomerUser(req);const d=parse(z.object({requestId:id,studioId:id,scope}).strict(),req.data);await enforceRateLimit(subjectFrom(user),'quote.create');const db=getFirestore();const customerId=await requireCustomerDocId(db,COLLECTIONS.customers(),user.claims.tenantId,user.uid);const ref=db.collection(collection).doc(d.requestId);
 return db.runTransaction(async t=>{
  const [prior,v,s,c]=await Promise.all([t.get(ref),t.get(db.collection(COLLECTIONS.vehicles()).doc(d.scope.vehicleId)),t.get(db.collection(COLLECTIONS.services()).doc(d.scope.serviceId)),t.get(db.collection(COLLECTIONS.studioConfig()).doc(d.studioId)),t.get(db.collection(COLLECTIONS.catalogueCustomerSnapshots()).doc(user.claims.tenantId))]);
  if(!v.exists||v.data()?.['ownerId']!==customerId||v.data()?.['tenantId']!==user.claims.tenantId)throw new HttpsError('permission-denied','Choose a car on your profile.');
  if(prior.exists){const q=prior.data()as QuoteJourney;if(q.customerId!==customerId||q.tenantId!==user.claims.tenantId||q.studioId!==d.studioId||JSON.stringify(q.scope)!==JSON.stringify(d.scope))throw new HttpsError('already-exists','Request ID already used.');return quoteCustomerView(q)}
  if(!s.exists||s.data()?.['tenantId']!==user.claims.tenantId||s.data()?.['active']!==true||s.data()?.['catalogueEntryKind']==='enquiry'||!customerOfferingVisible({id:d.scope.serviceId,...s.data()})||!customerCatalogueEligible({id:d.scope.serviceId},process.env['CATALOGUE_IDENTITY_HOLD_PREVIEW']==='true')||!c.exists||c.data()?.['tenantId']!==user.claims.tenantId)throw new HttpsError('failed-precondition','This service is not available at that studio.');
  // Product keys are not accepted as price authority. Exact product eligibility must be checked before any offer or booking.
  // The published service mode activates inspection-only behavior, not endpoint rollout.
  if(s.data()?.['customerMenu']?.bookingMode)throw new HttpsError('failed-precondition','This service is handled offline. Open its service information instead.');
  // Garage work starts with a free look at the car. Protection, detailing and modifications can be priced from the customer's answers.
  if(s.data()?.['customerMenu']?.priceMode==='inspection'&&!pricedByRequest({id:d.scope.serviceId,...s.data()}as never))throw new HttpsError('failed-precondition','Bring your car to the studio for inspection. Agree work and price before service.');
  // Duplicate quote guard: the same car and service already has an open request, so return it instead of creating another.
  {const open=await t.get(db.collection(collection).where('tenantId','==',user.claims.tenantId).where('customerId','==',customerId).limit(100));
   const dup=open.docs.map(x=>x.data()as QuoteJourney).find(x=>x.id!==d.requestId&&x.scope.vehicleId===d.scope.vehicleId&&x.scope.serviceId===d.scope.serviceId&&isOpenQuoteJourney(x));
   if(dup)return{...quoteCustomerView(dup),alreadyRequested:true as const}}
  const q=createQuoteJourney({id:d.requestId,tenantId:user.claims.tenantId,customerId,studioId:d.studioId,scope:d.scope},{uid:customerId,tenantId:user.claims.tenantId,role:'customer',studioIds:[]});t.create(ref,{...q,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});auditQuoteStep(t,user,null,q,'requested');return quoteCustomerView(q);
 });
});
/** Reference enquiries cannot book until staff propose an exact active published service and the customer accepts it. */
export const requestReferenceQuote=onCall(options,async req=>{
 const user=extractCustomerUser(req);const d=parse(z.object({requestId:id,studioId:id,referenceKey:z.string().min(1).max(160),requestedWork:z.string().trim().min(1).max(2000).optional(),vehicleId:id}).strict(),req.data);

 await enforceRateLimit(subjectFrom(user),'quote.create');const db=getFirestore();const cid=await requireCustomerDocId(db,COLLECTIONS.customers(),user.claims.tenantId,user.uid);
 return db.runTransaction(async t=>{const ref=db.collection(collection).doc(d.requestId);const[p,v,s,published]=await Promise.all([t.get(ref),t.get(db.collection(COLLECTIONS.vehicles()).doc(d.vehicleId)),t.get(db.collection(COLLECTIONS.studioConfig()).doc(d.studioId)),t.get(db.collection(COLLECTIONS.catalogueCustomerSnapshots()).doc(user.claims.tenantId))]);
 if(!v.exists||v.data()?.['ownerId']!==cid||v.data()?.['tenantId']!==user.claims.tenantId||!s.exists||s.data()?.['tenantId']!==user.claims.tenantId)throw new HttpsError('permission-denied','Choose your car and studio.');
 if(p.exists){const q=p.data()as QuoteJourney;if(q.tenantId!==user.claims.tenantId||q.customerId!==cid||q.studioId!==d.studioId||q.scope.vehicleId!==d.vehicleId||q.requestedReference?.key!==d.referenceKey||(q.requestedReference?.requestedWork??null)!==(d.requestedWork??null))throw new HttpsError('already-exists','Request ID already used.');return quoteCustomerView(q)}
 const references=published.exists?(published.data()?.['references']??[]):REFERENCE_RANGES;const reference=(references as typeof REFERENCE_RANGES).find(r=>r.key===d.referenceKey);if(!reference||!customerOfferingVisible(reference))throw new HttpsError('invalid-argument','Choose a listed product reference.');
{const open=await t.get(db.collection(collection).where('tenantId','==',user.claims.tenantId).where('customerId','==',cid).limit(100));
 const dup=open.docs.map(x=>x.data()as QuoteJourney).find(x=>x.id!==d.requestId&&x.scope.vehicleId===d.vehicleId&&x.requestedReference?.key===d.referenceKey&&(x.requestedReference?.requestedWork??null)===(d.requestedWork??null)&&isOpenQuoteJourney(x));
 if(dup)return{...quoteCustomerView(dup),alreadyRequested:true as const}}
 const q=createQuoteJourney({id:d.requestId,tenantId:user.claims.tenantId,studioId:d.studioId,customerId:cid,requestedReference:{...(reference.surface?{surface:reference.surface}:{}),...(d.requestedWork?{requestedWork:d.requestedWork}:{}),key:reference.key,brand:reference.brand,name:reference.name,group:reference.group},scope:{serviceId:null,productKey:null,vehicleId:d.vehicleId,coverage:reference.name}},{uid:cid,tenantId:user.claims.tenantId,role:'customer',studioIds:[]});
 t.create(ref,{...q,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});auditQuoteStep(t,user,null,q,'requested');return quoteCustomerView(q);
 });
});
export const updateServiceQuote=onCall(options,async req=>{
 const u=extractUser(req);assertRole(u,'customer','studio','admin');const d=parse(z.object({id,operationId:id,expectedVersion:z.number().int().positive(),command,customerContext:z.boolean().optional()}).strict(),req.data);await enforceRateLimit(subjectFrom(u),'quote.update');const db=getFirestore();const isCustomer=u.claims.role==='customer'||d.customerContext===true;const cid=isCustomer?await requireCustomerDocId(db,COLLECTIONS.customers(),u.claims.tenantId,u.uid):null;
 if(d.command.kind==='draft'||d.command.kind==='close')await assertWritesPrices(u);
 return db.runTransaction(async t=>{const ref=db.collection(collection).doc(d.id);const snap=await t.get(ref);if(!snap.exists)throw new HttpsError('not-found','Request not found.');const q=snap.data()as QuoteJourney;if(q.tenantId!==u.claims.tenantId)throw new HttpsError('permission-denied','Wrong tenant.');if(!isCustomer)assertStudio(u,q.studioId);
 const actor:QuoteActor={uid:cid??u.uid,tenantId:u.claims.tenantId,role:isCustomer?'customer':u.claims.role==='studio'?'staff':u.claims.role as QuoteActor['role'],studioIds:u.claims.role === 'admin'?[q.studioId]:u.claims.studioId?[u.claims.studioId]:[]};
 const view=(j:QuoteJourney)=>isCustomer?quoteCustomerView(j):quoteStaffView(j);
 if(d.command.kind==='offer'&&Object.prototype.hasOwnProperty.call(q.operations,d.operationId)){try{return view(transitionQuote(q,actor,d.expectedVersion,d.operationId,d.command as QuoteCommand,Date.now()).journey)}catch(e){return domainError(e)}}
 if(d.command.kind==='offer'){
 const binding=d.command.binding;if(q.scope.serviceId===null&&!binding)throw new HttpsError('failed-precondition','Select a verified published offering first.');if(q.scope.serviceId!==null&&binding)throw new HttpsError('failed-precondition','Published offering is already fixed.');const sid=q.scope.serviceId??binding!.serviceId;const sv=await t.get(db.collection(COLLECTIONS.services()).doc(sid));const data=sv.data();// A car the studio inspected may be on a studio-only garage service: the customer menu rules apply to customer requests only.
 const menuChecked=!q.inspectionBookingId;
 if(!sv.exists||data?.['tenantId']!==q.tenantId||data['active']!==true||data['catalogueEntryKind']==='enquiry'||menuChecked&&(!customerOfferingVisible({id:sid,...data})||!customerCatalogueEligible({id:sid},process.env['CATALOGUE_IDENTITY_HOLD_PREVIEW']==='true')))throw new HttpsError('failed-precondition','Service is no longer available.');
 if(binding&&q.requestedReference&&data?.['category']!==referenceServiceFamily(q.requestedReference))throw new HttpsError('failed-precondition','Choose a published offering in the requested service family.');if(binding&&(binding.productKey!==(data['productKey']??null)||binding.coverage!==data['name']))throw new HttpsError('failed-precondition','Use the exact published offering and product.');if(q.scope.serviceId!==null&&((data['productKey']??null)!==q.scope.productKey||!!q.requestedReference&&data['name']!==q.scope.coverage))throw new HttpsError('failed-precondition','Exact product binding is not verified. Confirm the published offering before quoting.');
 }
 let cmd:QuoteCommand=d.command as QuoteCommand;const now=Date.now();if(d.command.kind==='confirm_inspection'){const s=await t.get(db.collection(COLLECTIONS.studioConfig()).doc(q.studioId));if(!s.exists||s.data()?.['tenantId']!==q.tenantId)throw new HttpsError('failed-precondition','Studio hours unavailable.');const agreement=q.operations[d.operationId]&&q.inspection?q.inspection:hoursAgreement(s.data()as StudioConfig,now);if(d.command.agreedVersion!==agreement.version)throw new HttpsError('aborted','Opening hours changed. Review them again.');cmd={kind:'confirm_inspection',agreement}}
 let goodTill:number|undefined;if(actor.role==='admin'&&['offer','reopen','extend','office_answer'].includes(cmd.kind)){const s=await t.get(db.collection(COLLECTIONS.studioConfig()).doc(q.studioId));goodTill=priceGoodTill(now,rulesInForce((s.data()??{})as StudioConfig))}
 // A car here for a free check: the team's lists show who has its price now.
 const here=q.inspectionBookingId?(await t.get(db.collection(COLLECTIONS.jobs()).where('bookingId','==',q.inspectionBookingId).limit(1))).docs[0]:undefined;
 try{const out=transitionQuote(q,actor,d.expectedVersion,d.operationId,cmd,now,goodTill);if(!out.replayed){const stage=priceStage(out.journey);if(here&&(here.data()['priceStage']??null)!==stage)t.update(here.ref,{priceStage:stage,updatedAt:new Date(now).toISOString()});t.set(ref,{...out.journey,updatedAt:new Date(now).toISOString()},{merge:true});t.set(ref.collection("actions").doc(d.operationId),{actorUid:u.uid,customerId:cid,role:actor.role,kind:cmd.kind,version:out.journey.version,at:new Date(now).toISOString(),...(cmd.kind==='answer'?{decision:cmd.decision,offerRevision:cmd.offerRevision,acknowledgeReferenceMismatch:cmd.acknowledgeReferenceMismatch===true}:{}),...(cmd.kind==='offer'?{offer:{...cmd.offer},scope:{...out.journey.scope},requestedReference:q.requestedReference??null}:{})});auditQuoteStep(t,u,q,out.journey,cmd.kind,{...(cmd.kind==='answer'||cmd.kind==='office_answer'?{decision:cmd.decision}:{}),...(cmd.kind==='office_answer'?{channel:cmd.channel}:{}),...((cmd.kind==='return_draft'||cmd.kind==='office_answer'||cmd.kind==='reopen')&&cmd.note?{note:cmd.note.trim()}:{})});}return view(out.journey)}catch(e){return domainError(e)}
 });
});
export const getServiceQuotes=onCall(options,async req=>{
 const u=extractUser(req);assertRole(u,'customer','studio','admin');const d=parse(z.object({studioId:id.optional(),customerContext:z.boolean().optional(),phase:z.enum(['requested','offered','inspection_requested','inspection_confirmed','inspection_arrived','inspection_completed','accepted','declined','visit_booked']).optional(),vehicleId:id.optional(),customerId:id.optional(),cursor:z.object({createdAt:z.string(),id}).strict().optional()}).strict(),req.data);const db=getFirestore();await enforceRateLimit(subjectFrom(u),'quote.list');
 const customer=u.claims.role==='customer'||d.customerContext===true;let query=db.collection(collection).where('tenantId','==',u.claims.tenantId);
 if(customer){const cid=await requireCustomerDocId(db,COLLECTIONS.customers(),u.claims.tenantId,u.uid);query=query.where('customerId','==',cid)}else{if(!d.studioId)throw new HttpsError('invalid-argument','Choose a studio.');assertStudio(u,d.studioId);query=query.where('studioId','==',d.studioId)}
 if(!customer){if(d.vehicleId)query=query.where('scope.vehicleId','==',d.vehicleId);if(d.customerId)query=query.where('customerId','==',d.customerId)}if(d.phase)query=query.where('phase','==',d.phase);query=query.orderBy('createdAt','desc').orderBy('id','desc');if(d.cursor)query=query.startAfter(d.cursor.createdAt,d.cursor.id);const snap=await query.limit(26).get();const docs=snap.docs.slice(0,25);const quotes=await Promise.all(docs.map(async s=>{const q=s.data()as QuoteJourney;if(customer)return quoteCustomerView(q);const staffView=quoteStaffView(q);const[c,v,svc]=await Promise.all([db.collection(COLLECTIONS.customers()).doc(q.customerId).get(),db.collection(COLLECTIONS.vehicles()).doc(q.scope.vehicleId).get(),q.scope.serviceId?db.collection(COLLECTIONS.services()).doc(q.scope.serviceId).get():Promise.resolve({data:()=>undefined})]);const cd=c.data(),vd=v.data(),sd=svc.data();return{...staffView,customer:cd?.['tenantId']===u.claims.tenantId?{name:typeof cd['name']==='string'?cd['name']:null}:null,vehicle:vd?.['tenantId']===u.claims.tenantId&&vd['ownerId']===q.customerId?{make:vd['make']??null,model:vd['model']??null,registrationNumber:vd['registrationNumber']??null}:null,service:sd?.['tenantId']===u.claims.tenantId?{name:sd['name']??null}:null}}));const last=docs.at(-1);return{quotes,limited:snap.size>25,nextCursor:snap.size>25&&last?{createdAt:last.data()['createdAt'],id:last.id}:null};
});

export const getQuoteInspectionTerms=onCall(options,async req=>{const u=extractCustomerUser(req);const d=parse(z.object({id}).strict(),req.data);await enforceRateLimit(subjectFrom(u),'quote.list');const db=getFirestore();const cid=await requireCustomerDocId(db,COLLECTIONS.customers(),u.claims.tenantId,u.uid);const q=(await db.collection(collection).doc(d.id).get()).data()as QuoteJourney|undefined;if(!q||q.customerId!==cid||q.tenantId!==u.claims.tenantId)throw new HttpsError('permission-denied','Request unavailable.');const s=await db.collection(COLLECTIONS.studioConfig()).doc(q.studioId).get();if(!s.exists||s.data()?.['tenantId']!==q.tenantId)throw new HttpsError('failed-precondition','Studio hours unavailable.');return hoursAgreement(s.data()as StudioConfig,Date.now())});

/** One quote record for staff and office, e.g. on the garage inspection job page (plan step 5). Same staff view as the list. */
export const getServiceQuote=onCall({...options,invoker:'public'},async req=>{const u=extractUser(req);assertRole(u,'studio','admin');const d=parse(z.object({id}).strict(),req.data);await enforceRateLimit(subjectFrom(u),'quote.list');const q=(await getFirestore().collection(collection).doc(d.id).get()).data()as QuoteJourney|undefined;if(!q||q.tenantId!==u.claims.tenantId)throw new HttpsError('not-found','Quote not found.');assertStudio(u,q.studioId);return quoteStaffView(q)});
