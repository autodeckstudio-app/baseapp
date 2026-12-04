import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {metrics} from '../lib/metrics';
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');
it('identity rhythm has one eight-point spacing token',()=>{expect(metrics.identityGap).toBe(8);for(const path of ['./kit.tsx','./ProfileHero.tsx','./CarHero.tsx','./NextVisitHero.tsx','./GarageShowroom.tsx'])expect(read(path),path).toContain('metrics.identityGap')});
it('booking header content participates in flow, wraps badges and lets title grow',()=>{const s=read('../app/(tabs)/bookings/[id].tsx');expect(s).toContain('testID="booking-identity-stack" style={{gap:metrics.identityGap}}');expect(s).toContain('testID="booking-identity-header" style={{gap:20}}');expect(s).toContain('flexWrap:"wrap",gap: 8');expect(s).not.toContain('<T role="heading" numberOfLines={1} style={{ color: "#FFFFFF" }}>{svc?.name')});
// Owner, 3 Dec 2026: text and button share one line, and wrap to two lines on narrow screens instead of truncating.
it('car next-action sits beside its text and wraps without truncating important labels',()=>{const s=read('./CarHero.tsx');expect(s).toContain('flexWrap: "wrap"');expect(s).toContain('minWidth: 160');expect(s).not.toContain('numberOfLines={1}')});
