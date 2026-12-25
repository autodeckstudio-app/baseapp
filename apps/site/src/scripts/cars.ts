import { make, one } from "../lib/dom";
import { APP } from "../data/studio";
import { liveCars, type LiveCar } from "../lib/live";

const list = one("[data-cars]")!, note = one("[data-lot-note]")!, retry = one<HTMLButtonElement>("[data-lot-retry]")!;
function card(c: LiveCar): HTMLElement {
  const a = make("a", "lot-car"), frame = make("span", c.photo ? "lot-photo" : "lot-photo none"), words = make("span", "lot-words");
  a.href = `${APP}/cars/${encodeURIComponent(c.id)}`;
  a.setAttribute("aria-label", `Sign in for the price of the ${[c.year, c.name].filter(Boolean).join(" ")}`);
  if (c.photo) { const i = make("img"); Object.assign(i, { src: c.photo, alt: c.name, loading: "lazy", decoding: "async" }); i.addEventListener("error", () => i.replaceWith(make("small", "", "Photos in the app"))); frame.append(i); }
  else frame.append(make("small", "", "Photos in the app"));
  if (c.reserved) frame.append(make("em", "", "Reserved"));
  words.append(make("strong", "", c.name), make("small", "", [c.year, ...c.facts].filter(Boolean).join(", ")));
  a.append(frame, words, make("b", "", "Sign in for price"));
  return a;
}
function say(title: string, line: string, again: boolean): void {
  one("[data-lot-title]")!.textContent = title;
  one("[data-lot-line]")!.textContent = line;
  retry.hidden = !again;
  note.hidden = false;
  list.replaceChildren();
}
async function load(): Promise<void> {
  list.setAttribute("aria-busy", "true");
  try {
    const cars = await liveCars();
    note.hidden = true;
    if (cars.length) list.replaceChildren(...cars.map(card));
    else say("No cars listed right now", "New listings show here as soon as the studio has reviewed them.", false);
  } catch { say("The list did not load", "Check your connection and try again.", true); }
  list.removeAttribute("aria-busy");
}
retry.addEventListener("click", () => void load());
void load();
