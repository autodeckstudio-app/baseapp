// Prices to write: cars that came for a free check before a price. Staff check the car, write the price, and the office sends it.
import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { TextInput, View } from "react-native";
import { httpsCallable } from "firebase/functions";
import { askedWork, writesPrices, type QuoteJourney } from "@autodeck/core";
import { Button } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { functions } from "../../lib/firebase";
import { useAuth } from "../../hooks/useAuth";
import { useMyDay } from "../../hooks/useMyDay";
import { DeskPage } from "../../components/DeskPage";
import { PricesSwitch } from "../../components/PricesSwitch";
import { ListRow, Note, Panel, Quiet, Section, Segment, TextLink, field } from "../../components/floor-kit";

const STAGES = [{ id: "inspection_confirmed", label: "Coming" }, { id: "inspection_arrived", label: "Here" }, { id: "inspection_completed", label: "Checked" }];
type Row=Pick<QuoteJourney,'requestedReference'|'id'|'customerId'|'scope'|'phase'|'version'|'findings'|'inspection'|'offer'|'draft'|'history'|'officeAnswer'>&{customer?:{name:string|null}|null;vehicle?:{make:string|null;model:string|null;registrationNumber:string|null}|null;service?:{name:string|null}|null};
import{SERVICE_QUOTES_READY as READY}from'../../lib/service-quote-release';import{QuoteJourneyPanel}from'../../components/QuoteJourneyPanel';import{QuoteHistory,type HistoryKey,type HistoryQuote}from'../../components/QuoteHistory';
export default function PricesToWrite(){
 const{stage}=useLocalSearchParams<{stage?:string}>();
 const me=useMyDay().person;
 const auth=useAuth(),[rows,setRows]=useState<Row[]>([]),[notes,setNotes]=useState<Record<string,string>>({}),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[phase,setPhase]=useState(STAGES.some(x=>x.id===stage)?stage!:'inspection_confirmed'),[cursor,setCursor]=useState<{createdAt:string;id:string}|null>(null);
 const studioId=auth.status==='ready'?auth.claims.studioId:null;
 const identity=auth.status==='ready'?JSON.stringify([auth.user.uid,auth.claims.tenantId,auth.claims.role,studioId]):null;
 const rawKey=JSON.stringify([identity,phase]),scope=useRef({rawKey,epoch:0});if(scope.current.rawKey!==rawKey)scope.current={rawKey,epoch:scope.current.epoch+1};
 const key=JSON.stringify([rawKey,scope.current.epoch]);const current=useRef(key);current.current=key;
 const generation=useRef(0),previous=useRef(key);if(previous.current!==key){previous.current=key;generation.current+=1;}
 const active=useRef(true),writeLock=useRef(false),cursorRef=useRef(cursor);cursorRef.current=cursor;
 const[loadedKey,setLoadedKey]=useState<string|null>(null);
 const load=useCallback(async(more=false)=>{
  if(!READY||!studioId||!identity||!active.current)return;
  const requestKey=key,epoch=++generation.current;setBusy(true);setError('');setMessage('');
  try{const r=await httpsCallable<unknown,{quotes:Row[];limited:boolean;nextCursor:{createdAt:string;id:string}|null}>(functions,'getServiceQuotes')({studioId,phase,...(more&&cursorRef.current?{cursor:cursorRef.current}:{})});if(current.current!==requestKey||generation.current!==epoch)return;setRows(old=>more?[...new Map([...old,...r.data.quotes].map(q=>[q.id,q])).values()]:r.data.quotes);setCursor(r.data.nextCursor);setLoadedKey(requestKey)}catch{if(current.current===requestKey&&generation.current===epoch)setError('Inspections could not load. Try again.')}finally{if(current.current===requestKey&&generation.current===epoch)setBusy(writeLock.current)}
 },[studioId,identity,key,phase]);
 useFocusEffect(useCallback(()=>{active.current=true;setRows([]);setCursor(null);setNotes({});setError('');setMessage('');setBusy(false);void load();return()=>{active.current=false;generation.current+=1};},[load]));
 async function update(q:Row,command:unknown){
  if(!READY||!identity||!active.current||writeLock.current||busy||loadedKey!==key)return;
  const requestKey=key,epoch=++generation.current;writeLock.current=true;setBusy(true);setError('');setMessage('');
  try{const r=await httpsCallable<unknown,Row>(functions,'updateServiceQuote')({id:q.id,operationId:`q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,10)}`,expectedVersion:q.version,command});if(current.current===requestKey&&generation.current===epoch){setRows(old=>r.data.phase===phase?old.map(x=>x.id===q.id?{...x,...r.data}:x):old.filter(x=>x.id!==q.id));if(r.data.phase!==phase)setMessage(r.data.phase==='inspection_arrived'?'Saved. The car is now under Here.':r.data.phase==='inspection_completed'?r.data.draft?.state==='with_office'?'The office has your price. The car is now under Checked.':'The customer has it. The car is now under Checked.':r.data.phase==='declined'?'Closed. The customer is told.':'Saved.');}}catch{if(current.current===requestKey&&generation.current===epoch)setError('That was not saved. Tap Refresh, then try again.')}finally{writeLock.current=false;if(active.current&&current.current===requestKey){if(generation.current===epoch)setBusy(false);else void load()}}
 }
 async function loadHistory(filter:HistoryKey):Promise<HistoryQuote[]>{const r=await httpsCallable<unknown,{quotes:HistoryQuote[]}>(functions,'getServiceQuotes')({studioId,...filter});return r.data.quotes}
 const carName=(q:Row)=>[q.vehicle?.make,q.vehicle?.model].filter(Boolean).join(" ")||"Car";
 const asked=(q:Row)=>q.requestedReference?[q.requestedReference.brand,q.requestedReference.name].filter(Boolean).join(" "):q.service?.name??"Service not listed now";
 const shown=loadedKey===key?rows:[],mayPrice=!me||writesPrices(me);
 return (
  <DeskPage title="Prices" sub="Cars here for a free check first" right={READY?<TextLink label="Refresh" disabled={busy} onPress={()=>void load()}/>:null} top={<PricesSwitch page="/(tabs)/service-quotes"/>}>
   <Segment tabs label="Which cars to show" disabled={busy} value={phase} options={STAGES} onChange={p=>{setPhase(p);setRows([]);setCursor(null);}}/>
   {!READY?<Quiet>Not switched on yet.</Quiet>:null}
   {error?<Note bad>{error}</Note>:null}
   {message?<Note>{message}</Note>:null}
   {!shown.length&&!error?<Quiet>{busy||loadedKey!==key?"Loading":phase==="inspection_confirmed"?"No cars coming.":phase==="inspection_arrived"?"No cars here.":"No price to write."}</Quiet>:null}
   {shown.map(q=>(
    <Section key={q.id} title={carName(q)}>
     <Panel>
      <ListRow title={askedWork(q.scope.coverage).work} sub={askedWork(q.scope.coverage).work===asked(q)?undefined:asked(q)}/>
      {askedWork(q.scope.coverage).answers?<ListRow title="They asked for" sub={askedWork(q.scope.coverage).answers} long/>:null}
      <ListRow title={q.customer?.name??"Customer"} sub={q.vehicle?.registrationNumber??undefined}/>
      {q.requestedReference?.requestedWork?<ListRow title="They asked for" sub={q.requestedReference.requestedWork} long/>:null}
      {q.findings?<ListRow title="What we found" sub={q.findings} long/>:null}
     </Panel>
     {q.phase==='inspection_arrived'&&!mayPrice?(
      <View style={{gap:10}}>
       <TextInput multiline accessibilityLabel="What we found, the customer reads this" value={notes[q.id]??''} onChangeText={s=>setNotes(old=>({...old,[q.id]:s}))} placeholder="What did you find? The customer reads this." placeholderTextColor={floor.soft} style={{...field,minHeight:104,textAlignVertical:"top"}}/>
       <Button label="Send what we found" disabled={!notes[q.id]?.trim()} loading={busy} onPress={()=>void update(q,{kind:'findings',text:notes[q.id]})}/>
      </View>
     ):null}
     <QuoteJourneyPanel quote={q} busy={busy} mayPrice={mayPrice} onCommand={c=>void update(q,c)}/>
     <QuoteHistory quote={q} busy={busy} load={loadHistory}/>
    </Section>
   ))}
   {READY&&cursor?<TextLink label="Show older" disabled={busy} onPress={()=>void load(true)}/>:null}
  </DeskPage>
 );
}
