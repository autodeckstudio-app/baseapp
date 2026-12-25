import { all, calm } from "../lib/dom";
const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
const clips = all<HTMLVideoElement>("[data-clip]");
if (clips.length && !calm() && !saving) {
  const seen = new IntersectionObserver((list) => {
    for (const { target, isIntersecting } of list) {
      const v = target as HTMLVideoElement;
      if (!isIntersecting) { v.pause(); continue; }
      if (!v.src) v.src = v.dataset.clip!;
      v.play().catch(() => undefined);
    }
  }, { threshold: .35 });
  for (const c of clips) seen.observe(c);
}
