import { describe,it,expect } from 'vitest';
import fs from 'node:fs';
import {swipeTarget} from './segment-swipe-core';
const source=fs.readFileSync(new URL('../app/(tabs)/catalogue/index.tsx',import.meta.url),'utf8');
const imagery=fs.readFileSync(new URL('./imagery.ts',import.meta.url),'utf8');
describe('Services local polish',()=>{
 it('swipes categories without wrapping or vertical capture',()=>{const keys=['all','wash','coatings','ppf','garage','mods','pickup'];expect(swipeTarget(keys,'all',-120,5)).toBe('wash');expect(swipeTarget(keys,'wash',120,5)).toBe('all');expect(swipeTarget(keys,'all',120,0)).toBeNull();expect(swipeTarget(keys,'wash',60,140)).toBeNull();});
});

describe('unified local navigation spacing',()=>{
 const read=(p:string)=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
 it('one shared safe-area bottom reserve replaces nested100px fillers',()=>{expect(read('../ui/floor.tsx')).toContain('env(safe-area-inset-bottom)');expect(read('../ui/kit.tsx')).toContain('bottom={bottomClearance}');expect(read('../ui/HomeScene.tsx')).not.toContain('paddingBottom: 100');expect(read('../app/(tabs)/garage/index.tsx')).not.toContain('paddingBottom: 100');});
 
 it('the one gifts page preserves referral and native gift gates',()=>{const gifts=read('../app/(tabs)/gifts.tsx');expect(gifts).toContain('referralShareMessage(referralCode)');expect(gifts).toContain('NATIVE_GIFT_PAYMENT_ENABLED');expect(gifts).toContain('if (!GIFT_LIVE)');});
});


describe("studio and support consolidation",()=>{it("has one help destination with hours and directions and keeps old studio links valid",()=>{const read=(p:string)=>fs.readFileSync(new URL(p,import.meta.url),"utf8");const help=read("../app/(tabs)/help.tsx");for(const x of ["StudioContactDetails","s.mapsUrl","s.address","s.phone","s.whatsapp","searchFaq"])expect(help).toContain(x);expect(read("../app/(tabs)/studio.tsx")).toContain('export { default } from "./help"');});});

describe('studio merge preserves prior visual and current-status behavior',()=>{it('removes the map, keeps a single studio direction row and live-hours status',()=>{const help=fs.readFileSync(new URL('../app/(tabs)/help.tsx',import.meta.url),'utf8');expect(help).not.toContain('StudioMapCanvas');expect(help).toContain('StudioContactDetails');expect(help).toContain('isOpenNow(liveInfo?.operatingHours,new Date(now),liveInfo?.timezone,liveInfo?.holidays??[])');const details=fs.readFileSync(new URL('../ui/StudioContactDetails.tsx',import.meta.url),'utf8');expect(help).toContain('The studio is open now');expect(help).toContain('Closed now, message us any time');expect(details).toContain('Opening hours');expect(details).not.toContain('title="Directions"');});});


