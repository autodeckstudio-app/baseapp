const staff=vi.hoisted(()=>({person:null as any}));vi.mock('../../../hooks/useMyDay',()=>({useMyDay:()=>({person:staff.person})}));vi.mock('../../../hooks/useAuth',()=>({useAuth:()=>({status:'unauthenticated'})}));
const visit=vi.hoisted(()=>({get:vi.fn()}));vi.mock('../../../lib/visit-service',()=>({getVisit:(...a:any[])=>visit.get(...a),getVisitBill:async()=>{throw Error('No money fixture in this stage-only test')}}));
vi.mock('../../../lib/work-targets-service',()=>({listenToWorkTargets:(_s:any,cb:any)=>{cb([]);return()=>{}}}));
// Mounts the REAL JobDetailScreen (the actual route component) with firebase
// and services mocked at the module boundary, and drives the route-level
// integration the reviewer asked for: a route change while the old job's
// state is still on screen, and a live stage change under an open delivery
// declaration. Not an on-device proof.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { create, act } from "react-test-renderer";
import { createElement } from "react";
import type { ServiceJob } from "@autodeck/core";

vi.mock('expo-crypto',()=>({randomUUID:()=> '318c5ddc-de7c-4427-b36f-e4981ed97530'}));
const params = { id: "jA" };
vi.mock("expo-router", () => ({
  useLocalSearchParams: () => params,
  useRouter: () => ({ push: () => {}, back: () => {}, replace: () => {} }),
}));

type Snap = { exists: () => boolean; data: () => unknown };
const catalogueEvents:any[]=[];const publishedReads:any[]=[];
const bookingDocs = vi.hoisted(() => ({ map: new Map<string, { exists: () => boolean; data: () => unknown }>() }));
const membershipRead = vi.hoisted(() => ({ getCustomerMembership: vi.fn(async () => null as any) }));
const bookingErrors=new Map<string,()=>void>();
const bookingListeners = new Map<string, (s: Snap) => void>();
const jobListeners = new Map<string, (s: Snap) => void>();
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, ...parts: string[]) => ({ parts }),
  getDoc: async (ref: { parts?: string[] }) =>
    ref.parts?.[0] === "services" && serviceDocs.map.has(ref.parts[1]!) ? { id: ref.parts[1], exists: () => true, data: () => serviceDocs.map.get(ref.parts![1]!) } :
    ref.parts?.[0] === "bookings" && ref.parts[1] && bookingDocs.map.has(ref.parts[1])
      ? bookingDocs.map.get(ref.parts[1])
      : { exists: () => false, data: () => undefined },
  onSnapshot: (ref: { parts?: string[] }, cb: (s: Snap) => void,err?:()=>void) => {
    if(ref.parts?.[0]==='cataloguePublishedVersions')catalogueEvents.push(cb);
    if (ref.parts && ref.parts[0] === "jobs" && ref.parts[1]) jobListeners.set(ref.parts[1], cb);
    if(ref.parts?.[0] === "bookings") {bookingListeners.set(ref.parts[1]!,cb);if(err)bookingErrors.set(ref.parts[1]!,err);}
    return () => {};
  },
}));
const callableHandlers = vi.hoisted(() => ({ map: new Map<string, (args: unknown) => Promise<unknown>>() }));
vi.mock("firebase/functions", () => ({ httpsCallable: (_f: unknown, name: string) => async (args: unknown) => callableHandlers.map.get(name)?.(args) ?? ({ data: {} }) }));
vi.mock("../../../lib/firebase", () => ({ db: {}, functions: {} }));

type JobAuthT = { uid: string; role: string | null; tenantId: string | null; studioId: string | null };
const STAFF: JobAuthT = { uid: "u1", role: "studio", tenantId: "t", studioId: "s1" };
// Multi-listener: the route component AND the declaration pane each subscribe;
// like the real service, the mock delivers the current identity on subscribe.
const jobAuthListeners = new Set<(a: JobAuthT | null | undefined) => void>();
const fireAuth = (a: JobAuthT | null | undefined) => act(() => { jobAuthListeners.forEach((l) => l(a)); });
const advanceJobStatus = vi.fn();
const moveOutsideToDry = vi.fn(async () => {});
const saveJobWork = vi.fn(async (_input: any) => ({ updatedAt: "w-after-ticks" }));
const serviceDocs = vi.hoisted(() => ({ map: new Map<string, unknown>() }));
const reslotAsked = vi.fn(async (..._a: any[]) => [] as any[]);
const getStudioConfig=vi.fn(async(..._args:any[])=>null as any);
const getCurrentProtections = vi.fn(async () => []);
vi.mock("../../../lib/studio-service", () => ({
  updateStandby: vi.fn(),
  advanceJobStatus: (...a: unknown[]) => (advanceJobStatus as (...b: unknown[]) => unknown)(...a),
  cancelWalkinJob: vi.fn(),
  assignBay: vi.fn(),
  saveJobWork: (...a: unknown[]) => (saveJobWork as (...b: unknown[]) => unknown)(...a),
  moveOutsideToDry: (...a: unknown[]) => (moveOutsideToDry as (...b: unknown[]) => unknown)(...a),
  getStudioConfig:(...a:any[])=>getStudioConfig(...a),
  getCurrentProtections: (...a: unknown[]) => (getCurrentProtections as (...b: unknown[]) => unknown)(...a),
  getReslotOptions: (...a: any[]) => reslotAsked(...a),
  reslotBooking: vi.fn(),
  staffAuthFingerprint: (a: JobAuthT | null | undefined) => a ? `${a.uid}|${a.role ?? ""}|${a.tenantId ?? ""}|${a.studioId ?? ""}` : "none",
  onStaffAuthChanged: (cb: (a: JobAuthT | null | undefined) => void) => {
    jobAuthListeners.add(cb);
    void Promise.resolve().then(() => { if (jobAuthListeners.has(cb)) cb(STAFF); });
    return () => { jobAuthListeners.delete(cb); };
  },
}));
// Payment listener mock with captured callbacks so tests can drive each
// read state (never-delivered = loading, onData = ready, onError = error).
const paymentListeners: { onData: (rec: unknown) => void; onError: (e: Error) => void }[] = [];
const deliverPayment = (rec: unknown) => act(() => { paymentListeners.forEach((l) => l.onData(rec)); });
const failPayment = () => act(() => { paymentListeners.forEach((l) => l.onError(new Error("denied"))); });
vi.mock("../../../lib/payment-service", () => ({
  recordManualPayment: vi.fn(),
  confirmManualPayment: vi.fn(),
  claimUpiPayment: vi.fn(),
  listenToPaymentForJob: (_j: string, _t: string, onData: (rec: unknown) => void, onError: (e: Error) => void) => {
    paymentListeners.push({ onData, onError });
    return () => {};
  },
  listenToInvoiceForJob: () => () => {},
}));
vi.mock("../../../lib/membership-service", () => ({ getCustomerMembership: membershipRead.getCustomerMembership }));
const approvalRows = vi.hoisted(() => ({ now: [] as unknown[] }));
vi.mock("../../../lib/approval-service", () => ({
  createApproval: vi.fn(),
  cancelApproval: vi.fn(),
  getActiveServices: async () => [],
  getPublishedServices:()=>new Promise(resolve=>publishedReads.push(resolve)),
  listenToApprovalsForJob: (_j: string, _t: string, cb: (a: unknown[]) => void) => { cb(approvalRows.now); return () => {}; },
}));
vi.mock("../../../lib/inspection-service", () => ({ listenToInspection: () => () => {}, startInspection: vi.fn() }));
vi.mock("../../../lib/admin-approval", () => ({ requestAdminApproval: vi.fn(), listenToAdminRequests: () => () => undefined }));
vi.mock("../../../components/AdminRequestPanel", () => ({ AdminRequestPanel: () => null }));
vi.mock("../../../components/UpiQr", () => ({ UpiQr: () => null }));
// Price editing has its own tests; these cover payment read state only.
vi.mock("../../../components/JobPriceEditor", () => ({ JobPriceEditor: () => "Price editor" }));

