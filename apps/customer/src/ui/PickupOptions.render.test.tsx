import React from "react";
import { act, create } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { PickupOptions } from "./PickupOptions";

it("one way is always chosen, and only the chosen way shows the server's fee", async () => {
  const change = vi.fn();
  let r: any;
  await act(async () => { r = create(<PickupOptions value={null} onChange={change} />); });
  const ways = () => r.root.findAll((n: any) => n.props.accessibilityRole === "radio" && typeof n.props.onPress === "function");
  const on = () => [...new Set(ways().filter((n: any) => n.props.accessibilityState.selected).map((n: any) => n.props.accessibilityLabel))];
  expect(on()).toEqual(["I bring it"]);
  expect(JSON.stringify(r.toJSON())).not.toContain("\u20b9");
  const both = ways().find((n: any) => n.props.accessibilityLabel === "Pick it up and drop it back");
  await act(async () => both.props.onPress());
  expect(change).toHaveBeenLastCalledWith("both");
  await act(async () => r.update(<PickupOptions value="both" price={"\u20b9300"} onChange={change} />));
  expect(on()).toEqual(["Pick it up and drop it back"]);
  expect(JSON.stringify(r.toJSON()).split("\u20b9300")).toHaveLength(2);
  await act(async () => ways()[0].props.onPress());
  expect(change).toHaveBeenLastCalledWith(null);
});
