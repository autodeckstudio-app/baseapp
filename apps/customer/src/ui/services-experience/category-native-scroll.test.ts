import{test,expect}from'vitest';import{readFileSync}from'node:fs';import{fileURLToPath}from'node:url';
const source=readFileSync(fileURLToPath(new URL('./ServicesLanding.tsx',import.meta.url)),'utf8');
test('category rail leaves both axes to Safari native scrolling without custom gesture cancellation',()=>{expect(source).toContain('overflow-x:auto;overflow-y:hidden;touch-action:auto;');expect(source).toContain('-webkit-overflow-scrolling:touch');expect(source).toContain('flex-wrap:nowrap');expect(source).not.toContain('installCategorySwipe');expect(source).not.toContain('preventDefault');expect(source).not.toContain('touch-action:pan-y')});
const view=readFileSync(fileURLToPath(new URL('./ExperienceView.tsx',import.meta.url)),'utf8');
// The selected tab is centred inside its own strip only, so the page never jumps up or down.
test('native rail preserves selected-tab reveal and ordinary accessible buttons',()=>{expect(view).toContain('strip.scrollTo({ left:');expect(view).not.toContain('scrollIntoView({ inline');expect(source).toContain('aria-label="Service areas"');expect(source).toContain('onClick={()=>onBrowse(home)}')});
test('page swipe moves between service areas and leaves sideways strips alone',()=>{expect(view).toContain('onTouchEnd={onTouchEnd}');expect(view).toContain('.service-area-shortcuts,.focus-tabs');expect(source).toContain("tile('washing','Wash & care'")});
