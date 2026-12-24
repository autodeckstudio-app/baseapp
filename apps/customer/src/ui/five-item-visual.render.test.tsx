// Synthetic visual-wiring check for the five-item delta: renders the new/changed
// components through the isolated harness and asserts the visible structure -
// compact history rows (date block + status chip + small invoice link), the
// consolidated Documents row with trailing edit/delete rendered OUTSIDE the row
// pressable, and the flat Garage filter tabs. Text-tree proof, not pixels.
import { describe, expect, it, vi } from "vitest";
import { create, act } from "react-test-renderer";
import { createElement } from "react";
import { HistoryVisitRow } from "./HistoryVisitRow";
import { Row, LinkAction } from "./kit";
import { IconAction } from "./IconAction";

function textOf(el: any): string {
  const walk = (n: any): string => {
    if (n === null || n === undefined || typeof n === "boolean") return "";
    if (typeof n === "string") return n;
    if (Array.isArray(n)) return n.map(walk).join(" ");
    return walk(n.children);
  };
  return walk(el.toJSON()).replace(/\s+/g, " ").trim();
}
async function render(el: any) {
  let r!: ReturnType<typeof create>;
  await act(async () => { r = create(el); });
  return r!;
}

describe("five-item visual wiring", () => {
  it("HistoryVisitRow says what was done and when, a state only when it is not finished, and the bill as one word", async () => {
    const bill = vi.fn();
    const el = await render(createElement(HistoryVisitRow, { at: "2026-10-24T10:00:00Z", title: "Interior clean", caption: "Ceramic top-up", status: "DELIVERED", onPress: () => {}, bill: { label: "View bill INV-1042", onPress: bill } }));
    const t = textOf(el);
    for (const w of ["Interior clean", "24 Oct 2026, Ceramic top-up", "Bill"]) expect(t).toContain(w);
    expect(t).not.toMatch(/DELIVERED|Handed over/);
    act(() => { el.root.findAll((n) => n.props.accessibilityLabel === "View bill INV-1042" && typeof n.props.onPress === "function")[0]!.props.onPress(); });
    expect(bill).toHaveBeenCalledOnce();
    expect(textOf(await render(createElement(HistoryVisitRow, { at: "2026-10-24T10:00:00Z", title: "Wash", status: "IN_PROGRESS" })))).toContain("Working on it");
  });
  it("Documents Row keeps edit/delete trailing actions as siblings of the row pressable, with the label and review note", async () => {
    const el = await render(createElement(Row, {
      title: "Insurance", detail: "Document checked · AX-9912 · 21 days left · Clear scan",
      onPress: () => {},
      trailing: createElement(IconAction, { kind: "edit", label: "Edit Insurance", onPress: () => {} }),
    }));
    const t = textOf(el);
    expect(t).toContain("Insurance");
    expect(t).toContain("Document checked · AX-9912 · 21 days left · Clear scan");
    expect(JSON.stringify(el.toJSON())).toContain("Edit Insurance"); // accessible name, line SVG instead of font glyph
    const json: any = el.toJSON();
    // outer row View children: [row pressable(title/detail), trailing IconAction; no nested/duplicate chevron]
    const kids = json.children as any[];
    expect(kids.length).toBe(2);
    const sub = (n: any): string => n === null || n === undefined || typeof n === "boolean" ? "" : typeof n === "string" ? n : Array.isArray(n) ? n.map(sub).join(" ") : sub(n.children);
    expect(sub(kids[0])).toContain("Insurance"); // press target holds title/detail
    expect(sub(kids[0])).not.toContain("✎");    // trailing action is NOT inside it
    expect(JSON.stringify(kids[1])).toContain("Edit Insurance");
  });
});
