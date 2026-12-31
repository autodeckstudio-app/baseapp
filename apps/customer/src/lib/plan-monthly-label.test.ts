import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
it("every plan price shown to customers carries the actual duration, not a recurring monthly payment", () => {
  // ClubPlans has rendered coverage of the plan duration.
  const page = readFileSync("src/app/(tabs)/membership/purchase.tsx", "utf8");
  expect(page).toContain('price={rupees(counted?.toPayPaise ?? plan.priceInPaise)} sub={counted ? "Today only" : `${MEMBERSHIP_DURATION_DAYS} days`}');
  expect(page).toContain("`${rupees(col.price)} for ${MEMBERSHIP_DURATION_DAYS} days`");
});
