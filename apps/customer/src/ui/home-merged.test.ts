import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const read=(s:string)=>readFileSync(new URL(s,import.meta.url),'utf8');
const body=read('./HomeScene.tsx');
describe('phase 1 Home',()=>{
 it('reads top to bottom as designed',()=>{const order=['accessibilityLabel="Your account"','testID="home-greeting"','p.stories ?','testID="home-state-dock"','<CarHero p={p} />','testID="home-book"','testID="home-care"','testID="home-service-shortcuts"','testID="home-club"','testID="home-reviews"','The studio,','Gift a wash'];const positions=order.map(s=>body.indexOf(s));expect(positions.every(n=>n>=0)).toBe(true);expect([...positions].sort((a,b)=>a-b)).toEqual(positions)});
 it('shows the studio stories once, as the circles row',()=>{expect(body).not.toContain('This week at the studio');expect(read('../app/(tabs)/index.tsx')).toContain('<StoryCircles groups={groups}')});
 it('switches the canonical car, never only an image',()=>{expect(body).toContain('p.onSelectCar(next.id)');expect(body).not.toContain('setActive(')});
 it('keeps real records and studio actions, with no made-up prices or arrows',()=>{for(const s of ['p.onStudio','...(p.quick ?? [])','...(p.social ?? [])','p.onMembership'])expect(body).toContain(s);for(const s of ['Example vehicle','₹','→','↗','4.9'])expect(body).not.toContain(s)});
});
