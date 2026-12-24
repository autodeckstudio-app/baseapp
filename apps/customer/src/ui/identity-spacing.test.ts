import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {metrics} from '../lib/metrics';
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');
it('identity rhythm has one eight-point spacing token',()=>{expect(metrics.identityGap).toBe(8);for(const path of ['./ProfileHero.tsx'])expect(read(path),path).toContain('metrics.identityGap')});
