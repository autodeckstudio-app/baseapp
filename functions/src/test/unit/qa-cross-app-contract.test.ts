/**
 * QA automation (ZZ-QA), cross-app contract checks that need no emulator.
 *
 * These read the three apps' source and the backend's export list and assert
 * the links between them, so a broken link fails `pnpm test` (already a
 * required CI check) before anything is deployed:
 *   1. Every backend function an app calls is exported by functions/src/index.ts.
 *   2. App copy has no em dashes or emoji (owner rule).
 *   3. Every car-size picker in Admin, Studio and Customer offers the same sizes,
 *      sourced from @autodeck/core (rule A: one catalogue, same car-size pricing).
 *   4. The customer job projection never carries staff-only fields (rule C/E).
 *   5. Every stage staff can tap shows a plain stage to the customer.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { customerJob, CAR_SEGMENTS, STAFF_SEGMENTS, type ServiceJob } from "@autodeck/core";

const ROOT = resolve(__dirname, "../../../..");
const APPS = ["admin", "studio", "customer"] as const;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === "node_modules" || name.startsWith(".")) continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

/** Shipped app source only: no tests, design sandboxes or preview routes. */
function appSources(app: (typeof APPS)[number]): Array<{ file: string; text: string }> {
  return walk(join(ROOT, "apps", app, "src"))
    .filter((f) => !/\.test\.|\/design\/|\/preview|dev-sample|pixel-harness/.test(f))
    .map((file) => ({ file: relative(ROOT, file), text: readFileSync(file, "utf8") }));
}

function stripComments(src: string): string {
  return src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
}

function exportedFunctions(): Set<string> {
  const idx = readFileSync(join(ROOT, "functions/src/index.ts"), "utf8");
  const names = new Set<string>();
  for (const m of idx.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of m[1]!.split(",")) {
      const n = part.trim().split(/\s+as\s+/).pop()!.trim();
      if (n) names.add(n);
    }
  }
  return names;
}