// Render-spy on the pane: proves the parent's render-level identity gate
// never even MOUNTS the declaration for a mismatched job/stage/operator,
// instead of mounting it and cleaning up in an effect afterwards.
const paneRenders: string[] = [];
vi.mock("../../../components/HandOver", async (importOriginal) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mod = await importOriginal<any>();
  return {
    ...mod,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    HandOver: (props: any) => {
      paneRenders.push(`${props.job.id}:${props.job.status}`);
      return createElement(mod.HandOver, props);
    },
  };
});

// The real sheet draws in a layer that needs a browser page; here its open content is drawn in place.
vi.mock("../../../components/Sheet", () => ({ Sheet: (p: { open: boolean; children?: unknown }) => (p.open ? p.children : null) }));

import JobDetailScreen from "./[id]";

const mkJob = (id: string, o: Partial<ServiceJob> = {}): ServiceJob => ({
  id, vehicleId: `v-${id}`, tenantId: "t", studioId: "s1", customerId: "c1", serviceId: "sv1",
  status: "READY_FOR_DELIVERY", paymentStatus: "paid", totalAmount: 10000, bookingId: null,
  scheduledAt: "2026-10-31T10:00:00.000Z", statusHistory: [], createdAt: "x", updatedAt: "x", priceBreakdown: { vehicleCategory: "sedan", taxRatePercent: 0 }, ...o,
} as ServiceJob);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const textOf = (el: any): string => {
  const walk = (n: any): string => {
    if (n === null || n === undefined || typeof n === "boolean") return "";
    if (typeof n === "string") return n;
    if (Array.isArray(n)) return n.map(walk).join(" ");
    return walk(n.children);
  };
  return walk(el.toJSON()).replace(/\s+/g, " ").trim();
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const textOfNode = (n: any): string => {
  const walk = (x: any): string => {
    if (x === null || x === undefined || typeof x === "boolean") return "";
    if (typeof x === "string") return x;
    if (Array.isArray(x)) return x.map(walk).join("");
    return walk(x.children);
  };
  try { return walk(n.toJSON ? n.toJSON() : n).replace(/\s+/g, " ").trim(); } catch { return ""; }
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function press(el: any, label: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hit = el.root.findAll((n: any) => typeof n.props.onPress === "function" && n.props.disabled !== true && textOfNode(n) === label);
  if (hit.length === 0) throw new Error(`no enabled pressable labelled ${JSON.stringify(label)}`);
  act(() => { hit[hit.length - 1].props.onPress(); });
}
// Extra work is asked for from the car's More menu.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const openExtraWork = (el: any) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  act(() => { el.root.findAll((n: any) => n.props.accessibilityLabel === "More" && typeof n.props.onPress === "function")[0].props.onPress(); });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  act(() => { el.root.findAll((n: any) => n.props.title === "Found something more" && typeof n.props.onPress === "function")[0].props.onPress(); });
};
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
// Capture the onPress of the LAST enabled pressable with an exact label, for
// retained-callback tests: invoking it after the binding died must be a no-op.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const capturePress = (el: any, label: string): (() => void) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hit = el.root.findAll((n: any) => typeof n.props.onPress === "function" && n.props.disabled !== true && textOfNode(n) === label);
  if (hit.length === 0) throw new Error(`no enabled pressable labelled ${JSON.stringify(label)}`);
  return hit[hit.length - 1]!.props.onPress as () => void;
};
const emitJob = (id: string, j: ServiceJob) => act(() => { jobListeners.get(id)?.({ exists: () => true, data: () => j }); });

beforeEach(() => {
  paneRenders.length = 0;catalogueEvents.length=0;publishedReads.length=0;
  paymentListeners.length = 0;
  jobListeners.clear();
  jobAuthListeners.clear();
  advanceJobStatus.mockReset();
  getCurrentProtections.mockClear();getStudioConfig.mockReset();getStudioConfig.mockResolvedValue(null);
  params.id = "jA";
});

describe("JobDetailScreen route integration", () => {
  it("route A->B with A's job still on screen: A's open confirm never survives the route change", async () => {
    let el!: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    act(() => { el = create(createElement(JobDetailScreen)); });
    emitJob("jA", mkJob("jA"));
    await flush();
    expect(textOf(el)).toContain("Give car back");
    press(el, "Give car back");
    await flush();
    expect(textOf(el)).toContain("The customer sees it in their app at once."); // A's declaration open
    // The route moves to job B BEFORE B's listener has delivered anything.
    params.id = "jB";
    act(() => { el.update(createElement(JobDetailScreen)); });
    await flush();
    expect(textOf(el)).not.toContain("The customer sees it in their app at once.");
    expect(textOf(el)).not.toContain("Give car back");
    // B's listener then delivers: B's own controls appear.
    emitJob("jB", mkJob("jB"));
    await flush();
    expect(textOf(el)).toContain("Give car back");
  });

  it("hides the parent advance button while the delivery confirmation is open (single arm path), restores it on Cancel", async () => {
    let el!: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    act(() => { el = create(createElement(JobDetailScreen)); });
    emitJob("jA", mkJob("jA"));
    await flush();
    press(el, "Give car back");
    await flush();
    expect(textOf(el)).toContain("The customer sees it in their app at once."); // declaration open
    // The original advance control must not compete with Confirm/Cancel.
    expect(textOf(el)).not.toContain("Give car back");
    press(el, "Not yet");
    await flush();
    expect(textOf(el)).not.toContain("The customer sees it in their app at once.");
    expect(textOf(el)).toContain("Give car back"); // exactly one advance control again
  });

  it("a live stage change under an open delivery confirm RESETS it instead of transforming it", async () => {
    let el!: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    act(() => { el = create(createElement(JobDetailScreen)); });
    emitJob("jA", mkJob("jA"));
    await flush();
    press(el, "Give car back");
    await flush();
    expect(textOf(el)).toContain("The customer sees it in their app at once.");
    // Someone else delivers the job: the listener pushes the stage change.
    emitJob("jA", mkJob("jA", { status: "DELIVERED" }));
    await flush();
    expect(textOf(el)).not.toContain("The customer sees it in their app at once.");
    expect(textOf(el)).not.toContain("Give the car back");
  });

  it("READY -> QUALITY_CHECK (rework) under an open declaration: the pane is never mounted for the flipped stage", async () => {
    let el!: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    act(() => { el = create(createElement(JobDetailScreen)); });
    emitJob("jA", mkJob("jA"));
    await flush();
    press(el, "Give car back");
    await flush();
    expect(textOf(el)).toContain("The customer sees it in their app at once.");
    expect(paneRenders).toEqual(["jA:READY_FOR_DELIVERY"]);
    // The job is sent back for rework: the confirm token names
    // READY_FOR_DELIVERY, so the mismatched stage must not render the pane -
    // not even once (render-level gate, no mount-then-effect-cleanup).
    emitJob("jA", mkJob("jA", { status: "QUALITY_CHECK" }));
    await flush();
    expect(textOf(el)).not.toContain("The customer sees it in their app at once.");
    expect(paneRenders.filter((r) => r !== "jA:READY_FOR_DELIVERY")).toEqual([]);
  });

  it("an armed confirm killed by a stage flip NEVER revives on a status round-trip", async () => {
    let el!: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    act(() => { el = create(createElement(JobDetailScreen)); });
    emitJob("jA", mkJob("jA"));
    await flush();
    press(el, "Give car back");
    await flush();
    expect(textOf(el)).toContain("The customer sees it in their app at once.");
    emitJob("jA", mkJob("jA", { status: "QUALITY_CHECK" })); // killed here
    await flush();
    emitJob("jA", mkJob("jA")); // status returns to READY_FOR_DELIVERY
    await flush();
    expect(textOf(el)).not.toContain("The customer sees it in their app at once."); // not revived
    expect(paneRenders.filter((r) => r !== "jA:READY_FOR_DELIVERY")).toEqual([]);
    expect(paneRenders).toHaveLength(1); // and the pane never remounted even for A's original stage
  });

  it("an account switch under an armed delivery confirm closes it at the parent gate, synchronously", async () => {
    let el!: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    act(() => { el = create(createElement(JobDetailScreen)); });
    emitJob("jA", mkJob("jA"));
    await flush();
    press(el, "Give car back");
    await flush();
    expect(textOf(el)).toContain("The customer sees it in their app at once.");
    // A different operator signs in: the armed token was bound to u1's scope
    // epoch, so the parent render gate hides the pane immediately.
    fireAuth({ uid: "u2", role: "studio", tenantId: "t", studioId: "s1" });
    expect(textOf(el)).not.toContain("The customer sees it in their app at once.");
  });

  it("a same-uid scope round-trip (studio s1 -> s2 -> s1) NEVER revives an armed confirm", async () => {
    let el!: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    act(() => { el = create(createElement(JobDetailScreen)); });
    emitJob("jA", mkJob("jA"));
    await flush();
    press(el, "Give car back");
    await flush();
    expect(textOf(el)).toContain("The customer sees it in their app at once.");
    // Token refresh: SAME uid, re-scoped to another studio - the operator-scope
    // epoch bumps and the armed confirm dies on this render.
    fireAuth({ uid: "u1", role: "studio", tenantId: "t", studioId: "s2" });
    expect(textOf(el)).not.toContain("The customer sees it in their app at once.");
    // Back to the original scope: the epoch moved twice, so the old
    // affirmation stays dead - a fresh explicit confirm is required.
    fireAuth({ uid: "u1", role: "studio", tenantId: "t", studioId: "s1" });
    await flush();
    expect(textOf(el)).not.toContain("The customer sees it in their app at once.");
    expect(paneRenders).toHaveLength(1); // the pane never remounted
  });

  it("a verifying window (undefined) kills an armed confirm; resolving the same identity does not revive it", async () => {
    let el!: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    act(() => { el = create(createElement(JobDetailScreen)); });
    emitJob("jA", mkJob("jA"));
    await flush();
    press(el, "Give car back");
    await flush();
    expect(textOf(el)).toContain("The customer sees it in their app at once.");
    // The service emits undefined the instant a newer token event arrives:
    // the fingerprint moves to "none", the epoch bumps, the token dies NOW.
    fireAuth(undefined);
    expect(textOf(el)).not.toContain("The customer sees it in their app at once.");
    fireAuth(STAFF); // same identity resolves: no revival (epoch moved twice)
    await flush();
    expect(textOf(el)).not.toContain("The customer sees it in their app at once.");
  });
});

