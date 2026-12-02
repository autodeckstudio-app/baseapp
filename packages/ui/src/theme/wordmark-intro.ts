// The AutoDeck logo reveal for sign-in (owner brief, 2 Dec 2026; after the "AD Logo / Logo animations" films):
// the mark rises in, a headlight sweep uncovers the wordmark left to right, then the orange E bars slide home.
// Pure SVG with SMIL timing, so it plays the same in the Expo web apps and in Next (Admin) with no extra library.
import { LOGO_HORIZONTAL_ON_DARK_SVG, LOGO_HORIZONTAL_SVG } from "./logo.js";

/** Seconds until the reveal has finished. */
export const WORDMARK_INTRO_SECONDS = 1.9;

export function wordmarkIntroSvg(id: string, onDark = true): string {
  const base = onDark ? LOGO_HORIZONTAL_ON_DARK_SVG : LOGO_HORIZONTAL_SVG;
  const paths = [...base.matchAll(/<path[^>]*\/>/g)].map((m) => m[0]);
  const group = /<g transform="([^"]*)">/.exec(base)?.[1] ?? "";
  const [markBody, markE, word, wordE] = paths as [string, string, string, string];
  const wordD = /d="([^"]*)"/.exec(word)?.[1] ?? "";
  const ease = 'calcMode="spline" keyTimes="0;1" keySplines="0.22 1 0.36 1"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2984 640" role="img" aria-label="AutoDeck" style="display:block;width:100%;height:auto;overflow:visible">
<defs>
  <clipPath id="${id}-reveal"><rect x="1040" y="0" height="640" width="0"><animate attributeName="width" from="0" to="1960" begin="0.35s" dur="1.1s" fill="freeze" ${ease}/></rect></clipPath>
  <clipPath id="${id}-letters"><path d="${wordD}" fill-rule="evenodd"/></clipPath>
  <linearGradient id="${id}-beam" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#FFE3C7" stop-opacity="0"/><stop offset="0.7" stop-color="#FFE3C7" stop-opacity="0.95"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>
</defs>
<g opacity="0"><animate attributeName="opacity" from="0" to="1" dur="0.6s" fill="freeze" ${ease}/><animateTransform attributeName="transform" type="translate" from="0 36" to="0 0" dur="0.7s" fill="freeze" ${ease}/>
  <g transform="${group}">${markBody}${markE}</g>
</g>
<g clip-path="url(#${id}-reveal)">${word}</g>
<g clip-path="url(#${id}-letters)"><rect y="0" height="640" width="260" x="780" fill="url(#${id}-beam)" opacity="0"><animate attributeName="x" from="780" to="3000" begin="0.35s" dur="1.1s" fill="freeze" ${ease}/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.8;1" begin="0.35s" dur="1.1s" fill="freeze"/></rect></g>
<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="1.25s" dur="0.4s" fill="freeze"/><animateTransform attributeName="transform" type="translate" from="-60 0" to="0 0" begin="1.25s" dur="0.55s" fill="freeze" ${ease}/>${wordE}</g>
</svg>`;
}
