import React from 'react';
import {act,create} from 'react-test-renderer';
import {it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
vi.mock('./SidePanel', () => ({ SidePanel: ({ title, sub, foot, open, children }: { title: string; sub?: string; foot?: unknown; open: boolean; children: unknown }) => open ? <section><h2>{title}</h2>{sub}{children as never}{foot as never}</section> : null }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: unknown }) => <a href={href}>{children as never}</a> }));
import {PapersView,paperPatch} from './PapersView';
import {GiftVoid} from './GiftVoid';

const text=(r:any)=>JSON.stringify(r.toJSON());
const btn=(r:any,label:string)=>r.root.findAllByType('button').find((b:any)=>b.children.some((c:any)=>typeof c==='string'&&c.includes(label)));

it('document correction warns that a reviewed paper goes back to review',async()=>{
 const paper:any={id:'p1',kind:'INSURANCE',reference:'POL1',issuedOn:null,expiresOn:'2026-12-01',notes:null,status:'VERIFIED',vehicleId:'v',verificationMode:'manual'};
 expect(paperPatch(paper,{reference:'POL1',issuedOn:'',expiresOn:'2027-12-01',notes:''})).toEqual({expiresOn:'2027-12-01'});
 const onUpdate=vi.fn().mockResolvedValue(true);let r:any;
 await act(async()=>{r=create(<PapersView filter="VERIFIED" papers={[paper]} vehiclesById={new Map()} loading={false} busy={false} error={null} message={null} onFilter={()=>{}} onResolvePlate={async()=>null} onSubmit={()=>{}} onReview={vi.fn()} onOpenEvidence={vi.fn()} onUpdate={onUpdate}/>)});
 await act(async()=>r.root.findAllByType('button').find((b:any)=>b.props.className==='of-row').props.onClick());
 expect(text(r)).toContain('back to To check');
 await act(async()=>r.root.findByProps({'aria-label':'Expires on'}).props.onChange({target:{value:'2027-12-01'}}));
 await act(async()=>btn(r,'Save changes').props.onClick());
 expect(onUpdate).toHaveBeenCalledWith(paper,{expiresOn:'2027-12-01'});
 expect(text(r)).not.toContain('Save changes');
});

it('gift void needs a valid code and a reason, asks twice, and shows only the tail',async()=>{
 const onVoid=vi.fn().mockResolvedValue({ok:true,tail:'2345'});let r:any;
 await act(async()=>{r=create(<GiftVoid onVoid={onVoid}/>)});
 const inputs=()=>r.root.findAllByType('input');
 expect(btn(r,'Stop this gift').props.disabled).toBe(true);
 await act(async()=>inputs()[0].props.onChange({target:{value:'gw-abcd-2345'}}));
 await act(async()=>inputs()[1].props.onChange({target:{value:'Bought twice by mistake'}}));
 await act(async()=>btn(r,'Stop this gift').props.onClick());
 expect(onVoid).not.toHaveBeenCalled();
 expect(text(r)).toContain('cannot be undone');
 await act(async()=>btn(r,'Yes, stop it').props.onClick());
 expect(onVoid).toHaveBeenCalledWith('GWABCD2345','Bought twice by mistake');
 expect(text(r)).toContain('Gift ending 2345 is stopped');
});

it('void panel stays separate from the read-only gift checker',()=>{
 const verify=readFileSync(new URL('./GiftVerification.tsx',import.meta.url),'utf8');
 const voidUi=readFileSync(new URL('./GiftVoid.tsx',import.meta.url),'utf8');
 expect(verify).not.toContain('voidGift');
 expect(voidUi).not.toContain('httpsCallable');
 expect(voidUi).not.toMatch(/giftId|buyerId/);
});
