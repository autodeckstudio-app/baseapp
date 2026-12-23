import { expect, it } from "vitest";
import { fitPhoto, shrinkPhoto } from "../../../../packages/ui/src/web/shrink-photo";

it("fits the long side to 1600 and never enlarges", () => {
  expect(fitPhoto(4000, 3000)).toEqual({ width: 1600, height: 1200 });
  expect(fitPhoto(3000, 4000)).toEqual({ width: 1200, height: 1600 });
  expect(fitPhoto(800, 600)).toEqual({ width: 800, height: 600 });
});
it("keeps the photo as it is when it cannot be redrawn", async () => {
  const photo = new Blob(["x"]);
  expect(await shrinkPhoto(photo)).toBe(photo);
});
