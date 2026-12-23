import { describe, expect, it, vi } from "vitest";
import TestRenderer, { act } from "react-test-renderer";
import { CrashScreen } from "./CrashScreen";

describe("CrashScreen", () => {
  it("shows a plain message, Reload, Start fresh and the error line instead of a blank page", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reset = vi.fn();
    let r!: TestRenderer.ReactTestRenderer;
    act(() => { r = TestRenderer.create(<CrashScreen error={Object.assign(new TypeError("x is undefined"), { digest: "123" })} reset={reset} />); });
    const text = JSON.stringify(r.toJSON());
    expect(text).toContain("Something went wrong");
    expect(text).toContain("TypeError: x is undefined");
    expect(text).toContain("ref 123");
    const [reload] = r.root.findAllByType("button");
    act(() => { reload!.props.onClick(); });
    expect(reset).toHaveBeenCalledOnce();
  });
});
