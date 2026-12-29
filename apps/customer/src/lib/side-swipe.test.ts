import { describe, expect, it, vi } from "vitest";
import { swipeStep } from "../../../../packages/ui/src/web/swipe-step";
import { besideCar } from "./my-cars";

describe("side swipe", () => {
  it("to the left opens the next, to the right the one before", () => {
    expect(swipeStep(-120, 5)).toBe(1);
    expect(swipeStep(120, 5)).toBe(-1);
  });
  it("leaves a short touch and a mostly upright scroll alone", () => {
    expect(swipeStep(-20, 0)).toBeNull();
    expect(swipeStep(-100, 90)).toBeNull();
  });
  it("on a car's picture shows the next car, round and round", () => {
    const open = vi.fn(), cars = [{ id: "creta" }, { id: "seltos" }];
    besideCar(cars, "creta", open)?.(1);
    besideCar(cars, "seltos", open)?.(1);
    besideCar(cars, "creta", open)?.(-1);
    expect(open.mock.calls.flat()).toEqual(["seltos", "creta", "seltos"]);
  });
  it("has nothing to do with one car", () => {
    expect(besideCar([{ id: "creta" }], "creta", vi.fn())).toBeUndefined();
  });
});
