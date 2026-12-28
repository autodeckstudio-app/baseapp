import React from'react';import{Pressable}from'react-native';import{act,create}from'react-test-renderer';import{it,expect,vi}from'vitest';vi.mock('./HalfNow',()=>({HalfNow:()=>'HALF NOW'}));vi.mock('./QuoteSchedule',()=>({QuoteSchedule:()=>'PICK A TIME'}));vi.mock('../lib/service-quote',()=>({getQuoteInspectionTerms:vi.fn(),updateServiceQuote:vi.fn(),quoteOperationId:()=> 'operation',SERVICE_QUOTE_JOURNEY_READY:true}));import{CustomerQuotePanel}from'./CustomerQuotePanel';import{LiveJobCard}from'./LiveJobCard';import{Button}from'./kit';
const q:any={id:'q',scope:{coverage:'Full body'},phase:'offered',offer:{revision:1,totalPaise:100000,workingMinutes:1440,included:'Exact work',excluded:'Existing damage',termsVersion:'v1'},findings:null};
it('customer sees exact offer and separate choices, never an assumed time',async()=>{let r:any;await act(async()=>{r=create(<CustomerQuotePanel quote={q} onChange={()=>{}}/>)});const labels=r.root.findAllByType(Pressable).map((b:any)=>b.props.accessibilityLabel);expect(labels).toContain('Accept this quote');expect(labels).toContain('Inspect my car first');expect(JSON.stringify(r.toJSON())).not.toContain('scheduledTime');await act(async()=>r.unmount())});
it.each(['approved','rejected','expired','cancelled','unknown'])('resolved or unknown %s approval has no approve/reject controls',async status=>{let r:any;await act(async()=>{r=create(<LiveJobCard status="IN_PROGRESS" approvals={[{id:'a',status,priceImpact:100,newTotal:200,serviceName:'More work'}as any]} busyId={null} error={null} onSee={()=>{}} onDecide={()=>{}}/>)});expect(r.root.findAllByType(Button)).toHaveLength(0);await act(async()=>r.unmount())});

import{updateServiceQuote}from'../lib/service-quote';
it('reference consent resets on revision and decline sends exact revision without booking',async()=>{let r:any;const onChange=vi.fn();const ref={...q,requestedReference:{key:'original',name:'Requested film',group:'ppf'}};vi.mocked(updateServiceQuote).mockResolvedValue({...ref,phase:'declined'});await act(async()=>{r=create(<CustomerQuotePanel quote={ref} onChange={onChange}/>);});const b=(label:string)=>r.root.findAllByType(Button).find((x:any)=>x.props.label===label)||r.root.findAllByType(Pressable).find((x:any)=>x.props.accessibilityLabel===label);expect(b('Accept this quote').props.disabled).toBe(true);await act(async()=>b('Review product difference').props.onPress());expect(b('Accept this quote').props.disabled).toBe(false);const next={...ref,offer:{...ref.offer,revision:2}};await act(async()=>r.update(<CustomerQuotePanel quote={next} onChange={onChange}/>));expect(b('Accept this quote').props.disabled).toBe(true);await act(async()=>b('Decline quote').props.onPress());expect(updateServiceQuote).toHaveBeenCalledWith(next,'operation',{kind:'answer',decision:'decline',offerRevision:2});expect(onChange).toHaveBeenCalledWith(expect.objectContaining({phase:'declined'}));await act(async()=>r.unmount())});

import{getQuoteInspectionTerms}from'../lib/service-quote';
it('inspection_requested: a failed terms fetch shows a retry, not a blank; retry loads hours and the app itself guarantees no bay',async()=>{
 const qi:any={id:'q2',scope:{coverage:'Full body'},phase:'inspection_requested',offer:null,findings:null};
 const terms={version:'t1',feePaise:0,hoursText:'Mon-Sat 09:00-21:00',hoursValidUntil:Date.now()+864e5};
 vi.mocked(getQuoteInspectionTerms).mockRejectedValueOnce(new Error('network')).mockResolvedValue(terms as any);
 let r:any;await act(async()=>{r=create(<CustomerQuotePanel quote={qi} onChange={()=>{}}/>);});
 let labels=r.root.findAllByType(Button).map((b:any)=>b.props.label);
 expect(labels).toContain('Try again');
 expect(JSON.stringify(r.toJSON())).toContain('Opening hours could not be loaded.');
 await act(async()=>r.root.findAllByType(Button).find((b:any)=>b.props.label==='Try again').props.onPress());
 await act(async()=>{});
 await act(async()=>r.root.findAllByType(Pressable).find((b:any)=>b.props.accessibilityLabel==='Opening hours').props.onPress());
 const txt=JSON.stringify(r.toJSON());
 expect(txt).toContain('Mon-Sat 09:00-21:00');
 expect(txt).toContain('No slot or bay is reserved.');
 expect(r.root.findAllByType(Button).map((b:any)=>b.props.label)).toContain('Confirm free walk-in');
 await act(async()=>r.unmount());
});