describe("payment read-state guard (no real payments, read-state only)", () => {
  const mk = (id: string, o: Partial<ServiceJob> = {}) => { let el!: any; act(() => { el = create(createElement(JobDetailScreen)); }); emitJob(id, mkJob(id, o)); return el; };

  it("listener not yet delivered: shows checking state, never Not paid yet, no Take payment", async () => {
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    const t = textOf(el);
    expect(t).toContain("Checking payment");
    expect(t).not.toContain("Not paid yet");
    expect(t).not.toContain("Take payment");
    expect(t).not.toContain("we cannot find the payment");
  });

  it("ready with no payment record but job marked paid: reconciliation status + copy, no contradiction, no duplicate collection offer", async () => {
    const el = mk("jA", { paymentStatus: "paid" });
    await flush();
    deliverPayment(null);
    const t = textOf(el);
    expect(t).not.toContain("Not paid yet");
    expect(t).toContain("No payment record found");
    expect(t).toContain("Marked paid");
    expect(t).toContain("Do not take money again. Ask the office.");
    expect(t).not.toContain("Take payment");
  });

  const PENDING_CASH = { id: "p1", jobId: "jA", tenantId: "t", status: "pending", method: "cash", amount: 10000, createdAt: "x", updatedAt: "x" };

  it("a stale pre-retry callback cannot write into the retried epoch", async () => {
    const el = mk("jA", { paymentStatus: "paid" });
    await flush();
    failPayment();
    press(el, "Check payment again");
    await flush();
    // paymentListeners[0] is the dead pre-retry subscription; its late
    // delivery must be ignored by the current epoch.
    act(() => { paymentListeners[0]!.onData(null); });
    expect(textOf(el)).toContain("Checking payment");
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(null); });
    expect(textOf(el)).toContain("No payment record found");
  });

  it("tenant change clears the record, drops the armed confirm panel, and a late old callback cannot resurrect it (mock-only continuation)", async () => {
    const confirmManualPayment = (await import("../../../lib/payment-service")).confirmManualPayment as ReturnType<typeof vi.fn>;
    confirmManualPayment.mockClear();
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(PENDING_CASH); });
    expect(textOf(el)).toContain("I have the cash");
    press(el, "I have the cash");
    expect(textOf(el)).toContain("Do you have the cash? This closes the payment");
    // The job's tenant changes underneath the armed panel: subscription
    // restarts, the record clears, the panel must close.
    emitJob("jA", mkJob("jA", { paymentStatus: "unpaid", tenantId: "t2" }));
    await flush();
    expect(textOf(el)).not.toContain("Do you have the cash? This closes the payment");
    expect(textOf(el)).toContain("Checking payment");
    // Late delivery on the dead subscription must not resurrect the record.
    act(() => { paymentListeners[0]!.onData({ ...PENDING_CASH, tenantId: "t2" }); });
    expect(textOf(el)).toContain("Checking payment");
    expect(textOf(el)).not.toContain("I have the cash");
    expect(confirmManualPayment).not.toHaveBeenCalled();
  });

  it("an open record panel closes when the job flips to paid before Confirm; no mutation fires (mock-only continuation)", async () => {
    const svc = await import("../../../lib/payment-service");
    (svc.recordManualPayment as ReturnType<typeof vi.fn>).mockClear();
    (svc.claimUpiPayment as ReturnType<typeof vi.fn>).mockClear();
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    deliverPayment(null);
    press(el, "Take payment");
    expect(textOf(el)).toContain("I have ₹100 in cash");
    emitJob("jA", mkJob("jA", { paymentStatus: "paid" }));
    await flush();
    expect(textOf(el)).not.toContain("I have ₹100 in cash");
    expect(svc.recordManualPayment).not.toHaveBeenCalled();
    expect(svc.claimUpiPayment).not.toHaveBeenCalled();
  });

  it("same-job record swap p1 -> p2 cannot retarget an armed confirm; handler refuses and no mutation fires (mock-only continuation)", async () => {
    const svc = await import("../../../lib/payment-service");
    const confirm = svc.confirmManualPayment as ReturnType<typeof vi.fn>;
    confirm.mockClear();
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(PENDING_CASH); });
    press(el, "I have the cash");
    expect(textOf(el)).toContain("Do you have the cash? This closes the payment");
    // The pending record is replaced by a NEW record for the same job while
    // the panel is open: the frozen binding (payment id p1) no longer matches.
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData({ ...PENDING_CASH, id: "p2" }); });
    expect(textOf(el)).not.toContain("Do you have the cash? This closes the payment");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("same-job tenant change kills an armed confirm synchronously at render (no effect window)", async () => {
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(PENDING_CASH); });
    press(el, "I have the cash");
    expect(textOf(el)).toContain("Do you have the cash? This closes the payment");
    emitJob("jA", mkJob("jA", { paymentStatus: "unpaid", tenantId: "t2" }));
    // No flush: the very next render must already hide the panel.
    expect(textOf(el)).not.toContain("Do you have the cash? This closes the payment");
  });

  it("a retained old callback after retry cannot republish the old record", async () => {
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(PENDING_CASH); });
    expect(textOf(el)).toContain("I have the cash");
    failPayment();
    press(el, "Check payment again");
    await flush();
    // Retained reference to the pre-retry listener fires late with p1.
    act(() => { paymentListeners[0]!.onData(PENDING_CASH); });
    expect(textOf(el)).not.toContain("I have the cash");
    expect(textOf(el)).toContain("Checking payment");
  });

  it("A->B->A revival is impossible: p1 -> p2 -> p1 requires a fresh click, and only the fresh binding can mutate", async () => {
    const svc = await import("../../../lib/payment-service");
    const confirm = svc.confirmManualPayment as ReturnType<typeof vi.fn>;
    confirm.mockClear();
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(PENDING_CASH); });
    press(el, "I have the cash");
    expect(textOf(el)).toContain("Do you have the cash? This closes the payment");
    // B: record swap kills the binding.
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData({ ...PENDING_CASH, id: "p2" }); });
    expect(textOf(el)).not.toContain("Do you have the cash? This closes the payment");
    // A again: identical values return, but the generation moved - dead stays dead.
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData({ ...PENDING_CASH, id: "p1" }); });
    expect(textOf(el)).not.toContain("Do you have the cash? This closes the payment");
    expect(confirm).not.toHaveBeenCalled();
    // A fresh click binds the fresh generation and is the only path through.
    press(el, "I have the cash");
    expect(textOf(el)).toContain("Do you have the cash? This closes the payment");
  });

  it("a retained Confirm onPress after Cancel does not call the payment service", async () => {
    const svc = await import("../../../lib/payment-service");
    const confirm = svc.confirmManualPayment as ReturnType<typeof vi.fn>;
    confirm.mockClear();
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(PENDING_CASH); });
    press(el, "I have the cash");
    const retained = capturePress(el, "Yes, I have it");
    press(el, "Cancel");
    expect(textOf(el)).not.toContain("Do you have the cash? This closes the payment");
    await act(async () => { retained(); await Promise.resolve(); });
    expect(confirm).not.toHaveBeenCalled();
  });

  it("a retained Confirm onPress after unmount does not call the payment service", async () => {
    const svc = await import("../../../lib/payment-service");
    const confirm = svc.confirmManualPayment as ReturnType<typeof vi.fn>;
    confirm.mockClear();
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(PENDING_CASH); });
    press(el, "I have the cash");
    const retained = capturePress(el, "Yes, I have it");
    act(() => { el.unmount(); });
    await act(async () => { retained(); await Promise.resolve(); });
    expect(confirm).not.toHaveBeenCalled();
  });

  it("status flip (pending -> completed) and method flip (cash -> upi) kill an ARMED confirm; retained onPress is a no-op", async () => {
    const svc = await import("../../../lib/payment-service");
    const confirm = svc.confirmManualPayment as ReturnType<typeof vi.fn>;
    confirm.mockClear();
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(PENDING_CASH); });
    press(el, "I have the cash");
    let retained = capturePress(el, "Yes, I have it");
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData({ ...PENDING_CASH, status: "completed" }); });
    expect(textOf(el)).not.toContain("Do you have the cash? This closes the payment");
    await act(async () => { retained(); await Promise.resolve(); });
    // method flip from a re-armed panel
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(PENDING_CASH); });
    press(el, "I have the cash");
    retained = capturePress(el, "Yes, I have it");
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData({ ...PENDING_CASH, method: "upi_manual" }); });
    expect(textOf(el)).not.toContain("Do you have the cash? This closes the payment");
    await act(async () => { retained(); await Promise.resolve(); });
    expect(confirm).not.toHaveBeenCalled();
  });

  it("a payment listener callback after unmount neither throws nor publishes", async () => {
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    const stale = paymentListeners[paymentListeners.length - 1]!;
    act(() => { el.unmount(); });
    act(() => { stale.onData(PENDING_CASH); });
    // Epoch was retired by cleanup before unsubscribe, so the delivery was
    // dropped; nothing mounted remains to publish into.
    expect(paymentListeners.length).toBeGreaterThan(0);
  });

  it("a NEW arm attempt under a changed tenant/job/retry sees the OLD ready/null as loading - the resubscribed listener has not delivered, and only a snapshot from the current scope authenticates an arm", async () => {
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(null); });
    expect(textOf(el)).toContain("Take payment"); // ready under scope t
    // Tenant changes; emitJob's act() flushes the resubscribe effect, and the
    // NEW listener has not delivered. The old scope's ready/null must not
    // authenticate a new arm: only a snapshot whose producing scope matches
    // the current render can.
    emitJob("jA", mkJob("jA", { paymentStatus: "unpaid", tenantId: "t2" }));
    expect(textOf(el)).toContain("Checking payment");
    expect(textOf(el)).not.toContain("Take payment");
    // And the new scope only becomes armable from its OWN delivered snapshot.
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(null); });
    expect(textOf(el)).toContain("Take payment");
  });

  it("retained p1 onPress after Cancel + fresh p2 arm cannot fire; p2 requires its OWN fresh Confirm; same-record re-arm gets a new identity", async () => {
    const svc = await import("../../../lib/payment-service");
    const confirm = svc.confirmManualPayment as ReturnType<typeof vi.fn>;
    confirm.mockClear();
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    // Arm p1, capture its Confirm, Cancel.
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(PENDING_CASH); });
    press(el, "I have the cash");
    const p1OnPress = capturePress(el, "Yes, I have it");
    press(el, "Cancel");
    // Deliver p2 and arm it with a fresh click.
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData({ ...PENDING_CASH, id: "p2" }); });
    press(el, "I have the cash");
    const p2OnPress = capturePress(el, "Yes, I have it");
    // The retained p1 callback names a dead arm identity: no service call,
    // and the armed p2 panel is untouched.
    await act(async () => { p1OnPress(); await Promise.resolve(); });
    expect(confirm).not.toHaveBeenCalled();
    expect(textOf(el)).toContain("Do you have the cash? This closes the payment");
    // p2 fires only through its OWN captured identity.
    await act(async () => { p2OnPress(); await Promise.resolve(); });
    expect(confirm).toHaveBeenCalledWith("p2");
    confirm.mockClear();
    // Same record, fresh re-arm: the re-armed identity differs, the older
    // captured callback is dead even though the record is identical.
    act(() => { paymentListeners[paymentListeners.length - 1]!.onData(PENDING_CASH); });
    press(el, "I have the cash");
    const firstArm = capturePress(el, "Yes, I have it");
    press(el, "Cancel");
    press(el, "I have the cash");
    const secondArm = capturePress(el, "Yes, I have it");
    await act(async () => { firstArm(); await Promise.resolve(); });
    expect(confirm).not.toHaveBeenCalled();
    await act(async () => { secondArm(); await Promise.resolve(); });
    expect(confirm).toHaveBeenCalledWith("p1");
  });

  it("ready with no payment record and job unpaid: Take payment is offered", async () => {
    const el = mk("jA", { paymentStatus: "unpaid" });
    await flush();
    deliverPayment(null);
    const t = textOf(el);
    expect(t).toContain("Not paid yet");
    expect(t).toContain("Take payment");
  });

  it("listener error: explicit unavailable state + retry, no Take payment, job paid state not erased", async () => {
    const el = mk("jA", { paymentStatus: "paid" });
    await flush();
    failPayment();
    const t = textOf(el);
    expect(t).toContain("Payment did not load");
    expect(t).toContain("may already be paid");
    expect(t).toContain("Check payment again");
    expect(t).not.toContain("Take payment");
    expect(t).not.toContain("Not paid yet");
    // retry re-subscribes the listener
    const before = paymentListeners.length;
    press(el, "Check payment again");
    await flush();
    expect(paymentListeners.length).toBeGreaterThan(before);
  });
