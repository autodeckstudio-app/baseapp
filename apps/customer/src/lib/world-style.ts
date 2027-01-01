// The looks of the studio world: the hall's canvas, the car in it, and the pane that grows out of what was touched.
import { worldHall } from "@autodeck/ui/tokens";

export const WORLD_CSS = `
.wd{position:absolute;inset:0;overflow:hidden;contain:strict;background:${worldHall.before}}
.wd-still{background-color:${worldHall.canvas};background-image:url(/world/still.webp);background-repeat:no-repeat}
.wd-air,.wd-cars,.wd-shade{position:absolute;inset:0;width:100%;height:100%}
.wd-air{opacity:0;transition:opacity .5s}.wd-air.wd-here{opacity:1}
.wd-shade{background:${worldHall.dim};opacity:0;pointer-events:none}
.wd-car{position:absolute;left:0;top:0;width:400px;height:300px;transform-origin:0 0;opacity:0;transition:opacity .25s;will-change:transform}
.wd-car.wd-here{opacity:var(--near,1)}.wd-car.wd-out{opacity:0}
.wd-car img{position:absolute;inset:0;width:100%;height:100%;user-select:none;-webkit-user-drag:none}
.wd-car:before{content:"";position:absolute;left:5%;right:3%;top:66%;height:17%;border-radius:50%;background:radial-gradient(closest-side,rgba(28,34,44,.6),rgba(28,34,44,.34) 55%,transparent)}
.wd-body{filter:brightness(var(--lit,1))}
.wd-shine{opacity:0;filter:brightness(2.1) saturate(.8);-webkit-mask-image:linear-gradient(105deg,transparent 42%,black 50%,transparent 58%);mask-image:linear-gradient(105deg,transparent 42%,black 50%,transparent 58%);-webkit-mask-size:300% 100%;mask-size:300% 100%;-webkit-mask-position:120% 0;mask-position:120% 0}
@media (prefers-reduced-motion:no-preference){.wd-sweep .wd-shine{animation:wd-sweep 1.3s cubic-bezier(.4,0,.2,1)}}
@keyframes wd-sweep{0%{opacity:0;-webkit-mask-position:100% 0;mask-position:100% 0}20%{opacity:.9}80%{opacity:.9}100%{opacity:0;-webkit-mask-position:0 0;mask-position:0 0}}
.pm-pane{position:absolute;border-radius:20px;background:rgba(252,253,255,.95);border:1px solid rgba(20,23,28,.08);transform-origin:0 0;pointer-events:none}
@media (prefers-reduced-motion:no-preference){
[data-page],[data-tabs-bar]{transition:opacity .45s ease-out}
[data-entering] [data-page],[data-entering] [data-tabs-bar]{opacity:0}
}
`;
