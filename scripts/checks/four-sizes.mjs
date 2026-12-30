// The owner's design basics (30 Dec 2026): four text sizes and steps of 8, in all three apps. Nothing in between comes back.
import { productSources, read, trackedFiles } from "./lib.mjs";

const TEXT = new Set([12, 14, 16, 24]);
const step = (n) => n === 4 || n === -4 || n % 8 === 0;
// Printed bills keep their own paper sizes. The scale file holds the steps themselves.
const SKIP = /\.(test|spec)\.|\/invoice\/|\/print|\/theme\/(css|glass)\.ts$|\/site\//;
const SPACE = "gap|rowGap|columnGap|margin(?:Top|Bottom|Left|Right|Horizontal|Vertical)?|padding(?:Top|Bottom|Left|Right|Horizontal|Vertical)?";
/** The numbers a style can end up with: 14, or both sides of `on ? 16 : 14`. */
const numbers = (words) => [...words.matchAll(/(?:^|[?:])\s*(-?\d+(?:\.\d+)?)(?=\s*(?:$|:))/g)].map((m) => Number(m[1]));

export function sizeProblems(source, css) {
  const bad = [];
  if (css) {
    for (const m of source.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)) if (!TEXT.has(Number(m[1]))) bad.push(`text ${m[1]}`);
    for (const m of source.matchAll(/(?<![\w-])(?:gap|margin(?:-\w+)?|padding(?:-\w+)?):([^;}"`]*)/g)) for (const n of m[1].replace(/calc\([^)]*\)/g, "").matchAll(/(-?\d+(?:\.\d+)?)px/g)) if (!step(Number(n[1]))) bad.push(`space ${n[1]}`);
    return bad;
  }
  for (const m of source.matchAll(/\bfontSize:\s*([^,}\n]+)/g)) for (const n of numbers(m[1].trim())) if (!TEXT.has(n)) bad.push(`text ${n}`);
  for (const m of source.matchAll(new RegExp(`\\b(?:${SPACE}):\\s*([^,}\\n]+)`, "g"))) for (const n of numbers(m[1].trim())) if (!step(n)) bad.push(`space ${n}`);
  return bad;
}

export default {
  name: "four-sizes",
  rule: "Text is 24, 16, 14 or 12. Spacing is a multiple of 8, or 4 for a tight gap (docs/standards/design-rules.md).",
  run() {
    // Office's stylesheet, and the sign-in screens that keep their styles as text. The number plate there is part of the picture.
    const signIn = "packages/ui/src/web/sign-in-scenes.tsx";
    const css = trackedFiles().filter((p) => p === "apps/admin/src/experience/frame.css" || p === signIn);
    const code = productSources().filter((p) => p !== signIn && /^(apps\/(customer|studio|admin)\/src|packages\/ui\/src)\/.*\.tsx?$/.test(p) && !SKIP.test(p));
    return [...code, ...css].flatMap((p) => {
      const words = read(p).split("\n").filter((line) => !/\.si-plate \.si-(no|ind)\{/.test(line)).join("\n");
      const bad = [...new Set(sizeProblems(words, css.includes(p)))];
      return bad.length ? [`${bad.join(", ")} in ${p}`] : [];
    });
  },
};
