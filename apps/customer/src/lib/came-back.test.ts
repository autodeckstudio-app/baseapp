import { afterEach, expect, it, vi } from "vitest";
import { onCameBack } from "./came-back";

afterEach(() => vi.unstubAllGlobals());

it("reads again when the page is seen again, not when it is hidden, and stops when told", () => {
  const page = Object.assign(new EventTarget(), { visibilityState: "hidden" });
  vi.stubGlobal("document", page);
  const read = vi.fn(), stop = onCameBack(read), change = () => page.dispatchEvent(new Event("visibilitychange"));
  change(); expect(read).not.toHaveBeenCalled();
  page.visibilityState = "visible"; change(); expect(read).toHaveBeenCalledTimes(1);
  stop(); change(); expect(read).toHaveBeenCalledTimes(1);
});
it("does nothing where there is no page", () => { vi.stubGlobal("document", undefined); expect(() => onCameBack(() => {})()).not.toThrow(); });
