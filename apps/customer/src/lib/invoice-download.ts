// "Download PDF" on the web. Two routes, best first:
// 1. The server already made this bill's PDF (pdfStatus "ready"): fetch a 10-minute private link and open it.
//    On Android Chrome that downloads the file.
// 2. No server PDF (older bills, or server PDFs switched off): open the bill in its own tab with a
//    "Save as PDF" bar, and open the print sheet there. The old hidden-frame print often did nothing on Android.
// The tab is opened at the tap itself (before any network wait) so the browser does not block it as a pop-up.
import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";
import { brand } from "@autodeck/ui/tokens";
import { printInvoiceHtml } from "./invoice-display";

type Win = { document: { open: () => void; write: (s: string) => void; close: () => void }; location: { replace: (u: string) => void }; closed?: boolean };
type Opener = { open: (url: string, target: string) => Win | null };

/** Private, short-lived link to the server-made PDF of a classic invoice. */
export async function getInvoicePdfUrl(invoiceId: string): Promise<string> {
  const { data } = await httpsCallable<{ invoiceId: string }, { url: string; expiresInSeconds: number }>(functions, "getInvoicePdfUrl", { timeout: 15000 })({ invoiceId });
  if (!data || typeof data.url !== "string") throw Error("Bill PDF unavailable.");
  const url = new URL(data.url);
  if (url.protocol !== "https:" || url.username || url.password) throw Error("Bill PDF unavailable.");
  return data.url;
}

const WAITING = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Preparing your bill</title><body style="font:16px system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh;background:${brand.canvasDeep};color:${brand.textPrimary}">Preparing your bill...</body>`;

/** The bill as its own page: a Save as PDF bar on screen (hidden when printing) and the print sheet opened once it has loaded. */
export function printablePage(html: string): string {
  const bar = `<div class="ad-save-bar" style="position:sticky;top:0;z-index:9;display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 16px;background:${brand.ink};color:${brand.onInk};font:14px system-ui,sans-serif"><span>Choose <b>Save as PDF</b> in the print sheet.</span><button type="button" onclick="window.print()" style="min-height:44px;padding:0 16px;border:0;border-radius:22px;background:${brand.accent};color:${brand.textOnAccent};font:600 15px system-ui,sans-serif">Save as PDF</button></div>`;
  const style = `<style>@media print{.ad-save-bar{display:none!important}}</style>`;
  const script = `<script>(function(){var go=function(){setTimeout(function(){window.print()},300)};if(document.fonts&&document.fonts.ready)document.fonts.ready.then(go,go);else window.addEventListener('load',go)})()</script>`;
  const withStyle = html.includes("</head>") ? html.replace("</head>", `${style}</head>`) : style + html;
  const withBar = /<body[^>]*>/.test(withStyle) ? withStyle.replace(/<body[^>]*>/, (m) => m + bar) : bar + withStyle;
  return withBar.includes("</body>") ? withBar.replace("</body>", `${script}</body>`) : withBar + script;
}

/** Runs from the button's tap. Returns which route was used. */
export async function downloadInvoiceWeb(html: string, serverPdf: (() => Promise<string>) | null, opener: Opener | undefined = (globalThis as unknown as { window?: Opener }).window): Promise<"pdf" | "print" | "inline"> {
  const w = opener?.open("", "_blank") ?? null;
  if (!w) { printInvoiceHtml(html); return "inline"; }
  w.document.open(); w.document.write(WAITING); w.document.close();
  if (serverPdf) {
    try { const url = await serverPdf(); if (!w.closed) w.location.replace(url); return "pdf"; }
    catch { /* fall through to the printable copy */ }
  }
  if (w.closed) return "print";
  w.document.open(); w.document.write(printablePage(html)); w.document.close();
  return "print";
}
