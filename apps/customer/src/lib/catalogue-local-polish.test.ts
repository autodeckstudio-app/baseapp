import { describe,it,expect } from 'vitest';
import fs from 'node:fs';
import {swipeTarget} from './segment-swipe-core';
import {SERVICE_TYPES} from './services-tree';
const source=fs.readFileSync(new URL('../app/(tabs)/catalogue/index.tsx',import.meta.url),'utf8');
const imagery=fs.readFileSync(new URL('./imagery.ts',import.meta.url),'utf8');
describe('Services local polish',()=>{
 it('uses same booking gesture and isolates route/search drilldowns',()=>{expect(source).not.toContain('useSegmentSwipe(');expect(source).not.toContain('swipe.handlers');const journey=fs.readFileSync(new URL('../ui/ServiceJourney.tsx',import.meta.url),'utf8');expect(journey).toContain('filterSwipe.enabled?innerSwipe.handlers');expect(source).toContain('bottomClearance={24}');expect(source).toContain('minHeight: Math.max(winH - 300, 480)');});
 it('swipes categories without wrapping or vertical capture',()=>{const keys=['all','wash','coatings','ppf','garage','mods','pickup'];expect(swipeTarget(keys,'all',-120,5)).toBe('wash');expect(swipeTarget(keys,'wash',120,5)).toBe('all');expect(swipeTarget(keys,'all',120,0)).toBeNull();expect(swipeTarget(keys,'wash',60,140)).toBeNull();});
 it('brand branches use official contained marks, not first product images',()=>{const explorer=fs.readFileSync(new URL('../ui/ServicesExplorer.tsx',import.meta.url),'utf8');expect(explorer).toContain('BRAND_LOGOS[title]');expect(explorer).toContain('resizeMode="contain"');for(const name of ['XPEL','3M','LLumar','Garware','Kovalent','Fireball'])expect(fs.readFileSync(new URL('./brand-logos.ts',import.meta.url),'utf8')).toContain(name+ (name==='3M'?"'":""));});
 it('all enquiry type keys have intentional matching imagery',()=>{for(const n of Object.values(SERVICE_TYPES).flat().filter(def=>def.enquiryOnly))expect(imagery).toMatch(new RegExp('(?:["\\\']?'+n.key+'["\\\']?)\\s*:'));});
});

describe('unified local navigation spacing',()=>{
 const read=(p:string)=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
 it('one shared safe-area bottom reserve replaces nested100px fillers',()=>{expect(read('../ui/kit.tsx')).toContain('calc(${bottomClearance}px + env(safe-area-inset-bottom))');expect(read('../ui/HomeView.tsx')).not.toContain('paddingBottom: 100');expect(read('../app/(tabs)/garage/index.tsx')).not.toContain('paddingBottom: 100');});
 
 it('drawer opens a single page and that page preserves referral and native gift gates',()=>{const d=read('./drawer-items.ts');expect(d).toContain('key: "friends-gifts"');expect(d).not.toContain('key: "friend"');expect(d).not.toContain('key: "gifts"');const gifts=read('../app/(tabs)/gifts.tsx');expect(gifts).toContain('referralShareMessage(referralCode)');expect(gifts).toContain('NATIVE_GIFT_PAYMENT_ENABLED');expect(gifts).toContain('if (!GIFT_LIVE)');});
});


describe("studio and support consolidation",()=>{it("has one help destination with hours and directions and keeps old studio links valid",()=>{const read=(p:string)=>fs.readFileSync(new URL(p,import.meta.url),"utf8");expect(read("./drawer-items.ts")).not.toContain('key: "studio"');expect(read("./drawer-items.ts")).toContain('label: "Help & contact"');const help=read("../app/(tabs)/help.tsx");for(const x of ["StudioContactDetails","s.mapsUrl","s.address","s.phone","s.whatsapp","searchFaq"])expect(help).toContain(x);expect(read("../app/(tabs)/studio.tsx")).toContain('export { default } from "./help"');});});

describe('studio merge preserves prior visual and current-status behavior',()=>{it('removes the map, keeps a single studio direction row and live-hours status',()=>{const help=fs.readFileSync(new URL('../app/(tabs)/help.tsx',import.meta.url),'utf8');expect(help).not.toContain('StudioMapCanvas');expect(help).toContain('StudioContactDetails');expect(help).toContain('isOpenNow(liveInfo?.operatingHours,new Date(now),liveInfo?.timezone,liveInfo?.holidays??[])');const details=fs.readFileSync(new URL('../ui/StudioContactDetails.tsx',import.meta.url),'utf8');expect(details).toContain('OPEN NOW');expect(details).toContain('CLOSED NOW');expect(details).toContain('Opening hours');expect(details).not.toContain('title="Directions"');});});

describe('preview service navigation scope',()=>{it('removes only the decorative car caption and places visual disclaimer after all category branches',()=>{const read=(p:string)=>fs.readFileSync(new URL(p,import.meta.url),'utf8');const explorer=read('../ui/ServicesExplorer.tsx');expect(explorer.lastIndexOf('Illustrations, not product/past-job photos.')).toBeGreaterThan(explorer.lastIndexOf('label="Change brand"'));expect(explorer).toContain('ServicePageHeader');expect(read('../app/(tabs)/catalogue/index.tsx')).not.toContain('For your {pricingVehicle.vehicle');expect(read('../app/(tabs)/catalogue/[id].tsx')).not.toContain('for your {pricingVehicle.vehicle');expect(read('../app/(tabs)/catalogue/[id].tsx')).toContain('breakdown:priceBreakdown');expect(read('../app/(tabs)/catalogue/enquiry.tsx')).toContain('ReferenceProductDetail');expect(read('../ui/ReferenceProductDetail.tsx')).toContain('ServicePageHeader');});});

it('top-level service filters share All heading spacing, drilldown breadcrumbs only appear within families',()=>{const explorer=fs.readFileSync(new URL('../ui/ServicesExplorer.tsx',import.meta.url),'utf8');expect(explorer).toContain('crumbs={!family?[]:[');expect(explorer).toContain('context={!family?undefined');});