it('inspection_requested: when the server hoursText already carries the no-bay guarantee the app does not duplicate it',async()=>{
 const qi:any={id:'q3',scope:{coverage:'Full body'},phase:'inspection_requested',offer:null,findings:null};
 vi.mocked(getQuoteInspectionTerms).mockResolvedValue({version:'t2',feePaise:0,hoursText:'Walk in Mon-Sat. No slot or bay is reserved.',hoursValidUntil:Date.now()+864e5} as any);
 let r:any;await act(async()=>{r=create(<CustomerQuotePanel quote={qi} onChange={()=>{}}/>);});
 const txt=JSON.stringify(r.toJSON());
 expect(txt.match(/No slot or bay is reserved\./g)).toHaveLength(1);
 await act(async()=>r.unmount());
});

it('confirmed inspection keeps approval and no reservation visible, hours disclosure preserves exact server text',async()=>{
 const hours='Sun 10:00-19:00 · Mon 10:00-21:00 (Asia/Kolkata). No slot or bay is reserved.';
 let r:any;await act(async()=>{r=create(<CustomerQuotePanel quote={{...q,phase:'inspection_confirmed',offer:null,inspection:{hoursText:hours}}} onChange={()=>{}}/>)});
 const text=()=>JSON.stringify(r.toJSON());expect(text()).toContain('You approve before service starts');expect(text()).toContain('No slot or bay is reserved.');expect(text()).not.toContain('Sun 10:00');
 const toggle=()=>r.root.findAllByType(Pressable).find((b:any)=>b.props.accessibilityLabel==='Opening hours'||b.props.accessibilityLabel==='Hide opening hours');await act(async()=>toggle().props.onPress());expect(text()).toContain('Sun 10:00-19:00');expect(text().match(/No slot or bay is reserved\./g)).toHaveLength(1);await act(async()=>toggle().props.onPress());expect(text()).not.toContain('Sun 10:00');await act(async()=>r.unmount());
});

it('compact request preserves identity, truthful pending price, exact inspection command and expandable detail',async()=>{
 const onChange=vi.fn();const request={...q,id:'pending-car',version:4,phase:'requested',scope:{serviceId:'s1',vehicleId:'car-one',coverage:'Full body'},offer:null};
 vi.mocked(updateServiceQuote).mockClear();vi.mocked(updateServiceQuote).mockResolvedValue({...request,phase:'inspection_requested'});
 let r:any;await act(async()=>{r=create(<CustomerQuotePanel compact quote={request} serviceName="Fireball FX88" vehicleLabel="Sample sedan · SAMPLE" onChange={onChange}/>)});
 const txt=()=>JSON.stringify(r.toJSON());expect(txt()).toContain('Fireball FX88');expect(txt()).toContain('Sample sedan');expect(txt()).toContain('Price on its way');expect(txt()).not.toContain('ActivityIndicator');expect(txt()).not.toContain('Work and price to be confirmed');
 const details=r.root.findAllByType(Pressable).find((b:any)=>b.props.accessibilityLabel?.startsWith('View request details:'));await act(async()=>details.props.onPress());expect(txt()).toContain('Work and price to be confirmed');expect(txt()).not.toContain('Scheduling is not active in this candidate');
 await act(async()=>r.root.findAllByType(Button).find((b:any)=>b.props.label==='Hide details').props.onPress());expect(txt()).toContain('Price on its way');
 await act(async()=>r.root.findAllByType(Pressable).find((b:any)=>b.props.accessibilityLabel==='Inspect my car first').props.onPress());expect(updateServiceQuote).toHaveBeenCalledWith(request,'operation',{kind:'request_inspection'});expect(onChange).toHaveBeenCalledWith(expect.objectContaining({phase:'inspection_requested'}));await act(async()=>r.unmount());
});
it('compact offered quote retains exact work, total, reference consent and decisions',async()=>{
 let r:any;await act(async()=>{r=create(<CustomerQuotePanel compact quote={{...q,requestedReference:{key:'original',name:'Requested film',group:'ppf'}}} vehicleLabel="Selected car" onChange={()=>{}}/>)});
 const txt=JSON.stringify(r.toJSON());expect(txt).toContain('Exact work');expect(txt).toContain('Existing damage');expect(txt).not.toContain('Terms:');expect(txt).not.toContain('v1');const b=(label:string)=>r.root.findAllByType(Button).find((x:any)=>x.props.label===label)||r.root.findAllByType(Pressable).find((x:any)=>x.props.accessibilityLabel===label);expect(b('Accept this quote').props.disabled).toBe(true);expect(b('Decline quote')).toBeDefined();expect(b('Inspect my car first')).toBeDefined();await act(async()=>r.unmount());
});
it.each(['inspection_confirmed','inspection_arrived','inspection_completed','declined','visit_booked'])('compact %s retains request and reveals full state details',async phase=>{
 let r:any;await act(async()=>{r=create(<CustomerQuotePanel compact quote={{...q,phase,bookingId:'booking-one',offer:null,inspection:{hoursText:'Exact hours'}}} serviceName="Selected service" onChange={()=>{}}/>)});expect(JSON.stringify(r.toJSON())).toContain('Selected service');await act(async()=>r.root.findAllByType(Pressable).find((b:any)=>b.props.accessibilityLabel?.startsWith('View request details:')).props.onPress());const txt=JSON.stringify(r.toJSON());expect(txt).not.toContain('View request details');expect(txt).toContain(({inspection_confirmed:'You approve before service starts',inspection_arrived:'with the team',inspection_completed:'Inspection complete',declined:'No work or booking',visit_booked:'booking-one'}as any)[phase]);await act(async()=>r.unmount());
});
it('switching compact request identity collapses prior details instead of showing the wrong car',async()=>{
 let r:any;const a={...q,id:'a',phase:'requested',scope:{coverage:'A',vehicleId:'one'},offer:null};await act(async()=>{r=create(<CustomerQuotePanel compact quote={a} serviceName="A service" onChange={()=>{}}/>)});await act(async()=>r.root.findAllByType(Pressable).find((b:any)=>b.props.accessibilityLabel?.startsWith('View request details:')).props.onPress());await act(async()=>r.update(<CustomerQuotePanel compact quote={{...a,id:'b',scope:{coverage:'B',vehicleId:'two'}}} serviceName="B service" onChange={()=>{}}/>));const text=JSON.stringify(r.toJSON());expect(text).toContain('B service');expect(text).not.toContain('A service');expect(text).toContain('Price on its way');expect(text).not.toContain('Hide details');await act(async()=>r.unmount());
});

