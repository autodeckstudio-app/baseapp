import { expect, it } from "vitest";
import { BOOKING_RULES as R, rulesOf } from "./booking-rule-set.js";
import { bookingTerms, changeLine, chargeLine, clubStandingLine, clubWashLine, missedLine, movesLine } from "./rule-words.js";

it("says the numbers of the rules it is given", () => {
  expect(changeLine("washing", R)).toBe("Free to move or cancel until 4 hours before. After that, a 20% cancellation charge.");
  expect(changeLine("ppf", R)).toBe("Free to move or cancel until 24 hours before. After that, a 10% cancellation charge, never more than ₹5,000.");
  expect(changeLine("washing", { ...R, dailyFreeHours: 1, dailyLatePercent: 0 })).toBe("Free to move or cancel until 1 hour before.");
  expect(changeLine("washing", rulesOf({}))).toContain("never more than ₹100");
  expect(missedLine(R)).toContain("60 days");
  expect(movesLine(R)).toContain("One change");
  expect(movesLine({ ...R, freeMoves: 2 })).toContain("2 changes");
  expect(clubWashLine(R)).toContain("The first one cancelled late or missed is forgiven");
  expect(clubWashLine({ creditsForgiven: 0 })).toBe("A wash cancelled late or missed counts as used.");
});

it("the customer app shows an amount and a reason: never a percentage, never that we keep their money", () => {
  expect(chargeLine(24, 200_000)).toBe("Free to move or cancel until 24 hours before. After that the cancellation charge is ₹2,000, because your bay and team are reserved.");
  expect(chargeLine(4, 0)).toBe("Free to move or cancel until 4 hours before.");
  for (const { title, detail } of bookingTerms(R, { freeHours: 4, chargePaise: 12_000 })) expect(`${title} ${detail}`).not.toMatch(/%|we keep|is kept|\u2014|\u2192/i);
});

it("a member sees where they stand; an older plan says nothing", () => {
  expect(clubStandingLine({})).toBeNull();
  expect(clubStandingLine({ creditsForgiven: 1 })).toContain("is forgiven");
  expect(clubStandingLine({ creditsForgiven: 1, lateVisits: 1 })).toBe("One late or missed wash was forgiven. The next one counts as used.");
  expect(clubStandingLine({ creditsForgiven: 0 })).toContain("counts as used");
});
