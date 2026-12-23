import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Pressable } from "react-native";
vi.mock("expo-router", () => ({ useRouter: () => ({}), useSegments: () => [], useFocusEffect: () => undefined }));
import { Button } from "./kit";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function setup(run: () => void) {
  let r!: ReactTestRenderer;
  act(() => { r = create(<Button hold kind="danger" label="Hold to cancel booking" onPress={run} />); });
  return { r, press: () => r.root.findByType(Pressable).props as { onPressIn: () => void; onPressOut: () => void; onPress: () => void } };
}

it("does nothing on a short tap and runs once when held", () => {
  const run = vi.fn();
  const { r, press } = setup(run);
  act(() => { press().onPressIn(); vi.advanceTimersByTime(500); press().onPressOut(); press().onPress(); vi.advanceTimersByTime(3000); });
  expect(run).not.toHaveBeenCalled();
  act(() => { press().onPressIn(); vi.advanceTimersByTime(1300); press().onPressOut(); press().onPress(); });
  expect(run).toHaveBeenCalledTimes(1);
  act(() => r.unmount());
});

it("a screen reader press, which has no hold, still works", () => {
  const run = vi.fn();
  const { r, press } = setup(run);
  act(() => press().onPress());
  expect(run).toHaveBeenCalledTimes(1);
  act(() => r.unmount());
});

it("leaving the page while holding never runs it", () => {
  const run = vi.fn();
  const { r, press } = setup(run);
  act(() => press().onPressIn());
  act(() => r.unmount());
  vi.advanceTimersByTime(3000);
  expect(run).not.toHaveBeenCalled();
});
