import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

const worker = readFileSync(new URL("../../public/offline-shell.js", import.meta.url), "utf8");
function setup(active = false) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const cache = { match: vi.fn(async () => undefined), put: vi.fn(async () => undefined), keys: vi.fn(async () => []), add: vi.fn(async () => undefined) };
  const caches = { open: vi.fn(async () => cache) };
  const fetch = vi.fn(async () => new Response("script", { headers: { "content-type": "application/javascript" } }));
  const self = {
    location: { origin: "https://app.example" }, registration: { active },
    skipWaiting: vi.fn(async () => undefined),
    addEventListener: (name: string, cb: (e: unknown) => void) => { handlers[name] = cb; },
  };
  runInNewContext(worker, { self, caches, fetch, URL, Request: class {} });
  function get(path: string, method = "GET") {
    let result: Promise<Response> | undefined;
    handlers.fetch!({
      request: new Request(new URL(path, self.location.origin), { method }),
      respondWith: (p: Promise<Response>) => { result = p; },
    });
    return result;
  }
  return { get, caches, cache, fetch, handlers, self };
}
it.each(["open", "match", "put", "keys"] as const)("keeps an online response when cache %s fails", async step => {
  const { get, caches, cache, fetch } = setup();
  const fail = Error("storage unavailable");
  if (step === "open") caches.open.mockRejectedValueOnce(fail);
  else cache[step].mockRejectedValueOnce(fail);
  const response = await get("/_expo/static/js/app.js");
  expect(await response?.text()).toBe("script");
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("does not intercept authentication, data requests, other hosts or writes", () => {
  const { get } = setup();
  expect(get("/__/auth/handler")).toBeUndefined();
  expect(get("/getAvailability")).toBeUndefined();
  expect(get("https://other.example/assets/a")).toBeUndefined();
  expect(get("/assets/a", "POST")).toBeUndefined();
});
it("does not force an update over a running session", () => {
  for (const active of [false, true]) {
    const { handlers, self } = setup(active);
    handlers.install!({ waitUntil: vi.fn() });
    expect(self.skipWaiting).toHaveBeenCalledTimes(active ? 0 : 1);
  }
});