it('opening record hides redundant outer action and cash retry is available only for failed cash, never failed online link',async()=>{const el=mk('jA',{paymentStatus:'unpaid'});await flush();deliverPayment(null);press(el,'Take payment');expect(textOf(el)).toContain('I have ₹100 in cash');expect(el.root.findAll((n:any)=>n.props.label==='Take payment')).toHaveLength(0);press(el,'Cancel');deliverPayment({...PENDING_CASH,status:'failed'});expect(textOf(el)).toContain('Take payment');deliverPayment({...PENDING_CASH,status:'failed',method:'razorpay_payment_link'});expect(textOf(el)).not.toContain('Take payment');});
  it('real cash fields receipt checkbox reaches record callable exactly once and listener paid closes collection',async()=>{const svc=await import('../../../lib/payment-service');vi.mocked(svc.recordManualPayment).mockClear();const el=mk('jA',{paymentStatus:'unpaid'});await flush();deliverPayment(null);press(el,'Take payment');press(el,'Save ₹100 cash');await flush();expect(textOf(el)).toContain('Tick that you have the cash first.');expect(svc.recordManualPayment).not.toHaveBeenCalled();press(el,'I have ₹100 in cash');press(el,'Save ₹100 cash');await flush();expect(svc.recordManualPayment).toHaveBeenCalledTimes(1);expect(svc.recordManualPayment).toHaveBeenCalledWith({jobId:'jA',method:'cash'});emitJob('jA',mkJob('jA',{paymentStatus:'paid'}));deliverPayment({...PENDING_CASH,status:'completed'});await flush();expect(textOf(el)).not.toContain('Take payment');expect(textOf(el)).not.toContain('I have ₹100 in cash');});

  it('cash receipt affirmation dies across operator A to B to A and cannot replay old confirm',async()=>{const svc=await import('../../../lib/payment-service');vi.mocked(svc.recordManualPayment).mockClear();const el=mk('jA',{paymentStatus:'unpaid'});await flush();deliverPayment(null);press(el,'Take payment');press(el,'I have ₹100 in cash');const stale=capturePress(el,'Save ₹100 cash');fireAuth({...STAFF,uid:'replacement'});fireAuth(STAFF);act(()=>stale());await flush();expect(svc.recordManualPayment).not.toHaveBeenCalled();expect(textOf(el)).not.toContain('I have ₹100 in cash');});

 it('payment then job listeners show syncing until both paid, and reverse order holds collection too',async()=>{const el=mk('jA',{paymentStatus:'unpaid'});await flush();deliverPayment({...PENDING_CASH,status:'completed'});expect(textOf(el)).toContain('Checking the payment. Do not take money again.');expect(textOf(el)).not.toContain('Take payment');emitJob('jA',mkJob('jA',{paymentStatus:'paid'}));expect(textOf(el)).not.toContain('Payment records syncing');deliverPayment({...PENDING_CASH,status:'pending'});expect(textOf(el)).toContain('Checking the payment. Do not take money again.');expect(textOf(el)).not.toContain('Take payment');});

 it('consult wait disables work and cash action until quoted price approved; ordinary booked work stays enabled',async()=>{
 const el=mk('jA',{paymentStatus:'unpaid',status:'VEHICLE_RECEIVED',bookingId:'b'});await flush();deliverPayment(null);
 const disabled=(label:string)=>el.root.findAll((n:any)=>n.props.label===label).some((n:any)=>n.props.disabled===true);
 expect(disabled('Start work')).toBe(true);expect(disabled('Take payment')).toBe(true);
 expect(textOf(el)).toContain('Checking the booking');act(()=>bookingErrors.get('b')!());expect(textOf(el)).toContain('The booking did not load');expect(textOf(el)).toContain('Try again');
 const quote=(patch:any)=>act(()=>bookingListeners.get('b')!({exists:()=>true,data:()=>({id:'b',tenantId:'t',customerId:'c',priceOnRequest:true,quoteStatus:'quoted',...patch})}));
 quote({});openExtraWork(el);expect(textOf(el)).toContain("say yes to the first price");expect(textOf(el)).not.toContain("Ask the customer");expect(textOf(el)).toContain('Waiting for the customer to say yes');expect(disabled('Take payment')).toBe(true);
 quote({quoteStatus:'approved'});expect(textOf(el)).toContain('Ask the customer');expect(disabled('Start work')).toBe(false);expect(disabled('Take payment')).toBe(false);
 quote({priceOnRequest:false,quoteStatus:undefined});expect(disabled('Start work')).toBe(false);expect(disabled('Take payment')).toBe(false);
 });

});

