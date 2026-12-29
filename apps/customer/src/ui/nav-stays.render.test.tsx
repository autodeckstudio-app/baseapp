import { act, create } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";
const page = vi.hoisted(() => ({ open: true }));
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return { useFocusEffect: (run: () => (() => void) | undefined) => { const open = page.open; useEffect(() => (open ? run() : undefined), [run, open]); } };
});
import { navCovered } from "../lib/nav-scroll";
import { Dock } from "./Dock";

const bar = (step: boolean) => <Dock price={null} main={{ label: "Book", onPress: () => undefined }} step={step} />;
beforeEach(() => { page.open = true; });

it("a page's own bar leaves the navigation where it is", async () => {
  let el!: ReturnType<typeof create>;
  await act(async () => { el = create(bar(false)); });
  expect(navCovered()).toBe(false);
  await act(async () => el.unmount());
});

it("a step hides the navigation, and it is back as soon as another page opens", async () => {
  let el!: ReturnType<typeof create>;
  await act(async () => { el = create(bar(true)); });
  expect(navCovered()).toBe(true);
  // The page stays in the app behind the next one: only its focus is gone.
  page.open = false;
  await act(async () => el.update(bar(true)));
  expect(navCovered()).toBe(false);
  await act(async () => el.unmount());
});
