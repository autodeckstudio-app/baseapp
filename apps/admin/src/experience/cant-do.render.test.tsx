import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: unknown }) => <a {...(p as object)}>{children as never}</a> }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
import { CantDoPanel } from "./CantDoPanel";

const cars = [{ bookingId: "a", car: "Tata Nexon", sub: "Regular Wash" }, { bookingId: "b", car: "Kia Seltos", sub: "Ceramic" }];
const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
it("asks only the picked customers, and names the ones that could not be changed", async () => {
  const ask = vi.fn(async (ids: string[]) => ({ asked: ids.slice(1), left: [{ bookingId: ids[0]!, why: "The car is already here" }] }));
  let r!: ReactTestRenderer; await act(async () => { r = create(<CantDoPanel open dayLabel="Sat 26 Dec" cars={cars} onClose={() => undefined} ask={ask} />); });
  const go = () => r.root.findAllByType("button").at(-1)!;
  expect(go().props.children).toBe("Ask 2 customers for a new time");
  await act(async () => { r.root.findAllByType("input")[0]!.props.onChange({ target: { checked: false } }); });
  expect(go().props.children).toBe("Ask 1 customer for a new time");
  await act(async () => { r.root.findAllByType("input")[0]!.props.onChange({ target: { checked: true } }); });
  await act(async () => { go().props.onClick(); });
  expect(ask).toHaveBeenCalledWith(["a", "b"]);
  expect(text(r)).toContain("1 customer is asked"); expect(text(r)).toContain("Tata Nexon: The car is already here");
});
