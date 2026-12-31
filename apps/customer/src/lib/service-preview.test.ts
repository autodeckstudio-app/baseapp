import { it, expect, vi } from "vitest";
import { scheduleServicePreview } from "./service-preview";
it("loads presentation code once at idle and skips hidden, offline, slow and data-saving clients", async () => {
  const load = vi.fn(async () => undefined);
  let run!: () => void;
  const client = {
    document: { visibilityState: "visible" },
    navigator: { onLine: true, connection: { effectiveType: "3g", saveData: false } },
    requestIdleCallback: vi.fn((cb: () => void) => { run = cb; return 1; }),
  };
  scheduleServicePreview(load, client);
  client.navigator.connection = { effectiveType: "4g", saveData: true };
  scheduleServicePreview(load, client);
  client.navigator.connection.saveData = false;
  client.navigator.onLine = false;
  scheduleServicePreview(load, client);
  expect(client.requestIdleCallback).not.toHaveBeenCalled();
  client.navigator.onLine = true;
  const cancel = scheduleServicePreview(load, client);
  cancel?.();
  run();
  scheduleServicePreview(load, client);
  client.document.visibilityState = "hidden";
  run();
  expect(load).not.toHaveBeenCalled();
  client.document.visibilityState = "visible";
  scheduleServicePreview(load, client);
  run();
  scheduleServicePreview(load, client);
  run();
  expect(load).toHaveBeenCalledTimes(1);
});
