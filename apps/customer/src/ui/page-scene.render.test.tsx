import React from "react"; import { it, expect, vi } from "vitest"; import { create, act } from "react-test-renderer"; import { Pressable } from "react-native";
const h = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("expo-router", () => ({ useRouter: () => ({ navigate: h.navigate }) }));
vi.mock("./kit", () => ({ SectionTitle: (p: any) => p.children, T: (p: any) => p.children }));
import { PageScene } from "./PageScene"; import { ExploreNext } from "./ExploreNext";

it("a page opens with its name, its live line and at most one action", async () => {
  const book = vi.fn(); let r: any;
  await act(async () => { r = create(<PageScene scene="bookings" title="Bookings" sub="2 coming up" action={{ label: "Book a service", onPress: book }} />); });
  const text = JSON.stringify(r.toJSON()); expect(text).toContain("2 coming up");
  await act(async () => r.root.findAllByType(Pressable)[0].props.onPress()); expect(book).toHaveBeenCalledOnce();
  await act(async () => r.update(<PageScene scene="bookings" title="Bookings" />));
  expect(r.root.findAllByType(Pressable)).toHaveLength(0);
  await act(async () => r.unmount());
});
it("each explore tile opens the page it names", async () => {
  let r: any; await act(async () => { r = create(<ExploreNext to={["garage", "club"]} />); });
  for (const b of r.root.findAllByType(Pressable)) await act(async () => b.props.onPress());
  expect(h.navigate.mock.calls.flat()).toEqual(["/(tabs)/repairs", "/(tabs)/membership"]);
  await act(async () => r.unmount());
});
