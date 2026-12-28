'use client';
import {useEffect,useRef,useState}from'react';
import {getCombinedReturnReview,approveCombinedReturn,lowerCombinedCharge,settleCombinedManualReturn,type CombinedReturnReview}from'../lib/combined-return-service';
import {formatPaise}from'../lib/format';
const method=(s:string)=>s==='razorpay_payment_link'?'Online':s==='cash'?'Cash':s==='upi_manual'?'UPI':'Bank transfer';
export function CombinedReturnPanel({bookingId,revision}:{bookingId:string;revision?:string}){
 const[state,setState]=useState<CombinedReturnReview|null>(null),[error,setError]=useState<string|null>(null),[busy,setBusy]=useState(false),[chosen,setChosen]=useState<string|null>(null),[more,setMore]=useState<string|null>(null);const generation=useRef(0),lock=useRef(false);
 useEffect(()=>{const n=++generation.current;setState(null);setError(null);setChosen(null);setMore(null);setBusy(false);lock.current=false;void getCombinedReturnReview(bookingId).then(r=>{if(n===generation.current)setState(r)}).catch(e=>{if(n===generation.current)setError(e instanceof Error?e.message:'This refund could not load.');});return()=>{generation.current++;};},[bookingId,revision]);
 async function run(fn:()=>Promise<unknown>){if(lock.current)return;const n=generation.current;lock.current=true;setBusy(true);setError(null);try{await fn();const r=await getCombinedReturnReview(bookingId);if(n===generation.current){setState(r);setChosen(null);setMore(null);}}catch(e){if(n===generation.current)setError(e instanceof Error?e.message:'That was not saved. Check again.');}finally{if(n===generation.current){lock.current=false;setBusy(false);}}}
 const p=state?.plan;if(!p&&!error)return null;
 /** More than the rule gives, never more than they paid. */
 const total=more===null||!/^\d+(\.\d{1,2})?$/.test(more.trim())?null:Math.round(Number(more)*100),fits=!!p&&total!==null&&total>p.refundPaise&&total<=p.paidPaise;
 async function giveMore(){const now=state!;await lowerCombinedCharge(bookingId,now.reviewToken!,now.plan!.paidPaise-total!);const fresh=await getCombinedReturnReview(bookingId);await approveCombinedReturn(bookingId,fresh.reviewToken!);}
 const back=p?.entries.filter(e=>e.returnPaise>0)??[];
 return <section className="of-card of-block" aria-label="Refund"><p className="of-label">Refund</p>
  {p?<>
   <div className="of-kv"><span>They paid</span><span>{formatPaise(p.paidPaise)}</span></div>
   {p.feePaise>0?<div className="of-kv"><span>You keep</span><span>{formatPaise(p.feePaise)}</span></div>:null}
   {back.map(e=>{const done=e.returnedPaise===e.returnPaise,online=e.method==='razorpay_payment_link';return <div key={e.key} className="of-back">
     <div className="of-kv"><span>{`${method(e.method)} back`}</span><span>{`${formatPaise(e.returnPaise)}${done?', given back':p.status==='awaiting_admin'?'':online?', on its way':', still to give'}`}</span></div>
     {p.status==='approved'&&!online&&e.returnedPaise===0?chosen===e.key
      ?<><p className="of-soft">{`Did you give ${formatPaise(e.returnPaise)} back?`}</p><div className="of-reach"><button type="button" disabled={busy} onClick={()=>setChosen(null)}>Not yet</button><button type="button" data-main disabled={busy} onClick={()=>void run(()=>settleCombinedManualReturn(bookingId,e.key,state!.reviewToken!,'Given back by the office'))}>Yes, given back</button></div></>
      :<button type="button" className="of-btn" disabled={busy} onClick={()=>setChosen(e.key)}>{`I gave the ${method(e.method).toLowerCase()} back`}</button>:null}
    </div>;})}
   {p.status!=='awaiting_admin'?null:more!==null?<>
     <label className="of-named">Give back in total, ₹<input className="of-field" inputMode="decimal" autoFocus disabled={busy} value={more} placeholder={String(p.paidPaise/100)} onChange={e=>setMore(e.target.value)}/></label>
     {more.trim()&&!fits?<p className="of-soft" role="status">{`More than ${formatPaise(p.refundPaise)}, up to ${formatPaise(p.paidPaise)}`}</p>:null}
     <button type="button" className="of-btn of-btn--main" disabled={busy||!fits||!state?.reviewToken} onClick={()=>void run(giveMore)}>{fits?`Approve ${formatPaise(total!)} refund`:'Approve refund'}</button>
     <button type="button" className="of-btn" disabled={busy} onClick={()=>setMore(null)}>Back</button>
    </>:<>
     {p.refundPaise>0?<button type="button" className="of-btn of-btn--main" disabled={busy||!state?.reviewToken} onClick={()=>void run(()=>approveCombinedReturn(bookingId,state!.reviewToken!))}>{`Approve ${formatPaise(p.refundPaise)} refund`}</button>:<p className="of-soft">Nothing goes back.</p>}
     {p.feePaise>0?<button type="button" className="of-btn" disabled={busy} onClick={()=>setMore('')}>{p.refundPaise>0?'Give back more':'Give some back'}</button>:null}
    </>}
   {p.status!=='awaiting_admin'&&p.entries.some(e=>e.requestId&&e.returnedPaise<e.returnPaise)?<a className="of-btn" href="/payments?show=refunds">See refunds</a>:null}
  </>:null}
  {error?<><p role="alert" className="of-error">{error}</p><button type="button" className="of-btn" disabled={busy} onClick={()=>void run(async()=>{})}>Check again</button></>:null}
 </section>;
}
