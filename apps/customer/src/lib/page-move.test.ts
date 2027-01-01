import { expect, it } from "vitest";
import { Trail, isSheet } from "./page-move";

it("knows which way the customer went", () => {
  const t = new Trail(), way = (to: string, touched: unknown = null) => t.way(to, touched).way;
  expect(way("/")).toBe("here");
  expect(way("/garage")).toBe("left");
  expect(way("/catalogue")).toBe("right");
  expect(way("/catalogue/svc-1", "the card")).toBe("on");
  expect(way("/book/svc-1")).toBe("up");
  expect(way("/catalogue/svc-1")).toBe("down");
  // Back shrinks into what was touched to come here.
  expect(t.way("/catalogue")).toEqual({ way: "back", touched: "the card" });
  expect(way("/catalogue")).toBe("here");
});
it("forms, bills and payments are sheets; places are not", () => {
  for (const p of ["/book/a", "/garage/add", "/invoice/AD-1", "/bookings/reschedule", "/membership/purchase", "(tabs)/quote-request", "/settings"]) expect(isSheet(p), p).toBe(true);
  for (const p of ["/", "/bookings", "/bookings/b1", "/catalogue/svc", "/membership", "/store", "/garage"]) expect(isSheet(p), p).toBe(false);
});
