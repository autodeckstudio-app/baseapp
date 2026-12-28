// A visit, step by step, on the phone you would hold. It plays itself once; the first touch takes over.
import { all, calm, one } from "../lib/dom";
for (const visit of all("[data-visit]")) {
  const steps = all<HTMLButtonElement>("[data-step]", visit), phone = one(".phone", visit)!;
  let timer = 0;
  const show = (b: HTMLButtonElement) => {
    for (const x of steps) x.setAttribute("aria-pressed", String(x === b));
    one("[data-screen-title]", phone)!.textContent = b.dataset.screen!;
    one("[data-screen-sub]", phone)!.textContent = b.dataset.sub!;
    one("[data-screen-meter]", phone)!.style.transform = `scaleX(${Number(b.dataset.done) / 100})`;
  };
  for (const b of steps) b.addEventListener("click", () => { clearInterval(timer); timer = -1; show(b); });
  new IntersectionObserver((l, watch) => {
    if (!l[0]!.isIntersecting || calm() || timer) return;
    watch.disconnect();
    let i = 0;
    timer = window.setInterval(() => { const next = steps[++i]; if (next) show(next); else clearInterval(timer); }, 2200);
  }, { threshold: 0.5 }).observe(phone);
}
