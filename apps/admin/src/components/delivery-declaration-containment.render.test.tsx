import { readFileSync } from "node:fs";
vi.mock('../lib/work-coverage-service',()=>({getStaffJobWorkCoverage:async(jobId:string)=>({status:'not_recorded',jobId,revision:null,workLock:'open',items:[]})}));
// Phone-width containment guard for the delivery declaration. The record
// select's distinguishing labels (kind - scope - date - source - ref) are
// intentionally long; unpinned, the select's intrinsic width blew the grid
// chain out past the card on narrow screens and clipped the declaration's
// text and buttons at the shell edge (found on the 390px pixel pass). This
// mounts the REAL DeliveryDeclaration and asserts the containment props that
// keep every link of the chain shrinkable and the select pinned to its
// container, so the failure cannot silently return.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { create, act } from "react-test-renderer";
import { createElement } from "react";
import type { Protection, ServiceJob } from "@autodeck/core";

const getDocs = vi.fn();
vi.mock("firebase/firestore", () => ({
  collection: (...a: unknown[]) => ({ a }),
  query: (...a: unknown[]) => ({ a }),
  where: (...a: unknown[]) => ({ a }),
  getDocs: (...a: unknown[]) => getDocs(...a),
  doc: (...a: unknown[]) => ({ a }),
  getDoc: async () => ({ exists: () => false, data: () => undefined }),
}));
vi.mock("firebase/functions", () => ({ httpsCallable: () => async () => ({ data: {} }) }));
vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
vi.mock("../lib/auth-context", () => ({ useAdminAuth: () => ({ user: { uid: "u1" }, claims: { role: "admin", tenantId: "t", studioId: "s1" }, loading: false }) }));

import { DeliveryDeclaration } from "./DeliveryDeclaration";

const prot: Protection = ({ id: "p1", tenantId: "t", vehicleId: "vA", customerId: "c", kind: "ppf", provider: "Garware", policyNumber: null, startDate: "2026-06-12", expiryDate: null, documentUrl: null, status: "unverified", source: "customer", verifiedBy: null, verifiedAt: null, notes: null, revision: 2, coverage: "full_body", createdAt: "x", updatedAt: "x" } as Protection);
const job = { id: "jA", vehicleId: "vA", tenantId: "t", studioId: "s1", status: "READY_FOR_DELIVERY", paymentStatus: "paid", serviceId: "sv1" } as ServiceJob;
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const click = (el: any, label: string) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const textOf = (n: any): string => { const w = (x: any): string => x === null || x === undefined || typeof x === "boolean" ? "" : typeof x === "string" ? x : Array.isArray(x) ? x.map(w).join(" ") : w(x.children); return w(n).replace(/\s+/g, " ").trim(); };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hit = el.root.findAll((n: any) => typeof n.props.onClick === "function" && textOf({ children: [n] }) === label);
  if (hit.length === 0) throw new Error(`no clickable ${label}`);
  act(() => { hit[hit.length - 1]!.props.onClick(); });
};

beforeEach(() => { getDocs.mockReset(); getDocs.mockResolvedValue({ docs: [{ id: "p1", data: () => prot }] }); });

const css = readFileSync("src/experience/frame.css", "utf8");

describe("delivery declaration narrow-width containment", () => {
  it("keeps every grid link shrinkable and pins the record select to its container", async () => {
    let el!: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    act(() => { el = create(createElement(DeliveryDeclaration, { job, onDelivered: () => {}, onCancel: () => {} })); });
    await flush();
    // `.of-in` may shrink below its content and the fields inside a card fill it (frame.css).
    expect(css).toMatch(/\.of-in \{[^}]*min-width: 0/);
    expect(css).toMatch(/\.of-block :is\(input, select, textarea\)[^{]*\{ width: 100%; min-width: 0/);
    expect(css).toMatch(/\.of-acts \{[^}]*flex-wrap: wrap/);
    expect(el.root.findByProps({ className: "of-hand of-in" })).toBeTruthy();
    expect(el.root.findByType("fieldset").props.className).toBe("of-in");
    // Drive to the filled state so the record select exists.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const radios = el.root.findAll((n: any) => n.type === "input" && n.props.type === "radio");
    act(() => { radios[1]!.props.onChange(); }); // Record work
    click(el, "Add replace");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const select = el.root.findAll((n: any) => n.type === "select" && n.props["aria-label"] === "Replace target 1")[0]!;
    const inside: string[] = [];
    for (let n = select.parent; n && n.type !== "fieldset"; n = n.parent) if (typeof n.type === "string") inside.push(n.props.className);
    expect(inside).toEqual(["of-named", "of-in", "of-in"]);
    // The Add install/replace/removal row wraps instead of forcing the chain wide.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const addInstall = el.root.findAll((n: any) => n.type === "button" && n.children && n.children.join("") === "Add install")[0]!;
    expect(addInstall.parent.props.className).toBe("of-acts");
  });
});
