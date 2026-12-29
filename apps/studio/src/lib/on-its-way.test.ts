import { expect, it } from "vitest";
import { onItsWay } from "./on-its-way";

it("waits for every save, gives the newest version, and still knows it after the save has ended", async () => {
  const way = onItsWay();
  expect(await way.settled()).toBeUndefined();
  let arrive = (_: string) => {};
  void way.add(new Promise((ok) => { arrive = ok; }));
  void way.add(Promise.resolve("2026-12-29T10:00:02Z"));
  const waiting = way.settled();
  arrive("2026-12-29T10:00:01Z");
  expect(await waiting).toBe("2026-12-29T10:00:02Z");
  // The next tap can come before the live record shows this version.
  expect(await way.settled()).toBe("2026-12-29T10:00:02Z");
});
it("says when one did not save", async () => {
  const way = onItsWay();
  void way.add(Promise.resolve("2026-12-29T10:00:02Z")); void way.add(Promise.resolve(null));
  expect(await way.settled()).toBeNull();
  expect(await way.settled()).toBe("2026-12-29T10:00:02Z");
});