it('actual shared floor badge uses checked member state and service timing never promises whole-car readiness',async()=>{visit.get.mockResolvedValue({status:'grouped',jobId:'jA',visitId:'v',revision:1,state:'working',bill:{totalAmount:20000},members:[{jobId:'jA',status:'READY_FOR_DELIVERY',serviceStatus:'Check work',lines:[{name:'Wash'}],history:[]},{jobId:'jB',status:'IN_PROGRESS',serviceStatus:'In progress',lines:[{name:'Detail'}],history:[]}]});let r:any;await act(async()=>{r=create(createElement(JobDetailScreen))});emitJob('jA',mkJob('jA',{visitId:'v',updatedAt:'one'}));await flush();expect(textOf(r)).toContain('Check work');expect(textOf(r)).not.toContain('Work complete');expect(textOf(r)).toContain('Service estimate');expect(textOf(r)).not.toContain('Expected ready');visit.get.mockRejectedValue(Error('offline'));emitJob('jA',mkJob('jA',{visitId:'v',updatedAt:'two'}));await flush();expect(textOf(r)).toContain('This visit did not load');expect(textOf(r)).not.toContain('Work complete');await act(async()=>r.unmount())});
it('a new cash hold kills an armed counter confirmation and old callbacks cannot collect again',async()=>{const svc=await import('../../../lib/payment-service');vi.mocked(svc.recordManualPayment).mockClear();let el:any;await act(async()=>{el=create(createElement(JobDetailScreen))});emitJob('jA',mkJob('jA',{paymentStatus:'unpaid'}));await flush();deliverPayment(null);press(el,'Take payment');press(el,'I have ₹100 in cash');const stale=capturePress(el,'Save ₹100 cash');emitJob('jA',mkJob('jA',{paymentStatus:'unpaid',cashReconciliationId:'held'}));expect(textOf(el)).toContain('Cash is being checked. Do not take it again.');act(()=>stale());await flush();expect(svc.recordManualPayment).not.toHaveBeenCalled();expect(textOf(el)).not.toContain('Take payment');await act(async()=>el.unmount())});
it('one Work done click binds the displayed job version and never advances Ready implicitly',async()=>{advanceJobStatus.mockResolvedValue({newStatus:'QUALITY_CHECK'});let el:any;await act(async()=>{el=create(createElement(JobDetailScreen))});emitJob('jA',mkJob('jA',{status:'IN_PROGRESS',updatedAt:'stage-v2'}));await flush();press(el,'Work done');await flush();expect(advanceJobStatus).toHaveBeenCalledTimes(1);expect(advanceJobStatus.mock.calls[0]![1]).toEqual({expectedStatus:'IN_PROGRESS',expectedUpdatedAt:'w-after-ticks',operationId:'IN_PROGRESS:w-after-ticks:forward'});await act(async()=>el.unmount())});

