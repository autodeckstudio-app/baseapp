import React from "react"; import { it, expect, vi } from "vitest"; import { create, act } from "react-test-renderer"; import { Pressable } from "react-native";
vi.mock("../lib/imagery", () => ({ homeScenes: { gift: 1, handover: 2, giftBox: 3 } }));
const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock("../lib/reduce-motion", () => ({ useReduceMotion: () => motion.reduced }));
import { HomeMore } from "./HomeMore";

const press = (r: any, label: string) => act(async () => r.root.findAllByType(Pressable).find((b: any) => b.props.accessibilityLabel === label).props.onPress());
it("gift, buy and sell each open their own page, and the count of cars is the real one", async () => {
  const gift = vi.fn(), buy = vi.fn(), sell = vi.fn(); let r: any;
  await act(async () => { r = create(<HomeMore onGift={gift} onBuyCar={buy} onSellCar={sell} carsForSale={3} gutter={16} />); });
  await press(r, "Gift a wash"); await press(r, "Buy or sell a car"); await press(r, "Sell your car");
  for (const f of [gift, buy, sell]) expect(f).toHaveBeenCalledOnce();
  expect(JSON.stringify(r.toJSON())).toContain("3 cars for sale now");
  await act(async () => r.update(<HomeMore onGift={gift} onBuyCar={buy} carsForSale={0} gutter={16} />));
  expect(JSON.stringify(r.toJSON())).not.toContain("for sale now");
  await act(async () => r.unmount());
});
it("has no movement when the customer asked for less, and no empty section", async () => {
  let r: any; motion.reduced = true;
  await act(async () => { r = create(<HomeMore onGift={() => {}} carsForSale={0} gutter={16} />); });
  expect(JSON.stringify(r.toJSON())).not.toContain("film-photo");
  await act(async () => r.update(<HomeMore carsForSale={0} gutter={16} />)); expect(r.toJSON()).toBeNull();
  motion.reduced = false; await act(async () => r.unmount());
});
