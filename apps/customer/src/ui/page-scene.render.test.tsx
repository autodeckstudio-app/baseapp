import React from "react"; import { it, expect, vi } from "vitest"; import { create, act } from "react-test-renderer"; import { Pressable } from "react-native";
const h = vi.hoisted(() => ({ navigate: vi.fn(), reduced: false }));
vi.mock("expo-router", () => ({ useRouter: () => ({ navigate: h.navigate }) }));
vi.mock("./kit", () => ({ SectionTitle: (p: any) => p.children, T: (p: any) => p.children }));
vi.mock("../lib/reduce-motion", () => ({ useReduceMotion: () => h.reduced }));
import { PageScene } from "./PageScene"; import { ExploreNext } from "./ExploreNext";

it("a scene shows its name, live line and one action, and stays still when less motion is asked for", async () => {
  const book = vi.fn(); let r: any;
  await act(async () => { r = create(<PageScene scene="bookings" title="Bookings" sub="2 coming up" action={{ label: "Book a service", onPress: book }} />); });
  const text = JSON.stringify(r.toJSON()); expect(text).toContain("2 coming up"); expect(text).toContain("film-photo");
  await act(async () => r.root.findAllByType(Pressable)[0].props.onPress()); expect(book).toHaveBeenCalledOnce();
  h.reduced = true; await act(async () => r.update(<PageScene scene="bookings" title="Bookings" />));
  expect(JSON.stringify(r.toJSON())).not.toContain("film-photo"); expect(r.root.findAllByType(Pressable)).toHaveLength(0);
  await act(async () => r.unmount());
});
it("each explore tile opens the page it names", async () => {
  let r: any; await act(async () => { r = create(<ExploreNext to={["garage", "club"]} />); });
  for (const b of r.root.findAllByType(Pressable)) await act(async () => b.props.onPress());
  expect(h.navigate.mock.calls.flat()).toEqual(["/(tabs)/repairs", "/(tabs)/membership"]);
  await act(async () => r.unmount());
});
