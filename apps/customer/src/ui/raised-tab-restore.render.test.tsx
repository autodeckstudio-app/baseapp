import React from "react";
import { act, create } from "react-test-renderer";
import { expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ emitTabPressed: vi.fn(), navigate: vi.fn(), emit: vi.fn(() => ({ defaultPrevented: false })) }));
vi.mock("../lib/i18n", () => ({ useLang: () => ({ t: (s: string) => s }) }));
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
vi.mock("react-native", () => ({
  Platform: { OS: "web" },
  Text: (p: any) => React.createElement("text", p),
  View: (p: any) => React.createElement("view", p),
  Pressable: (p: any) => React.createElement("pressable", p),
}));
vi.mock("@autodeck/ui/native", () => ({
  useReduceTransparency: () => false,
  Monogram: () => null, NAV_BAR: { side: 8 }, NavLamp: () => null,
  emitTabPressed: h.emitTabPressed, navGlass: () => ({}),
}));
vi.mock("./NavIcon", () => ({ NavIcon: () => null }));
vi.mock("./touches", () => ({ mv: () => ({}) }));
import { RaisedTabBar } from "./RaisedTabBar";

it("resumes a different tab; only reselecting the current tab resets its route and scroll", async () => {
  const routes = [{ key: "home", name: "index" }, { key: "services", name: "catalogue" }];
  let root!: ReturnType<typeof create>;
  await act(async () => {
    root = create(<RaisedTabBar state={{ index: 0, routes }}
      descriptors={{ home: { options: { title: "Home" } }, services: { options: { title: "Services" } } }}
      icons={{ index: "home", catalogue: "services" }}
      navigation={{ navigate: h.navigate, emit: h.emit }} />);
  });
  const buttons = root.root.findAllByType("pressable" as any);
  await act(async () => buttons[1]!.props.onPress());
  expect(h.navigate).toHaveBeenLastCalledWith("catalogue");
  expect(h.emitTabPressed).not.toHaveBeenCalled();
  await act(async () => buttons[0]!.props.onPress());
  expect(h.navigate).toHaveBeenLastCalledWith("index", { screen: "index", params: { cat: undefined, brand: undefined, need: undefined } });
  expect(h.emitTabPressed).toHaveBeenCalledTimes(1);
  expect(h.emitTabPressed).toHaveBeenCalledWith("index");
  h.emit.mockReturnValueOnce({ defaultPrevented: true });
  await act(async () => buttons[1]!.props.onPress());
  expect(h.navigate).toHaveBeenCalledTimes(2);
  await act(async () => root.unmount());
});
