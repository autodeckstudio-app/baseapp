'use client';
import{useEffect,useMemo,useRef,useState}from'react';
import type{VisitBillRead,VisitRead,VisitCancelCommand}from'@autodeck/core';
import{useAdminAuth}from'../lib/auth-context';
import{reviewVisitCancellation}from'../lib/visit-cancel-service';
import{createVisitCancelJournal}from'../lib/visit-cancel-journal';
import{VisitOriginalMoneyControl}from'./VisitOriginalMoneyControl';
import{formatPaise}from'../lib/format';import{RETAINED_TRANSPORT_PREVIEW}from'../lib/use-retained-transport-preview';
const holdLabel=(value:string)=>value.includes('return review')?'Money was paid on this one, so it cannot be cancelled here.':value.includes('transport')?'Pickup or drop is on this one. Change that first.':value.includes('benefit')?'A Club wash or gift is used on this one. Take it off first.':value.includes('handover')?'The car is being handed over. Finish that first.':'Work has started on this one.';
/** Money, a trip, a Club wash or a gift is on it: the money steps take over, once joined bookings are switched on. */
const needsMoneySteps=(hold:string|null)=>RETAINED_TRANSPORT_PREVIEW&&!!hold&&['return review','transport','benefit'].some(w=>hold.includes(w));
type Review=Awaited<ReturnType<typeof reviewVisitCancellation>>;
export function VisitCancelControl({visitId,view,bill,onCancelled}:{visitId:string;view:VisitRead|null;bill:VisitBillRead|null;onCancelled:()=>void}){
 const{user,claims}=useAdminAuth(),allowed=!!user&&!!claims&&['admin'].includes(claims.role),scope=allowed?JSON.stringify([user.uid,claims.tenantId,visitId]):null;
 const epoch=useRef({scope,generation:0});if(epoch.current.scope!==scope)epoch.current={scope,generation:epoch.current.generation+1};const identity=scope?scope+'@'+epoch.current.generation:null,current=useRef(identity);current.current=identity;
 const journal=useMemo(()=>scope?createVisitCancelJournal({uid:user!.uid,tenantId:claims!.tenantId,visitId},()=>current.current===identity):null,[identity]);
 const[state,setState]=useState<{scope:string|null;restored:boolean;pending:VisitCancelCommand|null;error:string|null}>({scope:null,restored:false,pending:null,error:null});
 const[jobId,setJobId]=useState(''),[review,setReview]=useState<{view:VisitRead;jobId:string;value:Review}|null>(null),[busy,setBusy]=useState(false);const lock=useRef(false);
 const[moneyFor,setMoneyFor]=useState<{jobId:string;others:string}|null>(null);
 useEffect(()=>{let alive=true;current.current=identity;setReview(null);setJobId('');setMoneyFor(null);setBusy(false);lock.current=false;setState({scope,restored:false,pending:null,error:null});if(journal)journal.restore().then(pending=>{if(alive)setState({scope,restored:true,pending,error:null})}).catch(e=>{if(alive)setState({scope,restored:false,pending:null,error:e instanceof Error?e.message:'Saved cancellation unavailable.'})});return()=>{alive=false;if(current.current===identity)current.current=null}},[journal]);
 const active=state.scope===scope&&state.restored,visibleReview=review?.view===view&&review.jobId===jobId?review.value:null,members=view?.status==='grouped'?view.members:[],options=members.filter(m=>m.bookingId&&['PENDING_VEHICLE','STANDBY','VEHICLE_RECEIVED'].includes(m.status));
 async function run(action:()=>Promise<void>){if(lock.current||!active||!scope)return;const key=identity;lock.current=true;setBusy(true);setState(s=>({...s,error:null}));try{await action()}catch(e){if(current.current===key)setState(s=>({...s,error:e instanceof Error?e.message:'Cancellation not confirmed. Retry saved decision only.'}))}finally{if(current.current===key){lock.current=false;setBusy(false)}}}
 function inspect(id:string){setJobId(id);setReview(null);void run(async()=>{if(!view||!bill)throw Error('The visit is still loading. Try again.');const value=await reviewVisitCancellation(view,id);if(current.current!==identity)return;if(needsMoneySteps(value.cancellation.hold)){setJobId('');setMoneyFor({jobId:id,others:value.cancellation.continuingJobIds.map(nameOf).join(' and ')});}else setReview({view,jobId:id,value})})}
 function submit(){void run(async()=>{if(!journal||!view||!visibleReview||visibleReview.cancellation.hold||visibleReview.bill.reviewToken!==bill?.reviewToken)throw Error('This visit just changed. Tap Cancel again.');const key=identity,command=await journal.prepare({visitId,jobId,reviewToken:visibleReview.bill.reviewToken,operationId:crypto.randomUUID(),expectedFeePaise:visibleReview.cancellation.feePaise,reason:'Cancelled by the office',confirmed:true});if(current.current!==key)return;setState(s=>({...s,pending:command}));await journal.send();if(current.current===key){setState(s=>({...s,pending:null}));onCancelled();}})}
 function retry(){void run(async()=>{if(!journal)throw Error('Cancellation scope unavailable.');const key=identity;await journal.send();if(current.current===key){setState(s=>({...s,pending:null}));onCancelled();}})}
 if(!allowed)return null;
 const nameOf=(id:string)=>members.find(m=>m.jobId===id)?.lines.map(l=>l.name).join(' + ')??'This service';
 // Services already cancelled whose money is still to go back (or a fee still to come in), and the one being cancelled now.
 const openMoney=RETAINED_TRANSPORT_PREVIEW?[...(bill?.returnReviews??[]).filter(x=>x.returnPaise>0&&x.status!=='returned'),...(bill?.chargeReviews??[]).filter(x=>x.balancePaise>0)].map(x=>x.jobId):[];
 const moneyIds=[...new Set([...(moneyFor?[moneyFor.jobId]:[]),...openMoney])],choosing=!!moneyFor&&options.some(m=>m.jobId===moneyFor.jobId);
 const money=moneyIds.map(id=><section key={id} className="of-card of-block" aria-label={`Money for ${nameOf(id)}`}><p className="of-label">{nameOf(id)}</p><VisitOriginalMoneyControl visitId={visitId} jobId={id} name={nameOf(id)} others={moneyFor?.jobId===id?moneyFor.others:''} {...(choosing&&moneyFor?.jobId===id?{onBack:()=>setMoneyFor(null)}:{})} onChanged={onCancelled}/></section>);
 const back=()=>{setJobId('');setReview(null);setState(s=>({...s,error:null}))};
 // The money cards keep their place when the service list below them comes and goes, so a step under way is not restarted.
 const list=!(choosing||active&&!state.pending&&!options.length);
 return<>{money}{list?<section className="of-card of-block" aria-label="Cancel a service"><p className="of-label">Cancel a service</p>
  {state.scope===scope&&state.error?<p role="alert" className="of-error">{state.error}</p>:null}
  {!active?(state.error?null:<p className="of-soft">Loading</p>)
   :state.pending?<><p className="of-soft">{`We are not sure ${nameOf(state.pending.jobId)} was cancelled. Check it before you cancel another.`}</p><button className="of-btn" type="button" disabled={busy} onClick={retry}>Check now</button></>
   :jobId?<>
     <p className="of-soft">{!visibleReview?(busy?'Checking':`${nameOf(jobId)} was not checked.`):visibleReview.cancellation.hold?holdLabel(visibleReview.cancellation.hold):visibleReview.cancellation.feePaise>0?`Cancel ${nameOf(jobId)}? The fee is ${formatPaise(visibleReview.cancellation.feePaise)}.`:visibleReview.cancellation.continuingJobIds.length?`Cancel ${nameOf(jobId)}? No fee. ${visibleReview.cancellation.continuingJobIds.map(nameOf).join(' and ')} goes on.`:`Cancel ${nameOf(jobId)}? No fee.`}</p>
     <div className="of-reach"><button type="button" disabled={busy} onClick={back}>Keep it</button>{visibleReview&&!visibleReview.cancellation.hold?<button type="button" data-main disabled={busy} onClick={submit}>{busy?'Cancelling':'Yes, cancel'}</button>:null}</div>
    </>
   :options.map(m=><div className="of-strip" key={m.jobId}><b>{nameOf(m.jobId)}</b><button type="button" className="of-btn of-btn--small" aria-label={`Cancel ${nameOf(m.jobId)}`} disabled={busy||!bill} onClick={()=>inspect(m.jobId)}>Cancel</button></div>)}
 </section>:null}</>;
}
