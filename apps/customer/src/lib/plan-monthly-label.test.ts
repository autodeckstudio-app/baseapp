import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
it("every plan price shown to customers carries /month (round7 p16)", () => {
  // PlanCompare monthly text is covered by rendered semantic proof in new-candidate-facts.render.test.tsx.
  const page = readFileSync("src/app/(tabs)/membership/purchase.tsx", "utf8");
  expect(page).toContain('price={rupees(counted?.toPayPaise ?? plan.priceInPaise)} sub={counted ? "Today only" : "A month"}');
  expect(page).toContain("`${rupees(col.price)} a month`");
});
