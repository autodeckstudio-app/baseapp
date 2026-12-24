import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {metrics} from '../lib/metrics';
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');
it('identity rhythm has one eight-point spacing token',()=>{expect(metrics.identityGap).toBe(8);for(const path of ['./ProfileHero.tsx','./CarHero.tsx'])expect(read(path),path).toContain('metrics.identityGap')});
// Owner, 3 Dec 2026: text and button share one line, and wrap to two lines on narrow screens instead of truncating.
it('car next-action sits beside its text and wraps without truncating important labels',()=>{const s=read('./CarHero.tsx');expect(s).toContain('flexWrap: "wrap"');expect(s).toContain('minWidth: 160');expect(s).not.toContain('numberOfLines={1}')});
