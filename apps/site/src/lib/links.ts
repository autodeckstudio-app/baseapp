// Every way from the website into the app. The car picked here goes along, so nobody types it twice.
import { APP } from "../data/studio";
import { SERVICE_PAGES } from "../data/service-pages";

export interface PickedCar { make: string; model: string; colour: string }
export function appLink(path: string, car?: PickedCar | null): string {
  const url = new URL(path, APP);
  if (car) { url.searchParams.set("carMake", car.make); url.searchParams.set("carModel", car.model); url.searchParams.set("carColour", car.colour); }
  return url.href;
}
export function servicesPath(home: string, family?: string): string {
  const q = new URLSearchParams({ home });
  if (family) q.set("family", family);
  return `/catalogue?${q}`;
}
export const bookPath = (slug: string): string => { const p = SERVICE_PAGES.find((x) => x.slug === slug); return p ? servicesPath(p.home, p.family) : "/catalogue"; };
