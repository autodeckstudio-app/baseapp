import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// One home per destination: bottom bar for the five tabs, the header bell for notifications,
// the You page for account pages and Help, and the Services search box for search.
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

describe("one menu map", () => {
  it("the You page does not repeat the header bell or a second search", () => {
    const you = read("app/(tabs)/profile.tsx");
    expect(you).not.toContain('key: "notifications"');
    expect(you).not.toContain('key: "search"');
    expect(you).toContain('key: "help"');
  });
  it("the signed-in header shows Help only to signed-out visitors", () => {
    expect(read("ui/AppBar.tsx")).toContain('onHelp={ready ? undefined : go("/(tabs)/help")}');
  });
});