describe("the job card", () => {
  const svc = (name: string, category: string, requiredBayType: string) => ({ name, category, requiredBayType, description: "", active: true, tenantId: "t" });
  const BAYS = { tenantId: "t", bays: [{ id: "g1", name: "Garage 1", active: true, bayType: "general" }, { id: "p2", name: "Protection 2", active: true, bayType: "protection" }, { id: "w1", name: "Wash 1", active: true, bayType: "washing" }] };
  const line = (serviceId: string, name: string) => ({ serviceId, name, price: 1, durationMinutes: 30 });
  const tick = { at: "2026-12-25T05:00:00.000Z", by: "raj", byName: "Raj Patel" };
  const open = async (job: ServiceJob) => { let el: any; await act(async () => { el = create(createElement(JobDetailScreen)); }); emitJob("jA", job); await flush(); await flush(); return el; };
  beforeEach(() => {
    saveJobWork.mockClear(); getStudioConfig.mockResolvedValue(BAYS); advanceJobStatus.mockResolvedValue({ newStatus: "QUALITY_CHECK" });
    serviceDocs.map = new Map([["wash", svc("Regular Wash", "washing", "washing")], ["film", svc("NAR M190", "ppf", "protection")], ["brakes", svc("Brake Pads, Shoes, Discs & Drums", "garage", "general")]]);
  });

  it("a wash shows its own four steps; one tap ticks, and unticked steps ask once before going on", async () => {
    const el = await open(mkJob("jA", { status: "IN_PROGRESS", serviceId: "wash", bayId: "w1", updatedAt: "v1" }));
    expect(textOf(el)).toContain("Foam wash and rinse");
    expect(textOf(el)).toContain("0 of 4");
    act(() => { el.root.findAll((n: any) => n.props.accessibilityLabel === "Vacuum" && typeof n.props.onPress === "function")[0].props.onPress(); }); await flush();
    expect(saveJobWork).toHaveBeenLastCalledWith({ jobId: "jA", tick: ["booked-0:vacuum"] });
    press(el, "Wash done"); await flush();
    expect(advanceJobStatus).not.toHaveBeenCalled();
    expect(textOf(el)).toContain("3 not ticked. Tap again if they are done.");
    press(el, "Wash done"); await flush();
    expect(saveJobWork).toHaveBeenLastCalledWith({ jobId: "jA", tick: ["booked-0:foam", "booked-0:dry", "booked-0:mats"] });
    expect(advanceJobStatus.mock.calls[0]![1]).toMatchObject({ expectedUpdatedAt: "w-after-ticks" });
    await act(async () => el.unmount());
  });

  it("film asks once what was fitted, then goes outside to dry", async () => {
    moveOutsideToDry.mockClear();
    const el = await open(mkJob("jA", { status: "IN_PROGRESS", serviceId: "film", bayId: "p2", workSteps: Object.fromEntries(["prep", "bonnet", "bumper", "fenders", "left", "right", "roof", "rear"].map((k) => [`booked-0:${k}`, tick])) }));
    press(el, "PPF done, dry outside"); await flush();
    expect(moveOutsideToDry).not.toHaveBeenCalled();
    expect(textOf(el)).toContain("As booked");
    press(el, "Yes, this was fitted"); await flush(); await flush();
    expect(saveJobWork).toHaveBeenLastCalledWith({ jobId: "jA", fitted: { lineId: "booked-0", name: "NAR M190", area: "full_body", replaces: null } });
    expect(moveOutsideToDry).toHaveBeenCalledWith("jA");
    await act(async () => el.unmount());
  });

  it("repair and film on one car: the garage first, then one button to the bay kept for it", async () => {
    const both = { status: "IN_PROGRESS" as const, serviceId: "film", bayId: "g1", lines: [line("film", "NAR M190"), line("brakes", "Brake Pads")], bayPlan: [{ serviceId: "brakes", bayId: "g1", startAt: "a", endAt: "b" }, { serviceId: "film", bayId: "p2", startAt: "b", endAt: "c" }] };
    const el = await open(mkJob("jA", both));
    expect(textOf(el)).toContain("Then Protection 2, kept for this car");
    expect(textOf(el)).toContain("Pads and discs measured");
    expect(textOf(el)).not.toContain("Bonnet");
    press(el, "Work done"); press(el, "Work done"); await flush();
    expect(advanceJobStatus).not.toHaveBeenCalled();
    emitJob("jA", mkJob("jA", { ...both, workSteps: Object.fromEntries(["main", "pads", "fluid"].map((k) => [`booked-1:${k}`, tick])) })); await flush();
    const svcMod = await import("../../../lib/studio-service"); vi.mocked(svcMod.assignBay).mockClear();
    expect(textOf(el)).toContain("Raj");
    press(el, "Move to Protection 2"); await flush();
    expect(svcMod.assignBay).toHaveBeenCalledWith(expect.objectContaining({ jobId: "jA", bayId: "p2" }));
    await act(async () => el.unmount());
  });

  it("the approved price is the garage's list, and a part can be on its way", async () => {
    const el = await open(mkJob("jA", { status: "IN_PROGRESS", serviceId: "brakes", bayId: "g1", workLines: [{ kind: "part", label: "Left lower arm", amountPaise: 1 }, { kind: "labour", label: "Fitting", amountPaise: 1 }], workSteps: { "booked-0:q0": { ...tick, waiting: "Today, 3 pm" } } }));
    expect(textOf(el)).toContain("Comes: Today, 3 pm");
    expect(textOf(el)).not.toContain("Pads and discs measured");
    expect(textOf(el)).toContain("What we found");
    press(el, "Work done, test drive"); await flush();
    expect(textOf(el)).toContain("Left lower arm has not come yet. Tap again if it is fitted.");
    await act(async () => el.unmount());
  });
});

it('bay source distinguishes loaded unassigned, exact reservation, missing bay and unavailable config',async()=>{getStudioConfig.mockResolvedValue({tenantId:'t',bays:[{id:'wash',name:'Wash Bay 1',active:true,bayType:'wash'}]});let el:any;await act(async()=>{el=create(createElement(JobDetailScreen))});emitJob('jA',mkJob('jA',{bayId:''}));await flush();expect(textOf(el)).toContain('No bay yet');expect(textOf(el)).not.toContain('Loading bay');emitJob('jA',mkJob('jA',{bayId:'wash'}));await flush();expect(textOf(el)).toContain('Wash Bay 1');emitJob('jA',mkJob('jA',{bayId:'removed'}));await flush();expect(textOf(el)).toContain('Ask the office about the bay');getStudioConfig.mockRejectedValue(Error('unavailable'));emitJob('jA',mkJob('jA',{studioId:'s2',bayId:'wash'}));await flush();expect(textOf(el)).toContain('Bay did not load');expect(textOf(el)).not.toContain('Wash Bay 1');await act(async()=>el.unmount())});

it('an already-open additional-service picker refreshes in place and clears its old selection after publication',async()=>{let el:any;await act(async()=>{el=create(createElement(JobDetailScreen))});emitJob('jA',mkJob('jA',{status:'IN_PROGRESS'}));await flush();openExtraWork(el);press(el,'Ask the customer');await flush();expect(publishedReads).toHaveLength(1);await act(async()=>publishedReads[0]({services:[{id:'wash',name:'Old listed wash',tenantId:'t'}],publishId:'p1'}));expect(textOf(el)).toContain('Old listed wash');act(()=>{el.root.findAll((n:any)=>n.props.title==='Old listed wash'&&typeof n.props.onPress==='function')[0].props.onPress()});await act(async()=>catalogueEvents[0]({exists:()=>true,data:()=>({publishId:'p2'}),metadata:{fromCache:false}}));expect(textOf(el)).not.toContain('Old listed wash');expect(textOf(el)).toContain('Loading services');await act(async()=>publishedReads[1]({services:[{id:'wash',name:'Updated listed wash',tenantId:'t'}],publishId:'p2'}));expect(textOf(el)).toContain('Updated listed wash');const disabled=el.root.findAll((n:any)=>typeof n.props.onPress==='function'&&n.props.disabled===true&&textOfNode(n).includes('Send for a yes'));expect(disabled.length).toBeGreaterThan(0);await act(async()=>el.unmount())});
it('membership badge and refresh panel follow the current job and clear when it has no membership', async () => {
  membershipRead.getCustomerMembership.mockResolvedValue({ id: 'm1', tier: 'platinum', status: 'active', endDate: '2099-01-01', refreshesTotal: 1, refreshesUsed: 0 });
  bookingDocs.map.set('bA', { exists: () => true, data: () => ({ membershipId: 'm1', membershipWashUsed: false, membershipDiscountApplied: false }) });
  bookingDocs.map.set('bB', { exists: () => true, data: () => ({}) });
  let el: any;
  await act(async () => { el = create(createElement(JobDetailScreen)); });
  emitJob('jA', mkJob('jA', { bookingId: 'bA', customerId: 'cA' }));
  await flush();
  expect(textOf(el)).toContain('platinum member');
  expect(textOf(el)).toContain('Interior refresh: 0 of 1 used');
  emitJob('jA', mkJob('jA', { bookingId: 'bB', customerId: 'cB' }));
  await flush();
  expect(textOf(el)).not.toContain('platinum member');
  expect(textOf(el)).not.toContain('Interior refresh');
  membershipRead.getCustomerMembership.mockReset();
  bookingDocs.map.clear();
  await act(async () => el.unmount());
});

