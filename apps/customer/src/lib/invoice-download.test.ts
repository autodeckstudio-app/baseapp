import { beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ inline: vi.fn() }));
vi.mock("./firebase", () => ({ functions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => async () => ({ data: {} }) }));
vi.mock("./invoice-display", () => ({ printInvoiceHtml: h.inline }));
import { downloadInvoiceWeb, printablePage } from "./invoice-download";

const BILL = "<html><head><title>Bill</title></head><body class=\"screen\"><article>BILL</article></body></html>";
function fakeTab() {
  const writes: string[] = [];
  const tab = { closed: false, document: { open: vi.fn(), write: (s: string) => { writes.push(s); }, close: vi.fn() }, location: { replace: vi.fn() } };
  return { tab, writes, opener: { open: vi.fn(() => tab) } };
}
beforeEach(() => vi.clearAllMocks());

it("opens the server PDF when the bill has one", async () => {
  const { tab, opener } = fakeTab();
  const route = await downloadInvoiceWeb(BILL, async () => "https://storage.example/bill.pdf?sig=1", opener);
  expect(route).toBe("pdf");
  expect(opener.open).toHaveBeenCalledWith("", "_blank");
  expect(tab.location.replace).toHaveBeenCalledWith("https://storage.example/bill.pdf?sig=1");
});

it("falls back to the printable bill when the server PDF fails", async () => {
  const { tab, writes, opener } = fakeTab();
  const route = await downloadInvoiceWeb(BILL, async () => { throw Error("not ready"); }, opener);
  expect(route).toBe("print");
  expect(tab.location.replace).not.toHaveBeenCalled();
  expect(writes.at(-1)).toContain("Save as PDF");
  expect(writes.at(-1)).toContain("BILL");
});

it("without a server PDF, shows the bill with a Save as PDF bar and opens the print sheet", async () => {
  const { writes, opener } = fakeTab();
  expect(await downloadInvoiceWeb(BILL, null, opener)).toBe("print");
  expect(writes.at(-1)).toContain("window.print()");
});

it("if the browser blocks the new tab, prints in place as before", async () => {
  expect(await downloadInvoiceWeb(BILL, null, { open: () => null })).toBe("inline");
  expect(h.inline).toHaveBeenCalledWith(BILL);
});

it("the Save as PDF bar never appears on the printed page", () => {
  const page = printablePage(BILL);
  expect(page).toContain("@media print{.ad-save-bar{display:none!important}}");
  expect(page.indexOf("ad-save-bar\"")).toBeGreaterThan(page.indexOf("<body"));
  expect(page.indexOf("<script>")).toBeLessThan(page.indexOf("</body>"));
});
