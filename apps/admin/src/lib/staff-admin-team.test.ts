// TEST. Staff team (studio / garage / both): admin route validates, writes the field with an audit entry, and never touches sign-in claims.
import { describe, it, expect } from "vitest";
import { changeTeam, parseTeamChange } from "./staff-admin";

function world(entry: Record<string, unknown>) {
  const updates: unknown[] = [];
  const audits: unknown[] = [];
  const db = {
    collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => entry }) }) }),
    runTransaction: async (fn: (tx: unknown) => Promise<void>) => { await fn({ update: (_r: unknown, d: unknown) => updates.push(d), set: (_r: unknown, d: unknown) => audits.push(d) }); },
  } as never;
  return { db, updates, audits };
}
const admin = { uid: "boss", email: "boss@example.com", claims: { role: "admin", tenantId: "t1", studioId: null } } as never;
const staff = { id: "e1", tenantId: "t1", studioId: "s1", authUid: "u1", role: "studio", active: true, terminatedAt: null };

describe("staff team", () => {
  it("accepts only studio, garage or both", () => {
    expect(parseTeamChange({ employeeId: "e1", team: "garage" })).toEqual({ employeeId: "e1", team: "garage" });
    expect(() => parseTeamChange({ employeeId: "e1", team: "wash" })).toThrow();
    expect(() => parseTeamChange({ team: "garage" })).toThrow();
  });

  it("saves the team with an audit entry, before → after", async () => {
    const w = world(staff);
    await changeTeam(w.db, admin, { employeeId: "e1", team: "garage" });
    expect(w.updates).toMatchObject([{ team: "garage" }]);
    expect(w.audits).toMatchObject([{ action: "employee.team_changed", entityId: "e1", before: { team: "both" }, after: { team: "garage" } }]);
  });

  it("writes nothing when the team is unchanged", async () => {
    const w = world({ ...staff, team: "studio" });
    await changeTeam(w.db, admin, { employeeId: "e1", team: "studio" });
    expect(w.updates).toEqual([]);
    expect(w.audits).toEqual([]);
  });

  it("office staff and former staff have no team", async () => {
    await expect(changeTeam(world({ ...staff, role: "admin", studioId: null }).db, admin, { employeeId: "e1", team: "garage" })).rejects.toMatchObject({ status: 409 });
    await expect(changeTeam(world({ ...staff, terminatedAt: "2026-01-01" }).db, admin, { employeeId: "e1", team: "garage" })).rejects.toMatchObject({ status: 409 });
  });

  it("another tenant's staff is not found", async () => {
    await expect(changeTeam(world({ ...staff, tenantId: "t2" }).db, admin, { employeeId: "e1", team: "garage" })).rejects.toMatchObject({ status: 404 });
  });
});
