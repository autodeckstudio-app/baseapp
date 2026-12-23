import { afterEach, describe, expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
const sent = vi.hoisted(() => vi.fn(async () => "r9"));
vi.mock("../lib/admin-approval", () => ({
  requestAdminApproval: sent,
  listenToAdminRequests: (_t: string, _s: string, on: (r: unknown[]) => void) => {
    on([
      { id: "a", requestedBy: "me", targetType: "none", targetId: null, reason: "Problem: Vacuum is broken", status: "approved", responseNote: "New one on Friday", createdAt: "2026-12-20T10:00:00Z" },
      { id: "b", requestedBy: "other", targetType: "none", targetId: null, reason: "Problem: Not mine", status: "pending", createdAt: "2026-12-21T10:00:00Z" },
      { id: "c", requestedBy: "me", targetType: "none", targetId: null, reason: "Can I take Friday off", status: "pending", createdAt: "2026-12-22T10:00:00Z" },
    ]);
    return () => undefined;
  },
}));
vi.mock("../lib/language", () => ({ useLang: () => ({ lang: "en", t: (s: string) => s }) }));
import { StaffProblem } from "./staff-problem";

let r: ReactTestRenderer;
afterEach(() => act(() => r.unmount()));
const page = () => JSON.stringify(r.toJSON());

describe("report a problem on Me", () => {
  it("shows only this person's own problem reports, with the office's answer", async () => {
    await act(async () => { r = create(<StaffProblem uid="me" tenantId="t" studioId="s" />); });
    expect(page()).toContain("Vacuum is broken");
    expect(page()).toContain("Office: New one on Friday");
    expect(page()).not.toContain("Not mine");
    expect(page()).not.toContain("Friday off");
  });
  it("asks for a few words first, then sends the report to the office", async () => {
    await act(async () => { r = create(<StaffProblem uid="me" tenantId="t" studioId="s" />); });
    const send = () => r.root.findAll((n) => n.props.label === "Send to office" && typeof n.props.onPress === "function")[0]!;
    await act(async () => { send().props.onPress(); });
    expect(sent).not.toHaveBeenCalled();
    await act(async () => { r.root.findAll((n) => typeof n.props.onChangeText === "function")[0]!.props.onChangeText("Water pump is leaking"); });
    await act(async () => { send().props.onPress(); });
    expect(sent).toHaveBeenCalledWith({ targetType: "none", reason: "Problem: Water pump is leaking" });
    expect(page()).toContain("Sent to the office.");
  });
});
