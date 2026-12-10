import React from 'react';
import {act,create} from 'react-test-renderer';
import {it,expect,vi,beforeEach,afterEach} from 'vitest';

const h=vi.hoisted(()=>({read:vi.fn(),answer:vi.fn(),refresh:null as null|(()=>void),now:Date.parse('2026-11-14T17:00:00Z'),accepted:vi.fn(),ask:vi.fn()}));
vi.mock('../lib/visit-intake-service',()=>({readVisitIntakePage:async(...args:unknown[])=>{const rows=await h.read(...args);return Array.isArray(rows)?{intakes:rows,nextCursor:null}:rows},respondVisitIntake:(...args:unknown[])=>h.answer(...args),requestNewEstimate:(...args:unknown[])=>h.ask(...args)}));
vi.mock('../hooks/useForegroundRefresh',()=>({useForegroundRefresh:(fn:()=>void,scope:string|null)=>{h.refresh=fn;React.useEffect(()=>{if(scope)fn()},[scope])},useContentClock:()=>h.now}));
vi.mock('@autodeck/ui',()=>({formatDateShort:(iso:string)=>String(iso).slice(0,10)}));
import {useVisitEstimates} from '../hooks/useVisitEstimates';
import {VisitEstimatesSection} from './VisitEstimatesSection';

function List({selectedId=null as string|null,owner='u:t:c'}){
 const est=useVisitEstimates(owner,'c',selectedId,()=>h.accepted());
 return <VisitEstimatesSection est={est} vehicleLabel={()=>'SAMPLE CAR'}/>;
}
const estimate=(over:Record<string,unknown>={})=>({id:'i',revision:2,customerId:'c',vehicleId:'v',studioId:'s',status:'offered',expiresAt:'2026-11-14T18:00:00Z',totalAmount:35000,visitId:null,lines:[{id:'one',serviceId:'wash',name:'SAMPLE Wash',workingMinutes:180,priceKind:'fixed',totalAmount:10000},{id:'two',serviceId:'detail',name:'SAMPLE Detail',workingMinutes:480,priceKind:'quote',totalAmount:25000}],...over});
const text=(r:any)=>JSON.stringify(r.toJSON());
const button=(r:any,label:string)=>r.root.findAllByProps({label}).find((n:any)=>typeof n.type==='function');
const buttons=(r:any,label:string)=>r.root.findAllByProps({label}).filter((n:any)=>typeof n.type==='function');
afterEach(()=>vi.useRealTimers());
beforeEach(()=>{vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date(h.now));h.read.mockReset().mockResolvedValue([estimate()]);h.answer.mockReset();h.accepted.mockReset();h.ask.mockReset()});

it('one live offer: the car, the studio, the window, every amount and one exact consent',async()=>{
 let r:any;await act(async()=>{r=create(<List/>)});
 expect(text(r)).toContain('SAMPLE CAR');expect(text(r)).toContain('SAMPLE Detail');expect(text(r)).toContain('Your estimate');
 expect(text(r)).toContain('AutoDeck');expect(text(r)).toContain('valid until 2026-11-14');
 let finish:any;h.answer.mockImplementation(()=>new Promise(resolve=>finish=resolve));
 await act(async()=>button(r,'Approve all services').props.onPress());
 expect(h.answer).toHaveBeenCalledWith(expect.objectContaining({id:'i'}),'accepted');
 expect(button(r,'Approve all services').props.disabled).toBe(true);
 await act(async()=>button(r,'Approve all services').props.onPress());
 expect(h.answer).toHaveBeenCalledTimes(1);
 await act(async()=>finish({...estimate(),status:'accepted',visitId:'visit'}));
 expect(h.accepted).toHaveBeenCalledTimes(1);expect(r.toJSON()).toBeNull();
 await act(async()=>r.unmount());
});

