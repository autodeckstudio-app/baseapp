import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ online: true, auth: { status: "ready", customerDocId: "c" } as Record<string, unknown>, copy: null as unknown }));
vi.mock("../lib/online", () => ({ useOnline: () => h.online }));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => h.auth }));
vi.mock("../lib/saved-copy", () => ({ readSavedCopy: async () => h.copy }));
vi.mock("@autodeck/ui", () => ({ formatDateShort: (s: string) => s }));
vi.mock("./ObjectHeader", () => ({ ObjectHeader: "ObjectHeader" }));
vi.mock("./kit", () => ({ Screen: "Screen", T: "T" }));
import { words } from "../../test/stubs/find";
import { OfflineSavedCopy, SavedCopyPanel } from "./saved-copy";

const copy = { owner: "me", bookingsAt: Date.UTC(2026, 11, 23, 10, 40), bookings: [{ id: "b", code: "AD-1", service: "Foam wash", car: "Tata Nexon", date: "2 Jan", time: "10:00", status: "CONFIRMED" }], papers: { v: { car: "Tata Nexon", at: 0, rows: [{ id: "p", name: "Insurance", expiresOn: null }] } } };
const text = (r: ReactTestRenderer) => words(r.toJSON());
const show = async (ui: React.ReactElement) => { let r!: ReactTestRenderer; await act(async () => { r = create(ui); }); return r; };

it("opening offline without a checked account shows the saved copy, and the app again otherwise", async () => {
  h.copy = copy;
  h.online = false;
  h.auth = { status: "unauthenticated" };
  let r = await show(<OfflineSavedCopy>APP</OfflineSavedCopy>);
  expect(text(r)).toContain("Foam wash");
  expect(text(r)).toContain("4:10");
  expect(text(r)).toContain("Papers for Tata Nexon");
  expect(text(r)).not.toContain("APP");
  h.auth = { status: "ready", customerDocId: "c" };
  r = await show(<OfflineSavedCopy>APP</OfflineSavedCopy>);
  expect(text(r)).toContain("APP");
  h.copy = null;
  h.auth = { status: "unauthenticated" };
  r = await show(<OfflineSavedCopy>APP</OfflineSavedCopy>);
  expect(text(r)).toContain("APP");
});

it("a screen only shows the signed-in customer's own copy", async () => {
  h.copy = copy;
  expect(text(await show(<SavedCopyPanel owner="someone-else" />))).toBe("");
  expect(text(await show(<SavedCopyPanel owner="me" />))).toContain("Foam wash");
  // Inside one booking: only that one. An order says where it is, never a time it does not have.
  h.copy = { ...copy, bookings: [...copy.bookings, { ...copy.bookings[0], id: "o", service: "Film", order: { title: "It is on the way", sub: "We expect it Tue, 5 Jan" } }] };
  const one = text(await show(<SavedCopyPanel owner="me" only="o" />));
  expect(one).toContain("We expect it Tue, 5 Jan"); expect(one).not.toContain("Foam wash"); expect(one).not.toContain("10:00");
  expect(text(await show(<SavedCopyPanel owner="me" only="none" />))).toBe("");
});
