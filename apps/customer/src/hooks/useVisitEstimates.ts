import {useCallback,useEffect,useRef,useState} from 'react';
import type {VisitIntakeCursor,VisitIntakeRead} from '@autodeck/core';
import {readVisitIntakePage,respondVisitIntake} from '../lib/visit-intake-service';
import {useForegroundRefresh,useContentClock} from './useForegroundRefresh';
import {estimateView} from '../lib/visit-estimate-view';
import {customerErrorCopy} from '../lib/server-error';

/** The customer's live estimates, so the Bookings screen can place them under
 * the tab that owns them and keep its empty states honest. Expired, decided and
 * closed records never leave this hook: they are not the customer's surface. */
export type VisitEstimates={
 owner:string|null;
 /** Live only: a draft being priced, or an offer inside its window. */
 live:VisitIntakeRead[];
 cursor:VisitIntakeCursor|null;
 /** Already customer wording (customerErrorCopy); never a raw server reason. */
 error:string|null;
 busy:string|null;
 now:number;
 needsYou:boolean;
 load:(cursor?:VisitIntakeCursor)=>Promise<void>;
 answer:(i:VisitIntakeRead,decision:'accepted'|'declined')=>Promise<void>;
};

const EMPTY:VisitEstimates={owner:null,live:[],cursor:null,error:null,busy:null,now:Date.now(),needsYou:false,load:async()=>{},answer:async()=>{}};

export function useVisitEstimates(owner:string|null,customerId:string|null,selectedId:string|null,onAccepted?:()=>void):VisitEstimates{
 const live=useRef(owner);live.current=owner;
 const generation=useRef(0),lock=useRef<string|null>(null);
 const[state,setState]=useState<{owner:string|null;rows:VisitIntakeRead[];cursor:VisitIntakeCursor|null;error:string|null}>({owner:null,rows:[],cursor:null,error:null});
 const[busy,setBusy]=useState<string|null>(null);
 const load=useCallback(async(cursor?:VisitIntakeCursor)=>{
  if(!owner||!customerId||lock.current)return;
  const n=++generation.current;
  try{
   const page=await readVisitIntakePage(null,cursor);let rows=page.intakes;
   // A notification names one estimate; it must open even when it is not on the first page.
   if(selectedId&&!cursor&&!rows.some(i=>i.id===selectedId)){const target=await readVisitIntakePage(null,undefined,selectedId);if(target.intakes.length!==1||target.intakes[0]!.id!==selectedId)throw Error('Estimate unavailable.');rows=[target.intakes[0]!,...rows]}
   if(rows.some(i=>i.customerId!==customerId))throw Error('Estimate owner changed.');
   if(live.current===owner&&generation.current===n)setState(old=>({owner,rows:cursor?[...new Map([...old.rows,...rows].map(i=>[i.id,i])).values()]:rows,cursor:page.nextCursor,error:null}));
  }catch{
   if(live.current===owner&&generation.current===n)setState(old=>({owner,rows:cursor?old.rows:[],cursor:cursor??null,error:'Estimates unavailable. Try again.'}));
  }
 },[owner,customerId,selectedId]);
 useEffect(()=>{setState({owner,rows:[],cursor:null,error:null});setBusy(null);return()=>{generation.current++}},[owner]);
 useForegroundRefresh(()=>void load(),owner?`${owner}:${selectedId??''}`:null);
 const now=useContentClock(owner,state.rows.map(i=>i.expiresAt));
 const answer=useCallback(async(i:VisitIntakeRead,decision:'accepted'|'declined')=>{
  if(!owner||lock.current||!estimateView(i,Date.now()))return;
  const key=owner;generation.current++;lock.current=i.id;setBusy(i.id);
  try{
   const result=await respondVisitIntake(i,decision);
   if(live.current!==key)return;
   if(result.id!==i.id||result.revision!==i.revision||result.status!==decision)throw Error('Decision not confirmed.');
   setState(s=>({...s,rows:s.rows.filter(r=>r.id!==i.id),error:null}));
   if(decision==='accepted')onAccepted?.();
  }catch(e){if(live.current===key)setState(s=>({...s,error:customerErrorCopy(e instanceof Error?e.message:'','We could not send your answer. Try again, or call the studio.')}))}
  finally{lock.current=null;if(live.current===key)setBusy(null)}
 },[owner,onAccepted]);
 if(!owner)return{...EMPTY,owner};
 const rows=state.owner===owner?state.rows:[];
 const visible=rows.filter(r=>estimateView(r,now));
 return{
  owner,live:visible,
  cursor:state.owner===owner?state.cursor:null,error:state.owner===owner?state.error:null,busy,now,
  needsYou:visible.some(r=>estimateView(r,now)!.state==='needs_you'),load,answer,
 };
}