it('a late membership read from a previous booking never lands on the new job view', async () => {
  let resolveMembership: (m: unknown) => void = () => {};
  membershipRead.getCustomerMembership.mockImplementationOnce(() => new Promise((r) => { resolveMembership = r; }));
  bookingDocs.map.set('bA', { exists: () => true, data: () => ({ membershipId: 'm1', membershipWashUsed: false, membershipDiscountApplied: false }) });
  bookingDocs.map.set('bB', { exists: () => true, data: () => ({}) });
  let el: any;
  await act(async () => { el = create(createElement(JobDetailScreen)); });
  emitJob('jA', mkJob('jA', { bookingId: 'bA', customerId: 'cA' }));
  await flush();
  emitJob('jA', mkJob('jA', { bookingId: 'bB', customerId: 'cB' }));
  await flush();
  act(() => resolveMembership({ id: 'm1', tier: 'platinum', status: 'active', endDate: '2099-01-01', refreshesTotal: 1, refreshesUsed: 0 }));
  await flush();
  expect(textOf(el)).not.toContain('platinum member');
  expect(textOf(el)).not.toContain('Interior refresh');
  bookingDocs.map.clear();
  await act(async () => el.unmount());
});

it('a fail-closed counters rejection pauses recording instead of offering a doomed retry', async () => {
  membershipRead.getCustomerMembership.mockResolvedValue({ id: 'm1', tier: 'platinum', status: 'active', endDate: '2099-01-01', refreshesTotal: 1, refreshesUsed: 0 });
  bookingDocs.map.set('bA', { exists: () => true, data: () => ({ membershipId: 'm1', membershipWashUsed: false, membershipDiscountApplied: false }) });
  callableHandlers.map.set('recordMembershipRefresh', async () => { throw Object.assign(new Error('Refresh counters need staff review before use.'), { code: 'functions/failed-precondition' }); });
  let el: any;
  await act(async () => { el = create(createElement(JobDetailScreen)); });
  emitJob('jA', mkJob('jA', { bookingId: 'bA', customerId: 'cA' }));
  await flush();
  expect(textOf(el)).toContain('Record interior refresh');
  press(el, 'Record interior refresh');
  await flush();
  expect(textOf(el)).toContain('Refresh counters need staff review before use.');
  expect(textOf(el)).toContain('Recording paused - staff review needed.');
  expect(textOf(el)).not.toContain('Record interior refresh');
  callableHandlers.map.clear();
  membershipRead.getCustomerMembership.mockReset();
  bookingDocs.map.clear();
  await act(async () => el.unmount());
});

it('a transient recording failure keeps the retryable record action', async () => {
  membershipRead.getCustomerMembership.mockResolvedValue({ id: 'm1', tier: 'platinum', status: 'active', endDate: '2099-01-01', refreshesTotal: 1, refreshesUsed: 0 });
  bookingDocs.map.set('bA', { exists: () => true, data: () => ({ membershipId: 'm1', membershipWashUsed: false, membershipDiscountApplied: false }) });
  callableHandlers.map.set('recordMembershipRefresh', async () => { throw Object.assign(new Error('network unavailable'), { code: 'functions/unavailable' }); });
  let el: any;
  await act(async () => { el = create(createElement(JobDetailScreen)); });
  emitJob('jA', mkJob('jA', { bookingId: 'bA', customerId: 'cA' }));
  await flush();
  press(el, 'Record interior refresh');
  await flush();
  expect(textOf(el)).toContain('network unavailable');
  expect(textOf(el)).toContain('Record interior refresh');
  expect(textOf(el)).not.toContain('Recording paused');
  callableHandlers.map.clear();
  membershipRead.getCustomerMembership.mockReset();
  bookingDocs.map.clear();
  await act(async () => el.unmount());
});

it('a failed refresh-usage read shows a retryable error and never Record until verified', async () => {
  membershipRead.getCustomerMembership.mockResolvedValue({ id: 'm1', tier: 'platinum', status: 'active', endDate: '2099-01-01', refreshesTotal: 1, refreshesUsed: 0 });
  bookingDocs.map.set('bA', { exists: () => true, data: () => ({ membershipId: 'm1', membershipWashUsed: false, membershipDiscountApplied: false }) });
  let usageCalls = 0;
  callableHandlers.map.set('getMembershipUsage', async () => {
    usageCalls += 1;
    if (usageCalls === 1) throw Object.assign(new Error('unavailable'), { code: 'functions/unavailable' });
    return { data: { refreshUsage: [{ id: 'ru1', jobId: 'jA', restoredAt: null }] } };
  });
  let el: any;
  await act(async () => { el = create(createElement(JobDetailScreen)); });
  emitJob('jA', mkJob('jA', { bookingId: 'bA', customerId: 'cA' }));
  await flush();
  expect(textOf(el)).toContain('Refresh history unavailable');
  expect(textOf(el)).not.toContain('Record interior refresh');
  press(el, 'Retry refresh status');
  await flush();
  expect(textOf(el)).toContain('Recorded for this visit.');
  expect(textOf(el)).not.toContain('Record interior refresh');
  callableHandlers.map.clear();
  membershipRead.getCustomerMembership.mockReset();
  bookingDocs.map.clear();
  await act(async () => el.unmount());
});

it('a record response for a superseded tenant/customer/booking identity is discarded even on the same job id', async () => {
  membershipRead.getCustomerMembership.mockResolvedValue({ id: 'm1', tier: 'platinum', status: 'active', endDate: '2099-01-01', refreshesTotal: 1, refreshesUsed: 0 });
  bookingDocs.map.set('bA', { exists: () => true, data: () => ({ membershipId: 'm1', membershipWashUsed: false, membershipDiscountApplied: false }) });
  let resolveRecord: (v: unknown) => void = () => {};
  callableHandlers.map.set('recordMembershipRefresh', () => new Promise((r) => { resolveRecord = r; }));
  let el: any;
  await act(async () => { el = create(createElement(JobDetailScreen)); });
  emitJob('jA', mkJob('jA', { bookingId: 'bA', customerId: 'cA' }));
  await flush();
  press(el, 'Record interior refresh');
  await flush();
  // Same job id, but the context moved to another tenant/customer/booking mid-flight.
  emitJob('jA', mkJob('jA', { tenantId: 't2', bookingId: 'bB', customerId: 'cB' }));
  await flush();
  act(() => resolveRecord({ data: { refreshUsageId: 'ru9', refreshesUsed: 1 } }));
  await flush();
  expect(textOf(el)).not.toContain('Recorded for this visit.');
  expect(textOf(el)).not.toContain('1 of 1 used');
  callableHandlers.map.clear();
  membershipRead.getCustomerMembership.mockReset();
  bookingDocs.map.clear();
  await act(async () => el.unmount());
});

