import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const source=(path:string)=>readFileSync(new URL(path,import.meta.url),'utf8');
it('FAQ answers sit as one compact block under their question',()=>{const s=source('../app/(tabs)/help.tsx');expect(s).toContain('paddingBottom: 12, gap: 6');expect(s).toContain('f.facts.map');});