it('an expired estimate shows no card, no amount, no badge and no banner, only a way to ask for a new one',async()=>{
 h.read.mockResolvedValue([estimate({expiresAt:'2026-11-14T16:00:00Z'})]);
 let r:any;await act(async()=>{r=create(<List/>)});
 const t=text(r);expect(t).not.toContain('Expired');expect(t).not.toContain('NEEDS YOU');expect(t).not.toContain('Approve all services');expect(t).not.toContain('SAMPLE Wash');expect(t).not.toContain('350');expect(t).not.toContain('needs review');
 expect(button(r,'Ask for a new estimate')).toBeTruthy();
 await act(async()=>r.unmount());
});
it('asking for a new estimate sends the lapsed revision once and promises no price or time',async()=>{
 h.read.mockResolvedValue([estimate({expiresAt:'2026-11-14T16:00:00Z'})]);h.ask.mockResolvedValue({intakeId:'i',revision:2,requestedAt:'2026-11-14T17:00:00Z'});
 let r:any;await act(async()=>{r=create(<List/>)});
 await act(async()=>button(r,'Ask for a new estimate').props.onPress());
 expect(h.ask).toHaveBeenCalledTimes(1);expect(h.ask).toHaveBeenCalledWith(expect.objectContaining({id:'i',revision:2}));
 expect(button(r,'Ask for a new estimate')).toBeUndefined();expect(text(r)).toContain('The studio will send you a new estimate');expect(text(r)).toContain('cannot say the price');
 await act(async()=>r.unmount());
});
it('a refused request shows plain customer words, never the server reason',async()=>{
 h.read.mockResolvedValue([estimate({expiresAt:'2026-11-14T16:00:00Z'})]);h.ask.mockRejectedValue(new Error('Estimate changed. Reload.'));
 let r:any;await act(async()=>{r=create(<List/>)});await act(async()=>button(r,'Ask for a new estimate').props.onPress());
 expect(text(r)).not.toContain('Estimate changed. Reload.');expect(text(r)).toContain('Refresh and check it again');
 await act(async()=>r.unmount());
});
it('an expired estimate a notification points at still renders nothing',async()=>{
 const expired={...estimate({id:'old',expiresAt:'2026-11-01T16:00:00Z'})};
 h.read.mockReset().mockResolvedValueOnce({intakes:[estimate()],nextCursor:null}).mockResolvedValueOnce({intakes:[expired],nextCursor:null});
 let r:any;await act(async()=>{r=create(<List selectedId="old"/>)});
 expect(h.read).toHaveBeenLastCalledWith(null,undefined,'old');
 expect(text(r)).not.toContain('Expired');
 expect(buttons(r,'Approve all services')).toHaveLength(1);
 await act(async()=>r.unmount());
});

it('decided estimates never render for the customer',async()=>{
 h.read.mockResolvedValue([estimate({id:'d',status:'declined'}),estimate({id:'a',status:'accepted'}),estimate({id:'c',status:'cancelled'})]);
 let r:any;await act(async()=>{r=create(<List/>)});
 expect(r.toJSON()).toBeNull();
 await act(async()=>r.unmount());
});

it('a draft is pricing only: no answer, and its unpriced line says the price is coming',async()=>{
 h.read.mockResolvedValue([estimate({status:'draft',totalAmount:null,expiresAt:null,lines:[{id:'one',serviceId:'wash',name:'SAMPLE Wash',workingMinutes:180,priceKind:'fixed',totalAmount:10000},{id:'two',serviceId:'detail',name:'SAMPLE Detail',workingMinutes:480,priceKind:'quote',totalAmount:null}]})]);
 let r:any;await act(async()=>{r=create(<List/>)});
 expect(buttons(r,'Approve all services')).toHaveLength(0);
 expect(text(r)).toContain('Pricing');expect(text(r)).toContain('Price coming');
 await act(async()=>r.unmount());
});

it('a refused answer shows a human sentence, never the server reason',async()=>{
 h.answer.mockRejectedValue(Error('Current customer or car needs review.'));
 let r:any;await act(async()=>{r=create(<List/>)});
 await act(async()=>button(r,'Approve all services').props.onPress());
 expect(text(r)).toContain('Your estimate was not updated');
 expect(text(r)).toContain('The studio needs to check this record');
 expect(text(r)).not.toContain('Current customer or car needs review');
 await act(async()=>r.unmount());
});

it('an old owner reply cannot surface after switching accounts; a failed refresh clears the review',async()=>{
 let finish:any;h.read.mockImplementationOnce(()=>new Promise(resolve=>finish=resolve));
 let r:any;await act(async()=>{r=create(<List/>)});
 h.read.mockResolvedValue([]);
 await act(async()=>r.update(<List owner="other"/>));
 await act(async()=>finish([estimate()]));
 expect(r.toJSON()).toBeNull();
 h.read.mockRejectedValue(Error('offline'));
 await act(async()=>h.refresh!());
 expect(text(r)).toContain('Estimates unavailable');
 await act(async()=>r.unmount());
});

it('earlier live estimates append and the cursor keeps the list exact',async()=>{
 const older={...estimate(),id:'older'},cursor={id:'i',createdAt:'2026-11-14T17:00:00.000Z'};
 h.read.mockResolvedValueOnce({intakes:[estimate()],nextCursor:cursor}).mockResolvedValueOnce({intakes:[older],nextCursor:null});
 let r:any;await act(async()=>{r=create(<List/>)});
 await act(async()=>button(r,'Load earlier estimates').props.onPress());
 expect(h.read).toHaveBeenLastCalledWith(null,cursor);
 expect(buttons(r,'Approve all services')).toHaveLength(2);
 await act(async()=>r.unmount());
});
