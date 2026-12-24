import { describe, expect, it } from "vitest";
import { clockTime } from "./clock";

describe("clockTime", () => {
  it("reads like a clock on the wall", () => {
    expect(["00:15", "09:00", "12:00", "13:30", "21:45"].map(clockTime)).toEqual(["12:15 am", "9:00 am", "12:00 pm", "1:30 pm", "9:45 pm"]);
  });
  it("leaves anything that is not a time alone", () => {
    expect(["", "soon", "25:00"].map(clockTime)).toEqual(["", "soon", "25:00"]);
  });
});
