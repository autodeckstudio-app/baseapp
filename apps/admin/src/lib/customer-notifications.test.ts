import { expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ db: {}, functions: {} }));
import { listenToCustomerNotifications } from "./customers-service";

it("reads a customer's alerts through the server and reports them once", async () => {
  const call = vi.fn(async () => ({ data: { notifications: [{ id: "n1" }] } }));
  const onData = vi.fn();
  listenToCustomerNotifications("c1", "t", onData, vi.fn(), call as never);
  await vi.waitFor(() => expect(onData).toHaveBeenCalledWith([{ id: "n1" }]));
  expect(call).toHaveBeenCalledWith({ customerId: "c1" });
});

it("passes a refusal to the page, and nothing after the page closes", async () => {
  const onError = vi.fn();
  listenToCustomerNotifications("c1", "t", vi.fn(), onError, (async () => { throw new Error("denied"); }) as never);
  await vi.waitFor(() => expect(onError).toHaveBeenCalled());
  const late = vi.fn();
  let release!: (v: unknown) => void;
  const stop = listenToCustomerNotifications("c1", "t", late, vi.fn(), (() => new Promise((r) => { release = r; })) as never);
  stop();
  release({ data: { notifications: [] } });
  await new Promise((r) => setTimeout(r, 0));
  expect(late).not.toHaveBeenCalled();
});
