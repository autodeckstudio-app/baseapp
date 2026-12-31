import { afterEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => h.call }));
vi.mock("./firebase", () => ({ db: {}, functions: {} }));
import { getAvailability, peekAvailability } from "./booking-service";
import { priceCache } from "./price-cache";

const reply = (startAt: string) => ({ data: { slots: [{ startAt }] } });
const first = "2099-01-01T00:00:00Z", next = "2099-01-01T01:00:00Z";
const read = (id: string, extras: string[] = []) => getAvailability(id, "studio", "2099-01-01", 7, extras);
const peek = (id: string, extras: string[] = []) => peekAvailability(id, "studio", "2099-01-01", 7, extras);
afterEach(() => { priceCache.setScope(null, null); h.call.mockReset(); vi.useRealTimers(); });

it("keeps each bundle, tenant and session separate, including re-login during a request", async () => {
  priceCache.setScope("a", "one");
  h.call.mockResolvedValueOnce(reply(first));
  await read("ab", ["c"]);
  expect(peek("a", ["bc"])).toBeNull();
  expect(peek("abc")).toBeNull();
  expect(peek("ab", ["c"])).toEqual([{ startAt: first }]);
  let finish!: (v: ReturnType<typeof reply>) => void;
  h.call.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const slow = read("wash");
  priceCache.setScope("a", "two");
  expect(peek("ab", ["c"])).toBeNull();
  priceCache.setScope("a", "one");
  finish(reply(first));
  await slow;
  expect(peek("wash")).toBeNull();
});
it("ignores late responses, expires after one minute, and excludes rescheduling", async () => {
  vi.useFakeTimers();
  priceCache.setScope("a", "one");
  let finish!: (v: ReturnType<typeof reply>) => void;
  h.call.mockReturnValueOnce(new Promise(resolve => { finish = resolve; })).mockResolvedValue(reply(next));
  const slow = read("wash");
  await read("wash");
  finish(reply(first));
  await slow;
  expect(peek("wash")).toEqual([{ startAt: next }]);
  await getAvailability("move", "studio", "2099-01-01", 7, [], "existing");
  expect(peek("move")).toBeNull();
  vi.advanceTimersByTime(60_000);
  expect(peek("wash")).toBeNull();
});
it("bounds previews during a long session", async () => {
  priceCache.setScope("b", "one");
  h.call.mockResolvedValue(reply(first));
  await Promise.all(Array.from({ length: 100 }, (_, n) => read(String(n))));
  expect(peek("0")).toBeNull();
  expect(peek("99")).toHaveLength(1);
});