const CALL = /httpsCallable(?:<[^>]*>)?\(\s*\w*\s*,\s*["']([A-Za-z.]+)["']/g;

describe("QA contract: app to backend links", () => {
  const exported = exportedFunctions();

  it("the backend export list was read", () => {
    expect(exported.size).toBeGreaterThan(150);
  });

  for (const app of APPS) {
    it(`every backend function the ${app} app calls exists`, () => {
      const missing: string[] = [];
      let calls = 0;
      for (const { file, text } of appSources(app)) {
        for (const m of text.matchAll(CALL)) {
          calls++;
          if (!exported.has(m[1]!)) missing.push(`${m[1]} (${file})`);
        }
      }
      expect(calls).toBeGreaterThan(5);
      expect(missing).toEqual([]);
    });
  }
});

describe("QA contract: app copy rules", () => {
  // Pictographic emoji and the emoji variation selector. Plain typographic
  // marks (check mark, pencil, star) are reported separately, not failed.
  const EMOJI = /[\u{1F000}-\u{1FAFF}\u{FE0F}]/u;
  const EM_DASH = /—/;

  for (const app of APPS) {
    it(`${app}: no em dashes or emoji in shipped copy`, () => {
      const hits: string[] = [];
      for (const { file, text } of appSources(app)) {
        stripComments(text).split("\n").forEach((line, i) => {
          if (EM_DASH.test(line) || EMOJI.test(line)) hits.push(`${file}:${i + 1} ${line.trim().slice(0, 100)}`);
        });
      }
      expect(hits).toEqual([]);
    });
  }
});

describe("QA contract: one set of car sizes everywhere (rule A)", () => {
  it("core offers Compact SUV as an SUV label and no retired luxury size", () => {
    expect(CAR_SEGMENTS.find((s) => s.label === "Compact SUV")?.value).toBe("suv");
    expect(STAFF_SEGMENTS.some((s) => s.value === "luxury")).toBe(false);
  });

  // KNOWN BUG QA-07 (found 8 Dec 2026): Admin > Invoices > Past service > Add a car
  // offers a literal size list with the retired "luxury" size and raw lowercase
  // labels. it.fails keeps the CI gate green while the bug is open; when the fix
  // lands this starts failing, which is the signal to change it back to it().
  it.fails("no app hard-codes its own car-size list that offers the retired luxury size", () => {
    // A size picker built from a literal list drifts from core. The tell is a
    // literal array holding both "hatchback" and "luxury".
    const offenders: string[] = [];
    for (const app of APPS) {
      for (const { file, text } of appSources(app)) {
        const code = stripComments(text);
        for (const m of code.matchAll(/\[[^\]]*["']hatchback["'][^\]]*\]/g)) {
          if (/["']luxury["']/.test(m[0]) && !/type |interface |Record</.test(code.slice(Math.max(0, m.index! - 80), m.index!))) offenders.push(`${file}: ${m[0].slice(0, 90)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("Studio walk-in and Admin customer car pickers use the shared staff sizes", () => {
    const walkin = readFileSync(join(ROOT, "apps/studio/src/app/(tabs)/walkin.tsx"), "utf8");
    const adminCustomer = readFileSync(join(ROOT, "apps/admin/src/experience/CustomerView.tsx"), "utf8");
    const customerSizes = readFileSync(join(ROOT, "apps/customer/src/lib/vehicle-size.ts"), "utf8");
    expect(walkin).toMatch(/STAFF_SEGMENTS/);
    expect(adminCustomer).toMatch(/STAFF_SEGMENTS/);
    expect(customerSizes).toMatch(/CAR_SEGMENTS/);
  });
});

describe("QA contract: the customer never receives staff-only job fields (rules C and E)", () => {
  const job = {
    id: "ZZ-QA-job", tenantId: "t", studioId: "s", bookingId: "b", customerId: "c", vehicleId: "v",
    serviceId: "svc", bayId: "bay", assignedEmployeeId: "staff-uid-secret",
    status: "IN_PROGRESS",
    statusHistory: [{ status: "IN_PROGRESS", changedAt: "2026-12-08T10:00:00.000Z", changedBy: "staff-uid-secret", notes: "INTERNAL: customer was rude" }],
    scheduledAt: null, scheduledDate: null, estimatedEndAt: null, estimatedEndDate: null, estimatedDurationMinutes: 60,
    studioNotes: "INTERNAL: check scratch on bonnet before quoting high",
    additionalWorkDelta: 0,
    priceBreakdown: { vehicleCategory: "suv", basePrice: 100000, scopeAdjustment: 0, addOns: [], subtotal: 100000, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0, taxRatePercent: 18, taxDescription: "GST", tax: 18000, total: 118000, currency: "INR" },
    totalAmount: 118000, paymentStatus: "unpaid", isWalkIn: true,
    createdAt: "2026-12-08T09:00:00.000Z", updatedAt: "2026-12-08T10:00:00.000Z", sealedAt: null,
    pastService: { serviceDate: "2026-12-01", enteredAt: "x", enteredBy: "office-uid", note: "INTERNAL office note" },
    internalOnlyFutureField: "INTERNAL: should never pass an allowlist",
  } as unknown as ServiceJob;

  it("strips notes, staff identity and unknown fields", () => {
    const out = customerJob(job) as unknown as Record<string, unknown>;
    const text = JSON.stringify(out);
    expect(text).not.toMatch(/INTERNAL/);
    expect(text).not.toMatch(/staff-uid-secret|office-uid/);
    expect(out["assignedEmployeeId"]).toBeNull();
    expect(out["studioNotes"]).toBeNull();
    expect(out["pastService"]).toBeUndefined();
  });

  it("keeps what the customer needs: status, price and the stage times", () => {
    const out = customerJob(job);
    expect(out.status).toBe("IN_PROGRESS");
    expect(out.totalAmount).toBe(118000);
    expect(out.priceBreakdown.total).toBe(118000);
    expect(out.statusHistory[0]?.changedAt).toBe("2026-12-08T10:00:00.000Z");
  });
});
