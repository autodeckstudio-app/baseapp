import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CAR_LOOKS, carLook } from "@autodeck/core";
import { inPaint, workShot } from "./car-shots";

const PICTURES = ["front", "paint", "glass", "wheel", "cabin"] as const;

describe("the pictures on the Services pages", () => {
  it("shows the customer's own car in its own colour", () => {
    expect(workShot(carLook({ make: "Honda", model: "City", color: "Red" }), "paint")).toBe("/services/city-red-paint.webp");
    expect(workShot(carLook(null), "front")).toBe("/services/punch-white-front.webp");
  });
  it("keeps the car when another colour is tried on", () => expect(inPaint("roxx-black", "green")).toBe("roxx-green"));
  it("has a file for every car, colour and picture", () => {
    const missing = CAR_LOOKS.flatMap((look) => PICTURES.map((p) => workShot(look, p))).filter((f) => !existsSync(resolve(process.cwd(), `public${f}`)));
    expect(missing).toEqual([]);
  });
});
