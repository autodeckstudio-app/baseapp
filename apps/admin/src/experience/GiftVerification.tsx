"use client";
import React,{useEffect,useRef,useState} from 'react';
import {normaliseGiftCode} from '@autodeck/core';
import {Row,Rows,Sec} from './office-kit';
export type SafeGiftResult={state:string;amountPaise:number;tail:string};
/** Minimal projection: never retain the rest of an endpoint response. */
export function safeGiftResult(raw:unknown):SafeGiftResult {
 const v=raw as Record<string,unknown>;
 if(!v||typeof v.state!=='string'||!['pending','unused','redeemed','expired','void','refunded'].includes(v.state)||typeof v.amountPaise!=='number'||!Number.isSafeInteger(v.amountPaise)||v.amountPaise<0||typeof v.tail!=='string'||!/^[A-Z2-9]{4}$/.test(v.tail))throw Error('Invalid gift response');
 return {state:v.state,amountPaise:v.amountPaise,tail:v.tail};
}
/** Entered-code checker. The page supplies the existing role-guarded lookup adapter. */
export function GiftVerification({lookup}:{lookup:(code:string)=>Promise<unknown>}){
 const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[result,setResult]=useState<SafeGiftResult|null>(null),[error,setError]=useState<string|null>(null);const request=useRef(0);const active=useRef(false);const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;++request.current}},[]);
 async function verify(){if(active.current)return;const value=normaliseGiftCode(code);setResult(null);setError(null);if(!value){setError('Enter GW followed by 8 code characters, without 0, 1, I or O.');return;}const generation=++request.current;active.current=true;setBusy(true);try{const raw=await lookup(value);if(generation===request.current)setResult(safeGiftResult(raw));}catch{if(generation===request.current)setError('Could not verify this code. Check it and retry.');}finally{active.current=false;if(mounted.current)setBusy(false);}}
 return (
  <Sec title="Check a gift">
   <form className="of-write" onSubmit={e=>{e.preventDefault();void verify()}}>
    <input className="of-field" aria-label="Gift code" value={code} autoComplete="off" maxLength={40} onChange={e=>{++request.current;setCode(e.target.value);setResult(null);setError(null)}} placeholder="GW-XXXX-XXXX"/>
    <button type="button" className="of-go" disabled={busy||!code.trim()} onClick={()=>void verify()}>{busy?'Checking':'Check'}</button>
    {error?<p role="alert" className="of-error">{error}</p>:null}
    {result?<div role="status"><Rows><Row title={new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2}).format(result.amountPaise/100)} sub={`Code ending ${result.tail}`} end={{pending:'Awaiting payment',unused:'Unused',redeemed:'Used',expired:'Expired',void:'Stopped',refunded:'Refunded'}[result.state]??''} tone="plain"/></Rows></div>:null}
   </form>
  </Sec>
 );
}
