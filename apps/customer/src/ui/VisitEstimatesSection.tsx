import {View} from 'react-native';
import type {VisitIntakeRead} from '@autodeck/core';
import {formatDateShort} from '@autodeck/ui';
import {space} from '@autodeck/ui/theme';
import {Button,Chip,Notice,Pane,SectionTitle,T,rupees} from './kit';
import {STUDIO_INFO} from '../lib/studio-info';
import {estimateSectionTitle,estimateView,type EstimateView} from '../lib/visit-estimate-view';
import type {VisitEstimates} from '../hooks/useVisitEstimates';

// Label left, value right on one line; actions side by side.
const row={flexDirection:'row' as const,alignItems:'center' as const,justifyContent:'space-between' as const,gap:12};

/** One live estimate. Every state names the car and the studio, says when it
 * applies, and offers the real next action or none at all. */
function VisitEstimateCard({i,view,car,busy,onAnswer}:{i:VisitIntakeRead;view:EstimateView;car:string;busy:boolean;onAnswer:(i:VisitIntakeRead,d:'accepted'|'declined')=>void}){
 const timing=view.timingKind==='pricing'?'being priced now':`valid until ${view.timingAt?formatDateShort(view.timingAt):'today'}`;
 return <Pane pad="inset">
  <View style={{gap:10}}>
   <View style={row}>
    <View style={{flex:1,minWidth:0}}>
     <T role="heading">{car}</T>
     <T role="caption" tone="secondary">{`${STUDIO_INFO.name}, ${timing}`}</T>
    </View>
    <Chip label={view.chip} tone={view.tone}/>
   </View>
   {i.lines.map(l=><View key={l.id} style={row}><T role="body" style={{flex:1}}>{l.name}</T><T role="bodyStrong">{l.totalAmount===null?'Price coming':rupees(l.totalAmount)}</T></View>)}
   {i.totalAmount!==null?<View style={[row,{borderTopWidth:1,borderTopColor:'rgba(127,127,127,.25)',paddingTop:10}]}><T role="heading">Total</T><T role="heading">{rupees(i.totalAmount)}</T></View>:null}
   <T role="caption" tone="secondary">{view.note}</T>
   {view.answer?<View style={row}>
    <Button kind="quiet" label="Decline" disabled={busy} onPress={()=>onAnswer(i,'declined')} style={{flex:1,minWidth:0,marginTop:0}}/>
    <Button label="Approve all services" disabled={busy} busy={busy} onPress={()=>onAnswer(i,'accepted')} style={{flex:1.45,minWidth:0,marginTop:0}}/>
   </View>:null}
  </View>
 </Pane>;
}

/** The customer's live estimates, under the tab that owns them. Nothing is
 * drawn when nothing is live: an expired offer leaves no card behind. */
export function VisitEstimatesSection({est,vehicleLabel}:{est:VisitEstimates;vehicleLabel:(id:string)=>string}){
 if(!est.live.length&&!est.error&&!est.lapsed)return null;
 return <View style={{gap:space.line}}>
  {est.lapsed?<Pane pad="inset"><View style={{gap:10}}>
   <T role="heading">{vehicleLabel(est.lapsed.vehicleId)}</T>
   <T role="body">{est.asked?'The studio will send you a new estimate. We cannot say the price or when until they do.':'Your last estimate has run out.'}</T>
   {est.asked?null:<Button label="Ask for a new estimate" disabled={!!est.busy} busy={!!est.busy} onPress={()=>void est.ask()}/>}
  </View></Pane>:null}
  {est.live.length?<SectionTitle>{estimateSectionTitle(est.live.length)}</SectionTitle>:null}
  {est.error?<Notice title="Your estimate was not updated" body={est.error} action={<Button kind="quiet" icon="refresh" label="Refresh" onPress={()=>void est.load()}/>}/>:null}
  {est.live.map(i=>{const view=estimateView(i,est.now)!;return <VisitEstimateCard key={i.id} i={i} view={view} car={vehicleLabel(i.vehicleId)} busy={est.busy===i.id} onAnswer={(x,d)=>void est.answer(x,d)}/>})}
  {est.cursor?<Button kind="quiet" label="Load earlier estimates" disabled={!!est.busy} onPress={()=>void est.load(est.cursor!)}/>:null}
 </View>;
}
