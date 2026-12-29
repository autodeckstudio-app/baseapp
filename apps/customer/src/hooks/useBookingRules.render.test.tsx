// A booking always carries the terms its screen showed, also when the customer is faster than the internet.
import { act, create } from "react-test-renderer";
import { createElement } from "react";
import { expect, it, vi } from "vitest";
import { BOOKING_RULES } from "@autodeck/core";
const h = vi.hoisted(() => ({ answer: (_: unknown) => {} }));
vi.mock("../lib/booking-service", () => ({ getStudioInfo: () => new Promise((ok) => { h.answer = ok; }) }));
import { useBookingRules } from "./useBookingRules";

it("sends the starting rules until the studio answers, then the studio's own", async () => {
  let now!: ReturnType<typeof useBookingRules>;
  const Probe = () => { now = useBookingRules(); return null; };
  await act(async () => { create(createElement(Probe)); });
  expect([now.rules, now.rulesVersion, now.ready]).toEqual([BOOKING_RULES, BOOKING_RULES.version, false]);
  await act(async () => { h.answer({ bookingRules: { ...BOOKING_RULES, version: 4, dailyLatePercent: 10 } }); });
  expect([now.rules.dailyLatePercent, now.rulesVersion, now.ready]).toEqual([10, 4, true]);
});
