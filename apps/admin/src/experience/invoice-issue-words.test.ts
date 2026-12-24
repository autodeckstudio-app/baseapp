import { expect, it } from "vitest";
import { readFileSync } from "node:fs";

it("invoice issue status is never presented as evidence of unpaid debt", () => {
  const view = readFileSync("src/experience/InvoicesView.tsx", "utf8");
  expect(view).toContain('["issued", "Issued"]');
  expect(view).not.toMatch(/unpaid|outstanding|Not paid/);
});
