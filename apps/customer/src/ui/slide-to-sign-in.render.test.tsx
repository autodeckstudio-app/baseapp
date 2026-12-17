/** The glass slide-to-sign-in on the web login: a slide, a tap or Enter all start sign-in once; a short drag does not. */
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { SlideToSignIn } from "@autodeck/ui/web";

const WIDTH = 346; // track width on a 390px phone; knob 52 + 12 padding leaves 282px of travel
const mount = (busy = false) => {
  const onGo = vi.fn();
  let r: any;
  act(() => { r = create(createElement(SlideToSignIn, { label: "Slide to continue with Google", busy, onGo }), { createNodeMock: () => ({ getBoundingClientRect: () => ({ width: WIDTH }), setPointerCapture: () => {} }) }); });
  const track = () => r.root.find((n: any) => n.props.role === "button");
  return { onGo, track, r };
};
const drag = (track: () => any, to: number) => {
  act(() => track().props.onPointerDown({ clientX: 0, pointerId: 1 }));
  act(() => track().props.onPointerMove({ clientX: to, pointerId: 1 }));
  act(() => track().props.onPointerUp({ clientX: to, pointerId: 1 }));
};

it("a full slide starts sign-in", () => { const { onGo, track } = mount(); drag(track, 260); expect(onGo).toHaveBeenCalledTimes(1); });
it("a short drag springs back without starting sign-in", () => { const { onGo, track } = mount(); drag(track, 90); expect(onGo).not.toHaveBeenCalled(); });
it("a plain tap also starts sign-in, so nobody is stuck if they do not slide", () => { const { onGo, track } = mount(); drag(track, 2); expect(onGo).toHaveBeenCalledTimes(1); });
it("Enter and Space work for keyboard users", () => {
  const { onGo, track } = mount();
  act(() => track().props.onKeyDown({ key: "Enter", preventDefault() {} }));
  act(() => track().props.onKeyDown({ key: " ", preventDefault() {} }));
  expect(onGo).toHaveBeenCalledTimes(2);
});
it("while busy it does nothing and says Google is opening", () => {
  const { onGo, track, r } = mount(true);
  drag(track, 260);
  act(() => track().props.onKeyDown({ key: "Enter", preventDefault() {} }));
  expect(onGo).not.toHaveBeenCalled();
  expect(track().props["aria-busy"]).toBe(true);
  expect(JSON.stringify(r.toJSON())).toContain("Opening Google");
});
it("is a named button", () => { const { track } = mount(); expect(track().props["aria-label"]).toBe("Slide to continue with Google"); expect(track().props.tabIndex).toBe(0); });
