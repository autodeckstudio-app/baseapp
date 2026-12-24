import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetPerson, lastPerson, rememberName, rememberPhone } from "./last-person";

describe("the last person on this phone", () => {
  const kept = new Map<string, string>();
  beforeEach(() => { kept.clear(); vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }); });
  it("keeps the mobile and first name, nothing else", () => {
    rememberPhone("9800000101"); rememberName("Jay Patel");
    expect(lastPerson()).toEqual({ phone: "9800000101", name: "Jay" });
    expect([...kept.values()].join()).toBe('{"phone":"9800000101","name":"Jay"}');
  });
  it("a different mobile never keeps the old name", () => {
    rememberPhone("9800000101"); rememberName("Jay"); rememberPhone("9800000102");
    expect(lastPerson()).toEqual({ phone: "9800000102", name: "" });
  });
  it("Not me clears it, and broken data is ignored", () => {
    rememberPhone("9800000101"); forgetPerson(); expect(lastPerson()).toBeNull();
    kept.set("autodeck-last-person", "{oops"); expect(lastPerson()).toBeNull();
    kept.set("autodeck-last-person", '{"phone":"12"}'); expect(lastPerson()).toBeNull();
  });
  it("works without storage", () => { vi.stubGlobal("localStorage", undefined); rememberPhone("9800000101"); expect(lastPerson()).toBeNull(); });
});
