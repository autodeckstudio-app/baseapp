import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import { expect, it, vi } from "vitest";
vi.mock("@autodeck/ui/native", () => ({ useExperienceTheme: () => ({ name: "light", colors: {} }) }));
import { AppBarView } from "./AppBarView";
import { DockButton } from "./Dock";
import { Panel } from "./floor";
import { FreshPage, Ring, Rolling } from "./touches";

const show = async (el: React.ReactElement) => { let r!: ReactTestRenderer; await act(async () => { r = create(el); }); return r; };
const words = (r: ReactTestRenderer) => r.root.findAllByType(Text).map((t) => t.props.children).filter((c) => typeof c === "string");
const reels = (r: ReactTestRenderer) => r.root.findAll((n) => n.type === "i").map((n) => n.props.style.transform);

it("a price rolls only its figures and is read out as one amount", async () => {
  const at = { lineHeight: 23 };
  const r = await show(<Rolling text="₹2,100" style={at} />);
  expect(words(r)).toEqual(["₹2,100"]);
  expect(reels(r)).toEqual(["translateY(-20%)", "translateY(-10%)", "translateY(0%)", "translateY(0%)"]);
  await act(async () => { r.update(<Rolling text="₹600" style={at} />); });
  expect(words(r)).toEqual(["₹600"]);
  expect(reels(r)).toHaveLength(3);
  await act(async () => { r.update(<Rolling text="Price first" style={at} />); });
  expect(words(r)).toEqual(["Price first"]);
  expect(reels(r)).toHaveLength(0);
});

it("the main button says what it is doing, cannot be pressed twice, and shows a tick when it worked", async () => {
  const press = vi.fn(), r = await show(<DockButton label="Confirm booking" busy doing="Booking" onPress={press} />);
  expect(words(r)).toEqual(["Booking"]);
  expect(r.root.findByProps({ testID: "dock-main" }).props.disabled).toBe(true);
  await act(async () => { r.update(<DockButton label="See your bag" done onPress={press} />); });
  expect(words(r)).toEqual(["See your bag"]);
  expect(r.root.findByType(Ring).props.done).toBe(true);
});

it("rows arrive one after another only on the first opening of a page, and only when there is a list", async () => {
  const rows = (n: number) => <Panel>{Array.from({ length: n }, (_, i) => <Text key={i}>{`Row ${i}`}</Text>)}</Panel>;
  const moving = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.type === "string" && n.props["data-mv"] === "row").length;
  expect(moving(await show(<FreshPage.Provider value={true}>{rows(4)}</FreshPage.Provider>))).toBe(4);
  expect(moving(await show(<FreshPage.Provider value={false}>{rows(4)}</FreshPage.Provider>))).toBe(0);
  expect(moving(await show(<FreshPage.Provider value={true}>{rows(2)}</FreshPage.Provider>))).toBe(0);
});

it("the bag moves for an item that arrives, not for one already in it when the page opens", async () => {
  const bar = (n: number) => <AppBarView onBag={() => {}} inBag={n} />;
  const moves = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.type === "string" && n.props["data-mv"] === "bag").length;
  const r = await show(bar(1));
  expect(moves(r)).toBe(0);
  await act(async () => { r.update(bar(2)); });
  expect(moves(r)).toBe(1);
  expect(r.root.findByProps({ testID: "bar-bag" }).props.accessibilityLabel).toBe("Store, 2 in your bag");
});
