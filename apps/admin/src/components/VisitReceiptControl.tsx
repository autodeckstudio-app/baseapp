'use client';
import{useEffect,useMemo,useRef,useState}from'react';
import type{VisitBillRead,VisitRead,VisitReceiptCommand}from'@autodeck/core';
import{useAdminAuth}from'../lib/auth-context';
import{reviewVisitReceipt,prepareReceiptBill}from'../lib/visit-receipt-service';
import{createVisitReceiptJournal}from'../lib/visit-receipt-journal';
import{formatPaise}from'../lib/format';
type Review=Awaited<ReturnType<typeof reviewVisitReceipt>>;
export function VisitReceiptControl({visitId,view,bill,onRecorded}:{visitId:string;view:VisitRead|null;bill:VisitBillRead|null;onRecorded:()=>void}){
 const{user,claims}=useAdminAuth(),allowed=!!user&&!!claims&&['admin'].includes(claims.role),scope=allowed?JSON.stringify([user.uid,claims.tenantId,visitId]):null;
 const epoch=useRef({scope,generation:0});if(epoch.current.scope!==scope)epoch.current={scope,generation:epoch.current.generation+1};const identity=scope?scope+'@'+epoch.current.generation:null;
 const current=useRef(identity);current.current=identity;
 const journal=useMemo(()=>scope?createVisitReceiptJournal({uid:user!.uid,tenantId:claims!.tenantId,visitId},()=>current.current===identity):null,[identity]);
 const[state,setState]=useState<{scope:string|null;restored:boolean;pending:VisitReceiptCommand|null;error:string|null}>({scope:null,restored:false,pending:null,error:null});
 const[amount,setAmount]=useState(''),[method,setMethod]=useState<VisitReceiptCommand['method']>('cash'),[reference,setReference]=useState(''),[review,setReview]=useState<{view:VisitRead;value:Review}|null>(null),[busy,setBusy]=useState(false);const lock=useRef(false);
 useEffect(()=>{let alive=true;current.current=identity;setReview(null);setBusy(false);lock.current=false;setState({scope,restored:false,pending:null,error:null});if(journal)journal.restore().then(pending=>{if(alive)setState({scope,restored:true,pending,error:null})}).catch(e=>{if(alive)setState({scope,restored:false,pending:null,error:e instanceof Error?e.message:'Payments could not load.'})});return()=>{alive=false;if(current.current===identity)current.current=null}},[journal]);
 const active=state.scope===scope&&state.restored,visibleReview=review?.view===view?review.value:null;
 const change=()=>setReview(null),due=bill&&bill.balancePaise>0?String(bill.balancePaise/100):'',typed=amount===''?due:amount;
 async function run(action:()=>Promise<void>){if(lock.current||!active||!scope)return;const key=identity;lock.current=true;setBusy(true);setState(s=>({...s,error:null}));try{await action()}catch(e){if(current.current===key)setState(s=>({...s,error:e instanceof Error?e.message:'Not sure it was saved. Check before you take it again.'}))}finally{if(current.current===key){lock.current=false;setBusy(false)}}}
 function receive(){void run(async()=>{if(!view||view.status!=='grouped'||!bill)throw Error('The bill is still loading. Try again.');if(!/^\d+(?:\.\d{1,2})?$/.test(typed.trim()))throw Error('Write the amount in rupees.');const[whole,fraction='']=typed.trim().split('.'),paise=Number(whole)*100+Number(fraction.padEnd(2,'0'));if(!Number.isSafeInteger(paise)||paise<=0)throw Error('Check the amount.');const value=await reviewVisitReceipt(view,paise);if(current.current===identity){setReview({view,value})}})}
 function submit(){void run(async()=>{if(!journal||!view||!visibleReview||visibleReview.bill.reviewToken!==bill?.reviewToken)throw Error('The bill changed. Check the amount again.');const key=identity,operationId=crypto.randomUUID(),prepared=await prepareReceiptBill({visitId,reviewToken:visibleReview.bill.reviewToken,operationId,confirmed:true});if(current.current!==key)return;
 const command=await journal.prepare({visitId,billId:prepared.billId,reviewToken:visibleReview.bill.reviewToken,operationId,receivedPaise:visibleReview.allocation.receivedPaise,method,reference:reference.trim(),confirmActualReceipt:true});if(current.current!==key)return;setState(s=>({...s,pending:command}));const outcome=await journal.send();if(current.current===key){setState(s=>({...s,pending:null,error:'rejected' in outcome?'The bill changed, so this was not saved. Check the amount again.':null}));setAmount('');setReview(null);onRecorded();}})}
 function retry(){void run(async()=>{if(!journal)throw Error('Payments could not load.');const key=identity;const outcome=await journal.send();if(current.current===key){setState(s=>({...s,pending:null,error:'rejected' in outcome?'The bill changed, so this was not saved. Check the amount again.':null}));setAmount('');setReview(null);onRecorded();}})}
 if(!allowed)return null;
 const taking=visibleReview?formatPaise(visibleReview.allocation.receivedPaise):'';
 return<section className="of-card of-block" aria-label="Take payment"><p className="of-label">Take payment</p>
  {state.scope===scope&&state.error?<p role="alert" className="of-error">{state.error}</p>:null}
  {!active?(state.error?null:<p role="status" className="of-soft">Loading</p>)
  :state.pending?<><p className="of-soft">{`${formatPaise(state.pending.receivedPaise)} may already be saved. Do not take it again.`}</p><button className="of-btn of-btn--main" type="button" disabled={busy} onClick={retry}>Check now</button></>
  :bill?.balancePaise===0?<p className="of-soft">All paid.</p>
  :!bill||!view?<p className="of-soft">You can take money once every price is set.</p>
  :visibleReview?<>
    <p className="of-soft">{`Did you get ${taking}?`}</p>
    {visibleReview.allocation.entries.filter(e=>e.appliedPaise>0).map(e=><div className="of-kv" key={e.jobId}><span>{visibleReview.bill.lines.find(l=>l.jobId===e.jobId)?.name??'Service'}</span><span>{formatPaise(e.appliedPaise)}</span></div>)}
    {visibleReview.allocation.balancePaise>0?<div className="of-kv"><span>Still to pay</span><span>{formatPaise(visibleReview.allocation.balancePaise)}</span></div>:null}
    <div className="of-reach"><button type="button" disabled={busy} onClick={change}>Change</button><button type="button" data-main disabled={busy} onClick={submit}>{busy?'Saving':`Yes, ${taking}`}</button></div>
   </>
  :<>
    <div className="of-acts">
     <input className="of-field" inputMode="decimal" aria-label="Amount in rupees" value={typed} disabled={busy} onChange={e=>{setAmount(e.target.value);change()}}/>
     <select className="of-field" aria-label="How they paid" value={method} disabled={busy} onChange={e=>{setMethod(e.target.value as typeof method);change()}}><option value="cash">Cash</option><option value="upi_manual">UPI</option><option value="bank_transfer">Bank transfer</option></select>
    </div>
    {method==='cash'?null:<input className="of-field" aria-label="Payment reference" placeholder="Reference, if you have it" value={reference} maxLength={200} disabled={busy} onChange={e=>{setReference(e.target.value);change()}}/>}
    <button className="of-btn of-btn--main" type="button" disabled={busy} onClick={receive}>Take payment</button>
   </>}
 </section>
}