it('retained refresh callback after identity roundtrip or unmount cannot send, and stale completion cannot mark new epoch recorded', async () => {
  membershipRead.getCustomerMembership.mockResolvedValue({ id: 'm1', tier: 'platinum', status: 'active', endDate: '2099-01-01', refreshesTotal: 1, refreshesUsed: 0 });
  bookingDocs.map.set('bA', { exists: () => true, data: () => ({ membershipId: 'm1' }) });
  bookingDocs.map.set('bB', { exists: () => true, data: () => ({}) });
  let resolveRecord: (v: unknown) => void = () => {};
  const send = vi.fn(() => new Promise(r => { resolveRecord = r; }));
  callableHandlers.map.set('recordMembershipRefresh', send);
  let el: any;
  await act(async () => { el = create(createElement(JobDetailScreen)); });
  const a = () => emitJob('jA', mkJob('jA', { bookingId: 'bA', customerId: 'cA' }));
  const b = () => emitJob('jA', mkJob('jA', { bookingId: 'bB', customerId: 'cB' }));
  a(); await flush();
  const old = el.root.findAll((n: any) => n.props.label === 'Record interior refresh' && typeof n.props.onPress === 'function')[0].props.onPress;
  await act(async () => { old(); old(); });
  expect(send).toHaveBeenCalledTimes(1);
  b(); await flush(); a(); await flush();
  await act(async () => old());
  expect(send).toHaveBeenCalledTimes(1);
  await act(async () => resolveRecord({ data: { refreshUsageId: 'old-row', refreshesUsed: 1 } }));
  expect(textOf(el)).not.toContain('Recorded for this visit.');
  expect(textOf(el)).toContain('Record interior refresh');
  const fresh = el.root.findAll((n: any) => n.props.label === 'Record interior refresh' && typeof n.props.onPress === 'function')[0].props.onPress;
  await act(async () => el.unmount());
  await act(async () => fresh());
  expect(send).toHaveBeenCalledTimes(1);
  callableHandlers.map.clear(); bookingDocs.map.clear(); membershipRead.getCustomerMembership.mockReset();
});

it('operator auth roundtrip invalidates an old refresh record callback', async () => {
  membershipRead.getCustomerMembership.mockResolvedValue({ id: 'm1', tier: 'platinum', status: 'active', endDate: '2099-01-01', refreshesTotal: 1, refreshesUsed: 0 });
  bookingDocs.map.set('bA', { exists: () => true, data: () => ({ membershipId: 'm1' }) });
  const send = vi.fn(async () => ({ data: { refreshUsageId: 'r', refreshesUsed: 1 } }));
  callableHandlers.map.set('recordMembershipRefresh', send);
  let el: any; await act(async () => { el = create(createElement(JobDetailScreen)); });
  emitJob('jA', mkJob('jA', { bookingId: 'bA', customerId: 'cA' })); await flush();
  const old = el.root.findAll((n: any) => n.props.label === 'Record interior refresh' && typeof n.props.onPress === 'function')[0].props.onPress;
  fireAuth({ ...STAFF, uid: 'u2' }); await flush(); fireAuth(STAFF); await flush();
  await act(async () => old()); expect(send).not.toHaveBeenCalled();
  await act(async () => el.unmount()); callableHandlers.map.clear(); bookingDocs.map.clear(); membershipRead.getCustomerMembership.mockReset();
});

describe('film and coatings dry outside', () => {
  const film = (o: Partial<ServiceJob> = {}) => mkJob('jA', { status: 'IN_PROGRESS', bayId: 'p1', scheduledDate: '2026-12-21', estimatedEndDate: '2026-12-21', estimatedEndAt: '2026-12-21T11:30:00.000Z', stay: { days: 2, until: '2026-12-23' }, ...o });
  const open = async (job: ServiceJob) => { let el: any; await act(async () => { el = create(createElement(JobDetailScreen)); }); emitJob('jA', job); await flush(); return el; };

  it('one button frees the bay; the check comes after', async () => {
    moveOutsideToDry.mockClear();
    const el = await open(film());
    expect(textOf(el)).toContain('Wed, 23 Dec');
    press(el, 'Work done, dry outside'); await flush();
    expect(moveOutsideToDry).toHaveBeenCalledWith("jA");
    expect(advanceJobStatus).not.toHaveBeenCalled();
    await act(async () => el.unmount());
  });
  it('outside, the next step is the final check and the car can come back into a bay', async () => {
    const el = await open(film({ bayReleasedAt: '2026-12-21T11:00:00.000Z', bayReleasedBy: 'u' }));
    expect(textOf(el)).toContain('Drying outside');
    expect(textOf(el)).toContain('Outside, the bay is free');
    expect(textOf(el)).not.toContain('Work done, dry outside');
    press(el, 'Final check'); await flush();
    expect(advanceJobStatus).toHaveBeenCalledOnce();
    await act(async () => el.unmount());
  });
  it('a wash never asks to dry', async () => {
    const el = await open(film({ stay: null }));
    expect(textOf(el)).not.toContain('dry outside');
    await act(async () => el.unmount());
  });
});

/** Icon buttons and list rows: by their label or title. */
const tap = (el: any, name: string) => act(() => { el.root.findAll((n: any) => typeof n.props.onPress === "function" && [n.props.label, n.props.title].some((x) => typeof x === "string" && x.startsWith(name)))[0].props.onPress(); });

describe("a booked car that did not come at its time", () => {
  const job = (o: Partial<ServiceJob> = {}) => mkJob("jA", { status: "PENDING_VEHICLE", bookingId: "b1", paymentStatus: "unpaid", scheduledAt: new Date(Date.now() - 60 * 60_000).toISOString(), ...o });
  const open = async (o: Partial<ServiceJob> = {}) => { let el!: any; act(() => { el = create(createElement(JobDetailScreen)); }); emitJob("jA", job(o)); await flush(); deliverPayment(null); return el; };
  it("asks for no money and offers only later today", async () => {
    reslotAsked.mockClear();
    const el = await open();
    expect(textOf(el)).not.toContain("Take payment");
    tap(el, "More"); await flush();
    expect(textOf(el)).toContain("Later today only");
    tap(el, "Change the time"); await flush();
    expect(reslotAsked).toHaveBeenLastCalledWith(expect.objectContaining({ id: "jA" }), true);
    expect(textOf(el)).toContain("Nothing free later today. The office can pick another day.");
  });
  it("before its time, any free day is offered", async () => {
    reslotAsked.mockClear();
    const el = await open({ scheduledAt: new Date(Date.now() + 60 * 60_000).toISOString() });
    tap(el, "More"); await flush(); tap(el, "Change the time"); await flush();
    expect(reslotAsked).toHaveBeenLastCalledWith(expect.objectContaining({ id: "jA" }), false);
  });
  it("kept for a new time: it says so, asks for no money, takes the car if it comes now, and any free day otherwise", async () => {
    reslotAsked.mockClear();
    const el = await open({ waitingSince: new Date(Date.now() - 60_000).toISOString(), bayId: "", scheduledAt: new Date(Date.now() - 26 * 3_600_000).toISOString() });
    for (const yes of ["Did not come", "Kept. It needs a new time", "Car is here"]) expect(textOf(el)).toContain(yes);
    expect(textOf(el)).not.toContain("Take payment");
    tap(el, "More"); await flush();
    expect(textOf(el)).toContain("Any free day");
    tap(el, "Change the time"); await flush();
    expect(reslotAsked).toHaveBeenLastCalledWith(expect.objectContaining({ id: "jA" }), false);
  });
});

describe("who writes prices", () => {
  const show = async (work: string | null) => {
    staff.person = work ? { id: "e1", work } : null;
    let el!: any; act(() => { el = create(createElement(JobDetailScreen)); }); emitJob("jA", mkJob("jA", { status: "IN_PROGRESS", paymentStatus: "unpaid" })); await flush();
    tap(el, "More"); await flush(); tap(el, "Change the work"); await flush();
    const said = textOf(el); staff.person = null; return said;
  };
  it("a washer or garage helper changes the work, not the price; a manager changes both", async () => {
    for (const work of ["washer", "garage_helper"]) expect(await show(work)).not.toContain("Price editor");
    for (const work of ["garage_manager", "detailer", null]) expect(await show(work)).toContain("Price editor");
  });
});
