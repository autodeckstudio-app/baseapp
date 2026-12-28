import { make, one } from "../lib/dom";
import { APP } from "../data/studio";
import { liveCars, type LiveCar } from "../lib/live";

const list = one("[data-cars]")!, note = one("[data-lot-note]")!, retry = one<HTMLButtonElement>("[data-lot-retry]")!;
function card(c: LiveCar): HTMLElement {
  const a = make("a", "sale-car"), frame = make("span", "sale-photo"), none = () => make("small", "", "Photos in the app");
  a.href = `${APP}/cars/${encodeURIComponent(c.id)}`;
  if (c.photo) { const i = make("img"); Object.assign(i, { src: c.photo, alt: c.name, loading: "lazy", decoding: "async" }); i.addEventListener("error", () => i.replaceWith(none())); frame.append(i); }
  else frame.append(none());
  if (c.reserved) frame.append(make("em", "tape", "reserved"));
  a.append(frame, make("h3", "", c.name), make("p", "", [c.year, ...c.facts].filter(Boolean).join(", ")), make("span", "go", "Sign in for price"));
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
