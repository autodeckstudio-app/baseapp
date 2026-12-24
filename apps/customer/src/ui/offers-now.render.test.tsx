import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";
import { words } from "../../test/stubs/find";

const h = vi.hoisted(() => ({ size: [780, 1040] as [number, number] | null, go: vi.fn(), offers: [] as unknown[] }));
vi.mock("expo-router", async () => { const { useEffect } = await import("react"); return { useRouter: () => ({ navigate: h.go }), useFocusEffect: (f: () => void) => useEffect(f, [f]) }; });
vi.mock("../lib/offer-service", () => ({ getOffers: async () => h.offers }));
vi.mock("./FloatingObject", () => ({ FloatingObject: "FloatingObject" }));
import { Image } from "react-native";
import { OffersNow } from "./OffersNow";

const offer = { id: "o1", headline: "Monsoon coat", body: "Glass coating at a kinder price", cta: "See it", url: "https://x/y.webp", link: { kind: "service", serviceId: "menu-coat-glass" }, startsAt: "2026-12-01T00:00:00Z", endsAt: "2027-01-02T00:00:00Z", hidden: false };
async function show(size: [number, number] | null) {
  h.size = size;
  (Image as unknown as { getSize: unknown }).getSize = (_: string, ok: (w: number, x: number) => void, bad: () => void) => (h.size ? ok(...h.size) : bad());
  let r!: ReactTestRenderer;
  await act(async () => { r = create(<OffersNow />); });
  return r;
}
const card = (r: ReactTestRenderer) => { const b = r.root.findAll((n) => n.props.accessibilityRole === "button")[0]!; const s = b.props.style; return Object.assign({}, typeof s === "function" ? s({ pressed: false }) : s); };
const frame = (r: ReactTestRenderer) => { const s = picture(r)!.parent!.props.style; return { width: s.width, shape: Number(s.aspectRatio) }; };
const picture = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.accessibilityLabel === "Monsoon coat" && n.props.source)[0];

beforeEach(() => { h.offers = [offer]; h.go.mockClear(); });

it("stands a tall picture beside the words, whole", async () => {
  const r = await show([780, 1040]);
  expect(card(r).flexDirection).toBe("row");
  expect(picture(r)!.props.resizeMode).toBe("contain");
  expect(frame(r)).toEqual({ width: "116px", shape: 0.75 });
});
it("fills the top of the card with a wide picture at its own shape", async () => {
  const r = await show([1600, 900]);
  expect(card(r).flexDirection).toBe("column");
  expect(frame(r)).toEqual({ width: "100%", shape: 1600 / 900 });
});
it("keeps the words and the way on when the picture cannot load", async () => {
  const r = await show(null);
  expect(picture(r)).toBeUndefined();
  expect(words(r.toJSON())).toContain("Monsoon coat");
  await act(async () => { r.root.findAll((n) => n.props.accessibilityRole === "button")[0]!.props.onPress(); });
  expect(h.go).toHaveBeenCalledWith("/(tabs)/book/menu-coat-glass");
});
