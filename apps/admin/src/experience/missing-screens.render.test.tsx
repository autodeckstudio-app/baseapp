import React from 'react';
import {act,create} from 'react-test-renderer';
import {it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {ExpensesView,expensePatch} from './ExpensesView';
import {PapersView,paperPatch} from './PapersView';
import {CarsView} from './CarsView';
import {GiftVoid} from './GiftVoid';
vi.mock("../lib/car-list", () => ({ useCarList: () => undefined, loadCarList: async () => undefined }));

const text=(r:any)=>JSON.stringify(r.toJSON());
const btn=(r:any,label:string)=>r.root.findAllByType('button').find((b:any)=>JSON.stringify(b.props.children).includes(label));

it('expense edit sends only the changed fields and clears vendor with null',async()=>{
 const e:any={id:'e1',amount:125000,category:'SUPPLIES',paidVia:'CASH',vendor:'Koch',date:'2026-11-03',notes:null,createdAt:'2026-11-03T10:00:00Z'};
 expect(expensePatch(e,{amountPaise:125000,category:'SUPPLIES',paidVia:'CASH',vendor:'Koch',date:'2026-11-03',notes:''})).toEqual({});
 expect(expensePatch(e,{amountPaise:150000,category:'SUPPLIES',paidVia:'UPI',vendor:'',date:'2026-11-03',notes:'Pads'})).toEqual({amount:150000,paidVia:'UPI',vendor:null,notes:'Pads'});
 const onUpdate=vi.fn();let r:any;
 await act(async()=>{r=create(<ExpensesView month="2026-11" expenses={[e]} loading={false} busy={false} error={null} message={null} onMonthChange={()=>{}} onAdd={()=>{}} onDelete={()=>{}} onUpdate={onUpdate}/>)});
 await act(async()=>btn(r,'Edit').props.onClick());
 expect(text(r)).toContain('Edit expense');
 await act(async()=>r.root.findByProps({'aria-label':'Amount in rupees'}).props.onChange({target:{value:'1500'}}));
 await act(async()=>btn(r,'Save changes').props.onClick());
 expect(onUpdate).toHaveBeenCalledWith(e,{amount:150000});
 expect(text(r)).toContain('Add an expense');
});

it('document correction warns that a reviewed paper goes back to review',async()=>{
 const paper:any={id:'p1',kind:'INSURANCE',reference:'POL1',issuedOn:null,expiresOn:'2026-12-01',notes:null,status:'VERIFIED',vehicleId:'v',verificationMode:'manual'};
 expect(paperPatch(paper,{reference:'POL1',issuedOn:'',expiresOn:'2027-12-01',notes:''})).toEqual({expiresOn:'2027-12-01'});
 const onUpdate=vi.fn().mockResolvedValue(true);let r:any;
 await act(async()=>{r=create(<PapersView filter="VERIFIED" papers={[paper]} vehiclesById={new Map()} loading={false} busy={false} error={null} message={null} onFilter={()=>{}} onResolvePlate={async()=>null} onSubmit={()=>{}} onReview={vi.fn()} onOpenEvidence={vi.fn()} onUpdate={onUpdate}/>)});
 await act(async()=>btn(r,'Correct details').props.onClick());
 expect(text(r)).toContain('back to To check');
 await act(async()=>r.root.findByProps({'aria-label':'Expires on'}).props.onChange({target:{value:'2027-12-01'}}));
 await act(async()=>btn(r,'Save changes').props.onClick());
 expect(onUpdate).toHaveBeenCalledWith(paper,{expiresOn:'2027-12-01'});
 expect(text(r)).not.toContain('Save changes');
});

it('car photo picker approves one photo for the website and marks it',async()=>{
 const l:any={id:'c1',source:'studio',status:'live',make:'Honda',model:'City',variant:null,year:2020,kmDriven:30000,fuel:'petrol',gearbox:'manual',owners:1,colour:'White',area:'Bopal',askingPrice:80000000,photoUrls:['https://example.test/a.jpg','https://example.test/b.jpg'],photoPaths:['t/listings/a.jpg','t/listings/b.jpg']};
 const onApprovePhoto=vi.fn();let r:any;
 const view=(approved:Record<string,string>)=><CarsView listings={[l]} leads={[]} loading={false} busy={false} error={null} message={null} onSave={()=>{}} onReview={()=>{}} onLead={()=>{}} onApprovePhoto={onApprovePhoto} approvedPhotos={approved}/>;
 await act(async()=>{r=create(view({}))});
 await act(async()=>btn(r,'Website photo').props.onClick());
 expect(text(r)).toContain('never shows the price');
 await act(async()=>r.root.findAllByType('button').filter((b:any)=>JSON.stringify(b.props.children).includes('Use on website'))[1].props.onClick());
 expect(onApprovePhoto).toHaveBeenCalledWith(l,'t/listings/b.jpg');
 await act(async()=>r.update(view({c1:'t/listings/b.jpg'})));
 expect(text(r)).toContain('On the website');
});

it('gift void needs a valid code and a reason, asks twice, and shows only the tail',async()=>{
 const onVoid=vi.fn().mockResolvedValue({ok:true,tail:'2345'});let r:any;
 await act(async()=>{r=create(<GiftVoid onVoid={onVoid}/>)});
 const inputs=()=>r.root.findAllByType('input');
 expect(btn(r,'Void gift').props.disabled).toBe(true);
 await act(async()=>inputs()[0].props.onChange({target:{value:'gw-abcd-2345'}}));
 await act(async()=>inputs()[1].props.onChange({target:{value:'Bought twice by mistake'}}));
 await act(async()=>btn(r,'Void gift').props.onClick());
 expect(onVoid).not.toHaveBeenCalled();
 expect(text(r)).toContain('cannot be undone');
 await act(async()=>r.root.findAllByType('button').filter((b:any)=>JSON.stringify(b.props.children).includes('Void gift'))[0].props.onClick());
 expect(onVoid).toHaveBeenCalledWith('GWABCD2345','Bought twice by mistake');
 expect(text(r)).toContain('Gift ending 2345 is void');
});

it('void panel stays separate from the read-only gift checker',()=>{
 const verify=readFileSync(new URL('./GiftVerification.tsx',import.meta.url),'utf8');
 const voidUi=readFileSync(new URL('./GiftVoid.tsx',import.meta.url),'utf8');
 expect(verify).not.toContain('voidGift');
 expect(voidUi).not.toContain('httpsCallable');
 expect(voidUi).not.toMatch(/giftId|buyerId/);
});
