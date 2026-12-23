import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { CheckUpNote } from "./check-up-note";

let r: ReactTestRenderer | undefined;
const save = vi.fn();
const box = () => r!.root.findAll((n) => typeof n.props.onChangeText === "function")[0]!;
const show = async (saved: string | null) => act(async () => { const el = <CheckUpNote saved={saved} onSave={save} />; if (r) r.update(el); else r = create(el); });
beforeEach(() => { vi.useFakeTimers(); save.mockClear(); r = undefined; });
afterEach(() => { act(() => r?.unmount()); vi.useRealTimers(); });

describe("check-up notes", () => {
  it("save once, a moment after the typing stops", async () => {
    await show(null);
    await act(async () => { box().props.onChangeText("Scr"); vi.advanceTimersByTime(300); box().props.onChangeText("Scratch"); vi.advanceTimersByTime(300); });
    expect(save).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(save.mock.calls).toEqual([["Scratch"]]);
  });
  it("save at once when the box or the page is left, and only when changed", async () => {
    await show("Old");
    await act(async () => { box().props.onBlur(); });
    expect(save).not.toHaveBeenCalled();
    await act(async () => { box().props.onChangeText(""); box().props.onBlur(); });
    expect(save.mock.calls).toEqual([[null]]);
    await act(async () => { box().props.onChangeText("Left mid-word"); r!.unmount(); });
    expect(save).toHaveBeenLastCalledWith("Left mid-word");
    r = undefined;
  });
  it("take a newer note from another phone, but never over typing", async () => {
    await show("A");
    await show("B");
    expect(box().props.value).toBe("B");
    await act(async () => { box().props.onChangeText("Mine"); });
    await show("C");
    expect(box().props.value).toBe("Mine");
  });
  it("no screen saves on an event browsers never send", () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx$/.test(e.name) && !/\.test\./.test(e.name) ? [path.join(dir, e.name)] : []));
    const apps = path.resolve(__dirname, "../../..");
    const bad = ["studio", "customer"].flatMap((a) => files(path.join(apps, a, "src"))).filter((f) => /onEndEditing=/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});
