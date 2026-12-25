import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

// Bugs seen live at 390px: job cards stopped at about 80% width, the page sat inside a rounded
// frame with its own scrollbar, and the tab bar showed icons without names.
describe("studio phone layout contract", () => {
  it("Today stacks full width on a phone and stands in two columns only on a wide screen", () => {
    expect(read("app/(tabs)/index.tsx")).toContain("<FloorPage");
    const page = read("components/floor-kit.tsx");
    expect(page).toMatch(/contentContainerStyle=\{wide\s+\? \{ flexDirection: "row"/);
    expect(page).toMatch(/: \{ paddingBottom: BAR_SPACE, width: "100%"/);
  });
  it("the web canvas is full bleed on a phone (no frame inside the phone)", () => {
    const s = read("app/_layout.tsx");
    expect(s).toMatch(/top: phone \? 0 : 16/);
    expect(s).toMatch(/borderRadius: phone \? 0 : 44/);
  });
  it("the phone bar matches the customer app's size and layout, and every tab keeps a spoken name", () => {
    const s = read("app/(tabs)/_layout.tsx");
    for (const n of ["Today", "Floor", "Find", "Me"]) expect(s).toContain(`title: "${n}"`);
    expect(s).toMatch(/floating slim \/>/);
    // Four icons only: New car opens from Floor and Find.
    expect(s).toContain('{ index: "monogram", bays: "floor", lookup: "find", account: "me" }');
    expect(s).toContain('title: "New car", href: null');
  });
});
