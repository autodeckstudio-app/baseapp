import {it,expect} from 'vitest';
import {visitCancellationFee,type SharedVisit,type VisitMember} from '@autodeck/core';
import {readFileSync} from 'node:fs';
it('another continuing service waives fee without redistributing or recomputing the target policy base',()=>{
 const visit={id:'v',tenantId:'t',studioId:'s',customerId:'c',vehicleId:'car',revision:1,jobIds:['a','b']} as SharedVisit;
 const m=(id:string,status='PENDING_VEHICLE')=>({id,tenantId:'t',studioId:'s',customerId:'c',vehicleId:'car',visitId:'v',status}) as VisitMember;
 expect(visitCancellationFee(visit,[m('a'),m('b')],'a',21240).feePaise).toBe(0);
 expect(visitCancellationFee(visit,[m('a'),m('b','CANCELLED')],'a',21240).feePaise).toBe(21240);
});
it('read and cancel adapters charge the cancelled booking, not the whole visit',()=>{
 for(const p of ['functions/src/functions/visit/getVisitBill.ts','functions/src/functions/visit/cancelVisitService.ts']){
 const s=readFileSync(new URL('../../../../'+p,import.meta.url),'utf8');expect(s).toMatch(/cancelTerms\((target\.booking|b) as Booking/);expect(s).toContain('visitCancellationFee(');
 }
});
