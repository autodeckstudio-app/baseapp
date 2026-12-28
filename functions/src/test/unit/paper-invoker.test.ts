import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Transport-reachability guardrail (2026-10-29 incident): updatemypaper and
// deletemypaper went live with EMPTY Cloud Run IAM policies (no bindings at
// all), so every customer call was rejected with a front-door 403 on the CORS
// preflight before the handler ran. finalizeMyPaper survived because it
// declares invoker: "public" explicitly, which makes firebase-tools grant
// allUsers run.invoker on deploy. An undeclared binding is drift nobody can
// see in review, so the declaration is pinned here the same way
// app-check-coverage.test.ts pins enforceAppCheck wiring: by reading the real
// source on disk.
//
// Public transport is NOT public access: both handlers still require a
// signed-in customer with tenant claims and prove document ownership inside
// loadOwnedPaper before any read-driven write, signing, or deletion (covered
// by my-paper-edits.test.ts).
const SRC = join(__dirname, "../../functions/papers/myPaperEdits.ts");

describe("paper edit callables declare public invoker (Oct 29 transport fix)", () => {
  const source = readFileSync(SRC, "utf8");
  it.each(["updateMyPaper", "deleteMyPaper"])("%s opts in to the public invoker explicitly", (name) => {
    const re = new RegExp(`export const ${name} = onCall\\(\\{[^}]*invoker: "public"`);
    expect(source).toMatch(re);
  });
});

// Same incident class (11 Dec 2026): getMyReferralCode went live with no public
// invoker, so the app's share code was never registered and friends' bookings failed.
describe("referral code callable declares public invoker (11 Dec transport fix)", () => {
  it("getMyReferralCode opts in to the public invoker explicitly", () => {
    const source = readFileSync(join(__dirname, "../../functions/customer/referral.ts"), "utf8");
    expect(source).toMatch(/export const getMyReferralCode = onCall\(\{[^}]*invoker: "public"/);
  });
});

// Same incident class again (Dec 2026): changeJobService, then attachVisitPhoto and getMonthBills, went live blocked.
describe("office and visit callables declare public invoker (24 Dec transport fix)", () => {
  it.each([["job/changeJobService", "changeJobService"], ["job/setPayLater", "setPayLater"], ["office/getMonthBills", "getMonthBills"],
    // 26 Dec 2026: first deployed without the declaration.
    ["office/clearStaffAlert", "clearStaffAlert"], ["customer/customerWords", "customerWords"], ["membership/giveBack", "giveBack"], ["warranty/setWarrantyTerm", "setWarrantyTerm"], ["studio/saveBookingRules", "saveBookingRules"], ["booking/askNewTime", "askNewTime"], ["booking/earlyDrop", "earlyDrop"], ["booking/giveFreeCheck", "giveFreeCheck"]])("%s opts in explicitly", (file, name) => {
    const source = readFileSync(join(__dirname, `../../functions/${file}.ts`), "utf8");
    expect(source).toMatch(new RegExp(`export const ${name} = onCall\\(\\{[^}]*invoker: "public"`));
  });
  it("joining customers, taking a service off and sending a visit refund opt in", () => {
    const read = (file: string) => readFileSync(join(__dirname, `../../functions/${file}.ts`), "utf8");
    expect(read("customer/joinCustomers")).toMatch(/const options = \{[^}]*invoker: "public"[\s\S]*joinCustomers = onCall\(options[\s\S]*keepCustomersApart = onCall\(options/);
    expect(read("booking/removeBookingService")).toMatch(/const options = \{[^}]*invoker: "public"/);
    expect(read("visit/visitServiceOperations")).toMatch(/export const sendVisitRefund=onCall\(\{[^}]*invoker:'public'/);
  });
  it("every visit request callable shares options that opt in", () => {
    const source = readFileSync(join(__dirname, "../../functions/visit/visitRequests.ts"), "utf8");
    expect(source).toMatch(/const options = \{[^}]*invoker: "public"/);
    expect(source).toContain("export const attachVisitPhoto = onCall(options");
  });
});
