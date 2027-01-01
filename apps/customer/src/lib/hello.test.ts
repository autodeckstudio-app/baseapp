import { expect, it } from "vitest";
import { hello } from "./hello";

it("greets by the hour and the first name, and still greets when there is no name", () => {
  expect([9, 13, 20].map((h) => hello(new Date(2027, 0, 8, h), "Asha Rao"))).toEqual(["Good morning, Asha", "Good afternoon, Asha", "Good evening, Asha"]);
  expect(hello(new Date(2027, 0, 8, 9), null)).toBe("Good morning");
});
