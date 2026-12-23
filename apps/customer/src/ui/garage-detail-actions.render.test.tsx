import React from "react"; import { it, expect, vi } from "vitest"; import { create, act } from "react-test-renderer"; import { Pressable, Text } from "react-native"; import { GarageDetailActions } from "./GarageDetailActions";

it("shows two small icon buttons, each with a spoken name, a 44px target and its own action", async () => {
  const edit = vi.fn(), remove = vi.fn(); let r: any;
  await act(async () => { r = create(<GarageDetailActions onEdit={edit} onRemove={remove} />); });
  const buttons = r.root.findAllByType(Pressable);
  expect(buttons.map((b: any) => b.props.accessibilityLabel)).toEqual(["Edit vehicle", "Remove from garage"]);
  expect(r.root.findAllByType(Text)).toHaveLength(0);
  for (const b of buttons) expect(b.props.style({ pressed: false })).toMatchObject({ width: 44, height: 44 });
  await act(async () => buttons[0].props.onPress()); expect(edit).toHaveBeenCalledOnce(); expect(remove).not.toHaveBeenCalled();
  await act(async () => buttons[1].props.onPress()); expect(remove).toHaveBeenCalledOnce();
  await act(async () => r.unmount());
});
