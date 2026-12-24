import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const source=(path:string)=>readFileSync(new URL(path,import.meta.url),'utf8');
it('booking car text can shrink and Change car keeps a full tap target beside it',()=>{const s=source('../app/(tabs)/book/[serviceId].tsx');expect(s).toContain('minWidth:0,gap:2');expect(s).toContain('accessibilityLabel="Change car"');expect(s).toContain('minHeight:44,justifyContent:"center"');});
it('FAQ answers sit as one compact block under their question',()=>{const s=source('../app/(tabs)/help.tsx');expect(s).toContain('paddingBottom: 12, gap: 6');expect(s).toContain('f.facts.map');});
