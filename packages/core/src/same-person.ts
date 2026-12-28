// One person, one record (owner, 28 Dec 2026). Two live records with the same email or mobile may be the same person:
// Office sees them side by side and says yes or no. One rule for the count on Home and the list on Customers.
import type { Customer } from "./types/customer.js";
import { nationalDigits } from "./customer-search.js";
import { onTheApp } from "./app-customer.js";

type Who = Pick<Customer, "id" | "authUid" | "createdAt"> & Partial<Pick<Customer, "email" | "phone" | "appSince" | "deletedAt" | "notSameAs">>;
export type SamePair<T> = { a: T; b: T; by: "email" | "mobile" };

export const contactEmail = (c: Pick<Who, "email">): string => (c.email ?? "").trim().toLowerCase();
const contactMobile = (c: Pick<Who, "phone">): string => { const d = nationalDigits(c.phone ?? ""); return d.length >= 10 ? d : ""; };
const saidDifferent = (a: Who, b: Who) => !!a.notSameAs?.includes(b.id) || !!b.notSameAs?.includes(a.id);

/** Each record that repeats an earlier one, once, next to the one it repeats. The app customer stands first, then the oldest. */
export function samePeople<T extends Who>(customers: readonly T[]): SamePair<T>[] {
  const all = customers.filter((c) => !c.deletedAt).sort((x, y) => Number(onTheApp(y)) - Number(onTheApp(x)) || (x.createdAt ?? "").localeCompare(y.createdAt ?? "") || x.id.localeCompare(y.id));
  const seen = new Map<string, T[]>(), pairs: SamePair<T>[] = [];
  for (const b of all) {
    const keys = ([["email", contactEmail(b)], ["mobile", contactMobile(b)]] as const).filter(([, v]) => v);
    for (const [by, v] of keys) {
      const a = (seen.get(`${by}:${v}`) ?? []).find((x) => !saidDifferent(x, b));
      if (a) { pairs.push({ a, b, by }); break; }
    }
    for (const [by, v] of keys) seen.set(`${by}:${v}`, [...(seen.get(`${by}:${v}`) ?? []), b]);
  }
  return pairs;
}
