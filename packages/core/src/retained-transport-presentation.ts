import type{RetainedTransportPhysical}from'./retained-transport-read.js';
/** Proposed concise labels only. Never a write permission or status rewrite. */
export function retainedTransportLabel(p:RetainedTransportPhysical):string{
 if(p.physicalState==='closed_unused')return'Closed, the rest was not needed';
 if(p.physicalState==='completed')return'All done';
 if(p.requiresExplicitUnusedClosure&&!p.neededLegs.length)return'The rest is not needed';
 return p.neededLegs.length===2?'Pickup and drop to do':p.neededLegs[0]==='pickup'?'Pickup to do':p.neededLegs[0]==='drop'?'Drop to do':'Being checked';
}
