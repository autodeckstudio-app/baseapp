import {describe,expect,it} from 'vitest';
import {experienceCSS,themedPanelsCSS,withMinType,MIN_TYPE_PX} from './styles';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

describe('services screens follow the brand type and theme rules',()=>{
 it('raises every pixel font size below 12px to 12px and leaves larger ones alone',()=>{
  expect(withMinType('a{font-size:7px}b{font-size: 11.5px}c{font-size:12px}d{font-size:24px}')).toBe('a{font-size:12px}b{font-size:12px}c{font-size:12px}d{font-size:24px}');
  const sizes=[...withMinType(experienceCSS+themedPanelsCSS).matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map(m=>Number(m[1]));
  expect(sizes.length).toBeGreaterThan(50);
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(MIN_TYPE_PX);
 });
 it('panel surfaces use theme variables, never the old fixed dark colours',()=>{
  expect(themedPanelsCSS).not.toMatch(/#242627|#e2c8aa|#e6c7a2|#c9ac89|#8f959c/i);
  for(const rule of ['.compare-tray{background:var(--panel)','.toast{background:var(--ink);color:var(--bg)','.condition{color:var(--ink)}'])expect(themedPanelsCSS).toContain(rule);
 });
 it('the variables the panel fixes rely on are set by the day/night theme',()=>{
  const theme=readFileSync(fileURLToPath(new URL('./theme.ts',import.meta.url)),'utf8');
  for(const v of ['bg:','panel:','ink:','muted:','line:','accent:',"'selected-border':","'sheet-shadow':"])expect(theme).toContain(v);
 });
});