it('the first price has no version; a changed one shows its number top-right with an accessible name',async()=>{let r:any;await act(async()=>{r=create(<CustomerQuotePanel compact quote={q} serviceName="Service" onChange={()=>{}}/>)});expect(JSON.stringify(r.toJSON())).not.toContain('Version');await act(async()=>r.unmount());await act(async()=>{r=create(<CustomerQuotePanel compact quote={{...q,offer:{...q.offer,revision:2}}} serviceName="Long sample service title" onChange={()=>{}}/>)});expect(r.root.findAll((n:any)=>n.props.accessibilityLabel==='Quote version 2').length).toBeGreaterThan(0);const text=JSON.stringify(r.toJSON());expect(text).not.toContain('"Quote version"');expect(text).toContain('Quoted total');expect(text).toContain('Time to do the work');await act(async()=>r.unmount())});

it('an accepted price asks for a time, or for half first when we must order the product',async()=>{
 for(const mustOrder of [false,true]){let r:any;await act(async()=>{r=create(<CustomerQuotePanel quote={{...q,scope:{...q.scope,serviceId:'svc'},phase:'accepted',offer:{...q.offer,...(mustOrder?{mustOrder}:{})}}} vehicleCategory="suv" category="ppf" onBooked={()=>{}} onChange={()=>{}}/>)});
 const said=JSON.stringify(r.toJSON());expect(said.includes('HALF NOW')).toBe(mustOrder);expect(said.includes('PICK A TIME')).toBe(!mustOrder);await act(async()=>r.unmount());}
});

it.each(['offered','accepted'])('an ended %s price cannot be taken or booked, and is asked for again in one tap',async phase=>{
 const ended={...q,phase,offer:{...q.offer,goodTill:Date.now()-1000}};vi.mocked(updateServiceQuote).mockClear();vi.mocked(updateServiceQuote).mockResolvedValue({...ended,phase:'requested'});
 for(const compact of[false,true]){let r:any;await act(async()=>{r=create(<CustomerQuotePanel compact={compact} quote={ended} onChange={()=>{}} vehicleCategory="sedan" category="ppf" onBooked={()=>{}}/>)});
 expect(JSON.stringify(r.toJSON())).toContain('This price has ended');expect(JSON.stringify(r.toJSON())).not.toContain('PICK A TIME');const labels=r.root.findAllByType(Pressable).map((b:any)=>b.props.accessibilityLabel);expect(labels).not.toContain('Accept this quote');
 await act(async()=>r.root.findAllByType(Pressable).find((b:any)=>/^Ask/.test(b.props.accessibilityLabel??'')).props.onPress());expect(vi.mocked(updateServiceQuote).mock.lastCall?.[2]).toEqual({kind:'reopen'})}
});
it('a price that is still good says till when',async()=>{let r:any;await act(async()=>{r=create(<CustomerQuotePanel quote={{...q,offer:{...q.offer,goodTill:Date.now()+864e5}}} onChange={()=>{}}/>)});expect(JSON.stringify(r.toJSON())).toContain('Price is good till')});
