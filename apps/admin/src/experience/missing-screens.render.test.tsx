import React from 'react';
import {act,create} from 'react-test-renderer';
import {it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
vi.mock('./SidePanel', () => ({ SidePanel: ({ title, sub, foot, open, children }: { title: string; sub?: string; foot?: unknown; open: boolean; children: unknown }) => open ? <section><h2>{title}</h2>{sub}{children as never}{foot as never}</section> : null }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: unknown }) => <a href={href}>{children as never}</a> }));
import {PapersView,paperPatch} from './PapersView';
import {GiftChange} from './GiftChange';

const text=(r:any)=>JSON.stringify(r.toJSON());
const btn=(r:any,label:string)=>r.root.findAllByType('button').find((b:any)=>b.children.some((c:any)=>typeof c==='string'&&c.includes(label)));

it('document correction warns that a reviewed paper goes back to review',async()=>{
 const paper:any={id:'p1',kind:'INSURANCE',reference:'POL1',issuedOn:null,expiresOn:'2026-12-01',notes:null,status:'VERIFIED',vehicleId:'v',verificationMode:'manual'};
 expect(paperPatch(paper,{reference:'POL1',issuedOn:'',expiresOn:'2027-12-01',notes:''})).toEqual({expiresOn:'2027-12-01'});
 const onUpdate=vi.fn().mockResolvedValue(true);let r:any;
 await act(async()=>{r=create(<PapersView filter="VERIFIED" papers={[paper]} vehiclesById={new Map()} loading={false} busy={false} error={null} message={null} onFilter={()=>{}} onResolvePlate={async()=>null} onSubmit={()=>{}} onRemove={async () => true} onReview={vi.fn()} onOpenEvidence={async()=>null} onUpdate={onUpdate}/>)});
 await act(async()=>r.root.findAllByType('button').find((b:any)=>b.props.className==='of-row').props.onClick());
 expect(text(r)).toContain('back to To check');
 await act(async()=>r.root.findByProps({'aria-label':'Expires on'}).props.onChange({target:{value:'2027-12-01'}}));
 await act(async()=>btn(r,'Save changes').props.onClick());
 expect(onUpdate).toHaveBeenCalledWith(paper,{expiresOn:'2027-12-01'});
 expect(text(r)).not.toContain('Save changes');
});

it('a gift changes by its code: more days in one tap, stopping asks once more',async()=>{
 const stop=vi.fn().mockResolvedValue({ok:true,text:'Gift ending 2345 is stopped.'}),more=vi.fn().mockResolvedValue({ok:true,text:'Gift ending 2345 is good until 30 Jan.'});let r:any;
 await act(async()=>{r=create(<GiftChange stop={stop} more={more}/>)});
 const type=()=>act(async()=>r.root.findByType('input').props.onChange({target:{value:'gw-abcd-2345'}}));
 expect(btn(r,'Stop this gift').props.disabled).toBe(true);
 await type();
 await act(async()=>btn(r,'Add 30 days').props.onClick());
 expect(more).toHaveBeenCalledWith('GWABCD2345');
 expect(text(r)).toContain('good until 30 Jan');
 await type();
 await act(async()=>btn(r,'Stop this gift').props.onClick());
 expect(stop).not.toHaveBeenCalled();
 expect(text(r)).toContain('cannot be undone');
 await act(async()=>btn(r,'Yes, stop it').props.onClick());
 expect(stop).toHaveBeenCalledWith('GWABCD2345');
});
