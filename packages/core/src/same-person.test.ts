import { expect, it } from "vitest";
import { samePeople } from "./same-person";

const who = (id: string, d: object = {}) => ({ id, authUid: "", appSince: null, createdAt: `2026-12-0${id.length}`, ...d });
const ids = (all: ReturnType<typeof who>[]) => samePeople(all).map((p) => [p.a.id, p.b.id, p.by]);

it("puts the app customer first and matches by email or mobile", () => {
  expect(ids([who("w", { email: "Asha@gmail.com" }), who("app", { authUid: "app", appSince: "2026-12-10", email: "asha@gmail.com" })])).toEqual([["app", "w", "email"]]);
  expect(ids([who("a", { phone: "+919800000001" }), who("bb", { phone: "9800000001" })])).toEqual([["a", "bb", "mobile"]]);
});
it("shows each extra record once", () => {
  const same = { phone: "+919800000001", email: "x@gmail.com" };
  expect(ids([who("a", same), who("bb", same), who("ccc", same)])).toEqual([["a", "bb", "email"], ["a", "ccc", "email"]]);
});
it("leaves out empty contacts, people who left, and pairs Office called different", () => {
  expect(ids([who("a", { phone: "", email: "" }), who("bb", { phone: "", email: "" }), who("ccc", { phone: "123" }), who("dddd", { phone: "123" })])).toEqual([]);
  expect(ids([who("a", { phone: "9800000001", deletedAt: "2026-12-01" }), who("bb", { phone: "9800000001" })])).toEqual([]);
  expect(ids([who("a", { phone: "9800000001" }), who("bb", { phone: "9800000001", notSameAs: ["a"] })])).toEqual([]);
  // A third record is still compared with the other one.
  expect(ids([who("a", { phone: "9800000001" }), who("bb", { phone: "9800000001", notSameAs: ["a", "ccc"] }), who("ccc", { phone: "9800000001" })])).toEqual([["a", "ccc", "mobile"]]);
});
