'use client';
import{useEffect,useRef,useState}from'react';
import{httpsCallable}from'firebase/functions';
import{useAdminAuth}from'../lib/auth-context';
import{assertConnectedVisitTarget}from'../lib/connected-visit-release';
import{formatPaise}from'../lib/format';
import type{OriginalMoneyReview}from'../lib/original-money-review';
type Command={visitId:string;jobId:string;reviewToken:string;operationId:string;receivedPaise:number;method:'cash'|'upi_manual'|'bank_transfer';reference:string;confirmActualReceipt:true};
function parse(v:unknown,visitId:string,jobId:string):Command{const c=v as Command;if(!c||c.visitId!==visitId||c.jobId!==jobId||! /^[a-f0-9]{64}$/.test(c.reviewToken)||! /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(c.operationId)||!Number.isSafeInteger(c.receivedPaise)||c.receivedPaise<=0||!['cash','upi_manual','bank_transfer'].includes(c.method)||typeof c.reference!=='string'||c.reference.length>200||c.confirmActualReceipt!==true||Object.keys(c).some(k=>!['visitId','jobId','reviewToken','operationId','receivedPaise','method','reference','confirmActualReceipt'].includes(k)))throw Error('Saved charge receipt needs review');return c;}
/** This proposal uses the existing receipt form vocabulary. Response loss keeps
 * the exact counted-money decision; no retry can start a second collection. */
export function VisitCancellationChargeReceipt({review:r,onChanged}:{review:OriginalMoneyReview;onChanged:()=>void}){
 const{user,claims}=useAdminAuth(),scope=user&&claims&&['admin'].includes(claims.role)?JSON.stringify([user.uid,claims.tenantId,r.visitId,r.jobId]):null,key=scope?'autodeck.charge-receipt.'+scope:null,epoch=useRef({scope,generation:0});if(epoch.current.scope!==scope)epoch.current={scope,generation:epoch.current.generation+1};const identity=scope?scope+'@'+epoch.current.generation:null,live=useRef(identity);live.current=identity;
 const[amount,setAmount]=useState(String((r.balancePaise??0)/100)),[method,setMethod]=useState<Command['method']>('cash'),[ready,setReady]=useState(false),[pending,setPending]=useState<Command|null>(null),[preview,setPreview]=useState<Command|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);const lock=useRef(false);
 useEffect(()=>{live.current=identity;setReady(false);setPreview(null);setPending(null);setBusy(false);lock.current=false;try{if(!key)return;const saved=localStorage.getItem(key);if(saved)setPending(parse(JSON.parse(saved),r.visitId,r.jobId));setReady(true)}catch{setError('We could not read the last step on this computer. Try another browser.')}return()=>{if(live.current===identity)live.current=null}},[identity]);
 function changed(){setPreview(null);setError(null)}
 function inspect(){changed();const raw=amount.trim();if(!/^\d+(?:\.\d{1,2})?$/.test(raw)){setError('Enter the amount in rupees');return}const[whole,fraction='']=raw.split('.'),paise=Number(whole)*100+Number(fraction.padEnd(2,'0'));if(!Number.isSafeInteger(paise)||paise<=0||paise>r.balancePaise!){setError('That is more than the fee. Check the amount.');return}setPreview({visitId:r.visitId,jobId:r.jobId,reviewToken:r.reviewToken!,operationId:crypto.randomUUID(),receivedPaise:paise,method,reference:'',confirmActualReceipt:true})}
 async function submit(){if(!scope||!key||!ready||lock.current||!pending&&!preview)return;const activeIdentity=identity,c=parse(pending??preview,r.visitId,r.jobId);lock.current=true;setBusy(true);setError(null);try{if(!pending){localStorage.setItem(key,JSON.stringify(c));setPending(c)}const s=await import('../lib/firebase');if(live.current!==activeIdentity)return;assertConnectedVisitTarget(s);const out=(await httpsCallable(s.functions,'recordVisitCancellationCharge')(c)).data as any;if(live.current!==activeIdentity)return;if(out?.rejected!==true&&(typeof out?.receiptId!=='string'||out.receivedPaise!==c.receivedPaise))throw Error();localStorage.removeItem(key);setPending(null);setPreview(null);if(out.rejected)setError('The fee changed, so nothing was saved. Look again.');onChanged()}catch{if(live.current===activeIdentity)setError('We did not get an answer. Check it before you try again.')}finally{if(live.current===activeIdentity){lock.current=false;setBusy(false)}}}
 if(!scope)return null;
 const how=method==='cash'?'in cash':method==='upi_manual'?'by UPI':'by bank transfer';
 return<>
  {error?<p className="of-error" role="alert">{error}</p>:null}
  {r.balancePaise===0?<p className="of-soft">The fee is paid.</p>
   :!ready?null
   :pending?<><p className="of-soft">{`We are not sure ${formatPaise(pending.receivedPaise)} was saved. Do not take it again.`}</p><div className="of-reach"><button type="button" data-main disabled={busy} onClick={()=>void submit()}>{busy?'Checking':'Check now'}</button></div></>
   :preview?<><p className="of-soft">{`Did you get ${formatPaise(preview.receivedPaise)} ${how}?`}</p><div className="of-reach"><button type="button" disabled={busy} onClick={changed}>Not yet</button><button type="button" data-main disabled={busy} onClick={()=>void submit()}>{busy?'Saving':`Yes, ${formatPaise(preview.receivedPaise)}`}</button></div></>
   :<><p className="of-soft">{`${formatPaise(r.balancePaise!)} fee to take${r.receivedPaise?`. ${formatPaise(r.receivedPaise)} is already paid`:''}.`}</p>
     <label className="of-label">Amount (₹)<input className="of-field" inputMode="decimal" disabled={busy} value={amount} onChange={e=>{setAmount(e.target.value);changed()}}/></label>
     <label className="of-label">Paid by<select className="of-field" value={method} disabled={busy} onChange={e=>{setMethod(e.target.value as Command['method']);changed()}}><option value="cash">Cash</option><option value="upi_manual">UPI</option><option value="bank_transfer">Bank transfer</option></select></label>
     <div className="of-reach"><button type="button" data-main disabled={busy} onClick={inspect}>Take payment</button></div></>}
 </>;
}
