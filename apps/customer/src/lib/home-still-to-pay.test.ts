import { expect, it } from "vitest";
import { homeHeadline } from "./home-care";

it("Home says a visit is still to pay once the car has gone home first", () => {
  expect(homeHeadline({ model: "Creta", eventKicker: "Still to pay", needTitle: "Wash due" })).toBe("One visit still to pay");
});
