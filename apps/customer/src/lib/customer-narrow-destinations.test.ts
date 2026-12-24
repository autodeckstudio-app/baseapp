import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const source=(path:string)=>readFileSync(new URL(path,import.meta.url),'utf8');
describe('narrow destination layouts',()=>{
 it('keeps membership history destinations visibly labeled',()=>{
  for(const path of ['../app/(tabs)/membership/index.tsx','../app/(tabs)/membership/usage.tsx']){
   const text=source(path);expect(text).not.toContain('<Button icon="history"');
  }
 });
 it('sends the old shop address to the store',()=>{expect(source('../app/shop.tsx')).toContain('<Redirect href={"/(tabs)/store"');});
 it('slides the budget filters sideways with usable touch targets',()=>{const text=source('../ui/CarsHub.tsx');expect(text).toContain('<ScrollView horizontal');expect(text).toContain('hitSlop={4}');expect(text).toContain('minHeight: 38');});
});
