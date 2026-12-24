import React from "react";
import { act, create } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";
vi.mock("react-native", () => ({ View: (p: any) => React.createElement("View", p), Pressable: (p: any) => React.createElement("Pressable", { ...p, style: undefined }) }));
vi.mock("@autodeck/ui/native", () => ({ useExperienceTheme: () => ({ colors: { borderSubtle: "a", textSecondary: "b", textTertiary: "c", surface: "d" } }) }));
vi.mock("./kit", () => ({ SectionTitle: (p: any) => React.createElement("SectionTitle", p, p.children), Pane: (p: any) => React.createElement("Pane", p, p.children), T: (p: any) => React.createElement("T", p, p.children) }));
vi.mock("./NavIcon", () => ({ NavIcon: () => null }));
import { YouGroups } from "./YouGroups";

describe("You page groups", () => {
  it("shows each group title and opens the row's page on tap", async () => {
    const quotes = vi.fn(), help = vi.fn();
    let r: any;
    await act(async () => { r = create(<YouGroups groups={[{ title: "Bills, orders and gifts", rows: [{ key: "quotes", title: "Your quotes", value: "1 waiting", icon: "chat", onPress: quotes }] }, { title: "App", rows: [{ key: "help", title: "Help and the studio", icon: "call", onPress: help }] }]} />); });
    const kickers = r.root.findAll((n: any) => n.type === "SectionTitle").map((n: any) => n.props.children);
    expect(kickers).toEqual(["Bills, orders and gifts", "App"]);
    const row = r.root.find((n: any) => n.props.testID === "you-quotes" && n.type === "Pressable");
    expect(row.props.accessibilityLabel).toBe("Your quotes. 1 waiting");
    await act(async () => row.props.onPress());
    expect(quotes).toHaveBeenCalledOnce();
    expect(help).not.toHaveBeenCalled();
  });
});
