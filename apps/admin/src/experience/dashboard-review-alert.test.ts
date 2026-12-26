import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

// Source guards: manual-check alerts come from the staff-only staffAlerts collection (count only, no customer details),
// never from the customer-readable payment doc.
const read = (p: string) => readFileSync(join(__dirname, p), "utf8");
describe("staff manual-check alert", () => {
  it("dashboard counts staffAlerts, not payment fields", () => {
    const page = read("../app/(admin)/dashboard/page.tsx");
    expect(page).toContain('paymentsToReview: alertsFor(staffAlerts, "money").length');
    expect(page).not.toContain("reviewReason");
  });
  it("payment notices show on Payments, profile notices on Customers", () => {
    expect(read("../app/(admin)/payments/page.tsx")).toContain('<StaffAlertsNotice place="money" />');
    expect(read("../app/(admin)/customers/page.tsx")).toContain('<StaffAlertsNotice place="people" />');
  });
  it("service scopes studio role by studioId and writes only through the server", () => {
    const svc = read("../lib/staff-alerts-service.ts");
    expect(svc).toContain('where("studioId", "==", scope.studioId)');
    expect(svc).not.toMatch(/setDoc|addDoc|updateDoc|deleteDoc/);
  });
  it("notice text carries a count only", () => {
    const c = read("../components/StaffAlertsNotice.tsx");
    expect(c).not.toMatch(/customerId|phone|email|\.name\b/);
  });
});
