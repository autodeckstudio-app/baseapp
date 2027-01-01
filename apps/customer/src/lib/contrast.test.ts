vi.mock('react-native',()=>({Platform:{OS:'web'}}));
import {applyCustomerWorld}from'./customer-world';
import { worldHall, worldStage } from '@autodeck/ui/tokens';
import {vi, describe, expect, it } from "vitest";
import { applyCustomerRaisedTheme, nightColors } from "../../../../packages/ui/src/theme/colors";

applyCustomerRaisedTheme();applyCustomerWorld(); // the palette the customer app really runs with

const lin = (v: number) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const lum = (hex: string) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };

// A pane is white glass over the live hall, so words are checked on the pane with the darkest thing behind it, on a field, and on the page itself.
const over = (pane: string, back: number) => { const [r, g, b, a] = pane.match(/[\d.]+/g)!.map(Number) as [number, number, number, number]; return "#" + [r, g, b].map((v) => Math.round(v * a + back * (1 - a)).toString(16).padStart(2, "0")).join(""); };
const SURFACES = [over(worldStage.panel, 0), over(worldStage.panel, 255), worldStage.field, worldStage.sunk, worldHall.canvas];

describe("text contrast meets WCAG AA (4.5:1)", () => {
  for (const s of SURFACES) {
    for (const key of ["textPrimary", "textSecondary", "textTertiary", "accentStrong", "danger"] as const) it(`${key} on ${s}`, () => { expect(ratio(nightColors[key], s)).toBeGreaterThanOrEqual(4.5); });
    for (const key of ["word", "done", "danger", "soft"] as const) it(`stage ${key} on ${s}`, () => { expect(ratio(worldStage[key], s)).toBeGreaterThanOrEqual(4.5); });
  }
});
