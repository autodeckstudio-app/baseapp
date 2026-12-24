"use client";
import {useEffect,useRef,useState} from 'react';
import {type StudioConfig,type InvoiceIssuer,invoiceIssuerProblem}from'@autodeck/core';
import {useAdminAuth}from'../lib/auth-context';
import {updateStudioSettings}from'../lib/studio-service';
import {Named}from'../experience/office-kit';
export function InvoiceIdentityPanel({config,onSaved}:{config:StudioConfig;onSaved:()=>void}){
 const{user,claims}=useAdminAuth();const scope=[config.id,user?.uid,claims?.tenantId,claims?.role].join('|');const live=useRef(scope);live.current=scope;const gen=useRef(0),lock=useRef(false);
 const[identity,setIdentity]=useState<InvoiceIssuer|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null),[confirmed,setConfirmed]=useState(false),[resolved,setResolved]=useState('');
 useEffect(()=>{gen.current++;lock.current=false;setBusy(false);setConfirmed(false);setError(null);setResolved(scope);setIdentity(config.invoiceIssuer??{tradeName:'',address:'',phone:'',gstRegistered:false,gstin:null});return()=>{gen.current++}},[scope,config.invoiceIssuer]);
 const allowed=!!user&&['admin'].includes(claims?.role??'')&&claims?.tenantId===config.tenantId;
 async function save(){if(live.current!==scope||!allowed||!identity||!confirmed||busy||lock.current)return;const problem=invoiceIssuerProblem(identity);if(problem){setError(problem);return;}const n=gen.current,s=scope;lock.current=true;setBusy(true);setError(null);try{await updateStudioSettings({studioId:config.id,invoiceIssuer:{tradeName:identity.tradeName,address:identity.address,phone:identity.phone,gstRegistered:false,gstin:null}});if(live.current===s&&gen.current===n){setConfirmed(false);onSaved()}}catch{if(live.current===s&&gen.current===n)setError('Identity was not confirmed saved. Refresh the current settings before retrying.')}finally{if(live.current===s&&gen.current===n){lock.current=false;setBusy(false)}}}
 if(!allowed||!identity||resolved!==scope)return null;
 return <div className="of-write of-write--wide"><p className="of-soft">Bills already made stay as they are. Check the name, address and phone against your business papers.</p>{(['tradeName','address','phone']as const).map(k=><Named key={k} name={{tradeName:'Business name',address:'Address',phone:'Phone for customers'}[k]}><input className="of-field" value={identity[k]} disabled={busy} onChange={e=>{setConfirmed(false);setIdentity(previous=>previous?{...previous,[k]:e.target.value}:previous)}}/></Named>)}<p className="of-soft">No GST is shown until you have a GST number.</p><label className="of-tick"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/><span>I checked these details</span></label>{error&&<p className="of-error" role="alert">{error}</p>}<button type="button" className="of-go" disabled={busy||!confirmed||!!invoiceIssuerProblem(identity)} onClick={()=>void save()}>{busy?'Saving':'Save'}</button></div>;
}
