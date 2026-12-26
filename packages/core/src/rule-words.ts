/** The booking rules in plain words, once, so no two screens can say them differently. */
import { freeHours, type BookingRuleSet } from "./booking-rule-set.js";
import { isBiggerService } from "./bigger-work.js";

const rupees = (paise: number): string => `₹${(paise / 100).toLocaleString("en-IN")}`;
const hours = (n: number): string => (n === 1 ? "1 hour" : `${n} hours`);

/** The rule itself, for Office and the website's Terms: "Free to move or cancel until 4 hours before. After that, a 20% cancellation charge." */
export function changeLine(category: string | null | undefined, r: BookingRuleSet): string {
  const big = isBiggerService(category), until = `Free to move or cancel until ${hours(freeHours(category, r))} before.`;
  const percent = big ? r.bigLatePercent : r.dailyLatePercent, cap = big ? r.bigLateMaxPaise : r.dailyLateMaxPaise;
  return percent ? `${until} After that, a ${percent}% cancellation charge${cap === undefined ? "" : `, never more than ${rupees(cap)}`}.` : until;
}

export const missedLine = (r: BookingRuleSet): string =>
  `Come by closing time, or pick a later time that day. If you have paid, your booking then waits ${r.waitDays} days for a new time. If you miss that too, it ends: the cancellation charge applies and the rest is refunded.`;

export const movesLine = (r: BookingRuleSet): string =>
  r.freeMoves === 0 ? "Message us and we will find a new time." : `${r.freeMoves === 1 ? "One change" : `${r.freeMoves} changes`} in the app. After that, message us.`;

export const clubWashLine = (r: Pick<BookingRuleSet, "creditsForgiven">): string =>
  r.creditsForgiven === 0 ? "A wash cancelled late or missed counts as used."
    : `Cancel in time and your wash comes back. The first ${r.creditsForgiven === 1 ? "one" : r.creditsForgiven} cancelled late or missed ${r.creditsForgiven === 1 ? "is" : "are"} forgiven, then it counts as used.`;

/** On the member's own plan: where they stand. Null when the plan is from before the rule, where a cancelled wash always goes back. */
export function clubStandingLine(m: { creditsForgiven?: number; lateVisits?: number }): string | null {
  if (m.creditsForgiven === undefined) return null;
  const late = m.lateVisits ?? 0;
  if (late === 0 || late < m.creditsForgiven) return clubWashLine({ creditsForgiven: m.creditsForgiven });
  return `${late === 1 ? "One late or missed wash was forgiven" : "Your late or missed washes were forgiven"}. The next one counts as used.`;
}

/** In the customer app: the free time and the amount for this visit, never a percentage (owner, 26 Dec 2026). */
export const chargeLine = (freeHoursBefore: number, chargePaise: number): string =>
  `Free to move or cancel until ${hours(freeHoursBefore)} before.${chargePaise > 0 ? ` After that the cancellation charge is ${rupees(chargePaise)}, because your bay and team are reserved.` : ""}`;

/** Everything a customer agrees to when booking, in the order they would ask. */
export const bookingTerms = (r: BookingRuleSet, visit: { freeHours: number; chargePaise: number }): { title: string; detail: string }[] => [
  { title: "Change of plan", detail: chargeLine(visit.freeHours, visit.chargePaise) },
  { title: "Changing the time", detail: movesLine(r) },
  { title: "If you do not come", detail: missedLine(r) },
  { title: "If we cancel", detail: "Everything you paid comes back." },
  { title: "Refunds", detail: "Back to the way you paid, once the studio approves it." },
];
