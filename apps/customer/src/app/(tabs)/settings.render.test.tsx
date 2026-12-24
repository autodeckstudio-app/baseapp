import React from 'react';import{act,create,type ReactTestRenderer}from'react-test-renderer';import{describe,it,expect,vi,beforeEach}from'vitest';
const h=vi.hoisted(()=>({auth:{status:'ready',user:{uid:'u'},customerDocId:'c1',claims:{role:'customer',tenantId:'t'}} as any,load:vi.fn(),save:vi.fn(),perm:'on' as string,enable:vi.fn()}));
vi.mock('../../ui/ObjectHeader',()=>({PageScene:'PageScene',ObjectHeader:'ObjectHeader'}));vi.mock('../../ui/AccountSection',()=>({AccountSection:({children}:any)=>children}));vi.mock('../../ui/floor',()=>({panelBox:{},...Object.fromEntries(['Panel','PanelRow','Section'].map(n=>[n,(p:any)=>React.createElement(n,p,n==='Section'?p.name:null,p.children,p.trailing)]))}));vi.mock('react-native',()=>({Platform:{OS:'android'},Text:(p:any)=>React.createElement('Text',p),View:(p:any)=>React.createElement('View',p),Switch:(p:any)=>React.createElement('Switch',p),Pressable:(p:any)=>React.createElement('Pressable',p)}));
vi.mock('@react-native-async-storage/async-storage',()=>({default:{getItem:async()=>null,setItem:async()=>undefined}}));
vi.mock('@autodeck/ui/native',()=>({useExperienceTheme:()=>({colors:{}})}));
vi.mock('../../hooks/useAuth',()=>({useAuth:()=>h.auth}));
vi.mock('../../lib/push',()=>({pushPermission:()=>h.perm,enablePush:()=>h.enable()}));
vi.mock('../../lib/notification-prefs',async()=>({TOPIC_ROWS:[{key:'visits',title:'Visit updates',detail:'d'},{key:'reminders',title:'Reminders',detail:'d'},{key:'quotes',title:'Quotes and bills',detail:'d'},{key:'offers',title:'Offers',detail:'d'}],loadNotificationPrefs:(...a:any[])=>h.load(...a),saveNotificationPrefs:(...a:any[])=>h.save(...a)}));
vi.mock('../../ui/kit',()=>Object.fromEntries(['Kicker','Loading','Notice','PageHeader','Pane','Row','Screen','SectionTitle','T'].map(n=>[n,(p:any)=>React.createElement(n,p,p.children,p.trailing)])));
import Settings from './settings';
const all={push:true,quietMode:false,topics:{visits:true,reminders:true,quotes:true,offers:true}};
const sw=(r:ReactTestRenderer,label:string)=>r.root.findAll(n=>(n.type as any)==='Switch'&&n.props.accessibilityLabel===label)[0]!;
beforeEach(()=>{h.load.mockReset().mockResolvedValue(all);h.save.mockReset().mockResolvedValue(undefined);h.perm='on';h.enable.mockReset();});
describe('Settings',()=>{
 it('shows a switch for each kind of alert and saves a change',async()=>{
  let r!:ReactTestRenderer;await act(async()=>{r=create(<Settings/>);});
  expect(h.load).toHaveBeenCalledWith('c1');
  for(const l of['Visit updates','Reminders','Quotes and bills','Offers','Alerts on this phone'])expect(sw(r,l).props.value).toBe(true);
  await act(async()=>{sw(r,'Offers').props.onValueChange(false);});
  expect(h.save).toHaveBeenCalledWith('c1',{...all,topics:{...all.topics,offers:false}});
  expect(sw(r,'Offers').props.value).toBe(false);
 });
 it('puts the switch back and says so when saving fails',async()=>{
  h.save.mockRejectedValue(new Error('offline'));
  let r!:ReactTestRenderer;await act(async()=>{r=create(<Settings/>);});
  await act(async()=>{sw(r,'Reminders').props.onValueChange(false);});
  expect(sw(r,'Reminders').props.value).toBe(true);
  expect(r.root.findAll(n=>(n.type as any)==='Notice'&&n.props.title==='Not saved')).toHaveLength(1);
 });
 it('asks the browser before turning app notifications back on',async()=>{
  h.load.mockResolvedValue({...all,push:false});h.perm='prompt';h.enable.mockResolvedValue('on');
  let r!:ReactTestRenderer;await act(async()=>{r=create(<Settings/>);});
  await act(async()=>{sw(r,'Alerts on this phone').props.onValueChange(true);});
  expect(h.enable).toHaveBeenCalled();
  expect(h.save).toHaveBeenCalledWith('c1',{...all,push:true});
 });
 it('locks the app switch when the browser blocks alerts',async()=>{
  h.perm='denied';
  let r!:ReactTestRenderer;await act(async()=>{r=create(<Settings/>);});
  expect(sw(r,'Alerts on this phone').props.disabled).toBe(true);
  expect(sw(r,'Alerts on this phone').props.value).toBe(false);
 });
});
it('no language choice shows while English is the only language',async()=>{
  let r:any;await act(async()=>{r=create(<Settings/>);});
  const words=(x:any):string=>Array.isArray(x)?x.map(words).join(' '):x&&typeof x==='object'?words(x.children):String(x??'');const seen=words(r.toJSON());
  expect(seen).toContain('Tell me about');
  expect(seen).not.toMatch(/Language|English|Preview: some words/);
  expect(r.root.findAll((n:any)=>n.props.accessibilityLabel==='English')).toHaveLength(0);
});
