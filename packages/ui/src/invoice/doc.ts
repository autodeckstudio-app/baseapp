// The AutoDeck invoice document: one layout for every invoice (single job or one visit), on screen and on A4.
// Pure: no React, no Firebase. It renders the issued snapshot only and never looks up today's prices or people.
import { amountInWords } from "./amount-words.js";
import { LOGO_HORIZONTAL_SVG, logoDataUri } from "../theme/index.js";

export type InvoiceDocStatus = "paid" | "issued" | "void" | "membership" | "draft";

/** Everything the page shows. Built from an issued snapshot by the job or visit adapter. */
export interface InvoiceDoc {
  number: string;
  issuedAt: string | null;
  status: InvoiceDocStatus;
  studio: { name: string; address: string; phone?: string | null };
  billedTo: string;
  vehicle: { name: string; plate: string } | null;
  lines: { name: string; quantity: number; unitPaise: number; totalPaise: number }[];
  subtotalPaise: number;
  discount: { label: string; paise: number } | null;
  /** Shown only when tax was charged. AutoDeck invoices carry no GST today, so normally null. */
  tax: { label: string; paise: number }[] | null;
  roundOffPaise: number;
  totalPaise: number;
  /** Services taken off after the bill was made, with what goes back for each. The billed total itself never changes. */
  takenOff?: { name: string; paise: number }[] | undefined;
  voidReason?: string | null | undefined;
  /** Part of it is paid already: what is still left. */
  leftPaise?: number | undefined;
  /** Older invoices issued before snapshots: shown as a copy, never as a verified original. */
  historical?: boolean;
}

export function inr(paise: number): string {
  return `${paise < 0 ? "-" : ""}\u20B9${(Math.abs(paise) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "Fifteen Thousand Rupees" becomes "Rupees Fifteen Thousand Only", the way Indian bills read. */
export function invoiceWords(paise: number): string {
  const w = amountInWords(paise).replace(/\s+Rupees?\b/, "").replace(/^Zero$/, "Zero");
  const [rupees, paisePart] = w.split(/\s+and\s+/);
  return `Rupees ${rupees}${paisePart ? ` and ${paisePart}` : ""} Only`;
}

const STATUS: Record<InvoiceDocStatus, { label: string; note: string }> = {
  paid: { label: "Paid", note: "Settled in full" },
  membership: { label: "Paid", note: "Covered by membership" },
  issued: { label: "Not paid", note: "To be paid at the studio or in the app" },
  void: { label: "Void", note: "Cancelled, not payable" },
  draft: { label: "Draft", note: "Not issued" },
};

const HISTORICAL = "A copy of an older bill. Some details may be missing.";

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Montserrat:wght@600&display=swap');
@page { size: A4 portrait; margin: 0; }
*{box-sizing:border-box}html,body{margin:0;padding:0}p,h1{margin:0}
body{--ink:#111214;--soft:#55585E;--faint:#8A8D93;--rule:#E4E4E2;--line:#111214;
 background:#fff;color:var(--ink);font:12.5px/1.55 Inter,Arial,sans-serif;font-variant-numeric:tabular-nums;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sheet{display:flex;flex-direction:column;max-width:794px;margin:0 auto;padding:56px 60px 40px;background:#fff}
.head{display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:22px;border-bottom:1px solid var(--line)}
.logo{width:150px;height:auto;display:block}
h1{font:600 22px/1 Montserrat,Arial,sans-serif;letter-spacing:.02em}
.label{font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--faint);font-weight:500;margin-bottom:6px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:32px;padding:26px 0}
.grid+.grid{padding-top:0}
.name{font-weight:600}
.soft{color:var(--soft)}
.meta{display:grid;grid-template-columns:auto 1fr;gap:4px 16px;margin:0}
.meta dt{color:var(--soft)}.meta dd{margin:0;text-align:right;font-weight:500}
.stamp{display:inline-block;font-size:10px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;padding:2px 8px;border:1px solid var(--ink);border-radius:3px}
.stamp.void{color:#9B2C1F;border-color:#9B2C1F}
.plate{letter-spacing:.08em;font-weight:600}
table.items{width:100%;border-collapse:collapse;margin-top:4px}
.items th{text-align:left;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--faint);font-weight:500;padding:0 0 9px;border-bottom:1px solid var(--line)}
.items td{padding:12px 0;border-bottom:1px solid var(--rule);vertical-align:top}
.items tr{break-inside:avoid}
.n,.items th.n{text-align:right;white-space:nowrap}
.i{width:30px;color:var(--faint)}.q{width:50px}.r{width:110px}.a{width:120px}
.s small{display:none;color:var(--soft);font-size:11px;margin-top:2px}
.end{display:grid;grid-template-columns:1fr 280px;gap:40px;margin-top:20px;align-items:start}
.sum div{display:flex;justify-content:space-between;gap:16px;padding:4px 0}
.sum div span{color:var(--soft)}.sum div b{font-weight:400}.sum .total b{font-weight:600}
.sum .total{margin-top:6px;padding-top:10px;border-top:1px solid var(--line);font-size:15px;font-weight:600}
.sum .total span{color:var(--ink)}
.words{font-weight:500}
.status{margin-top:16px;color:var(--soft)}
.void-note{margin-top:10px;color:#9B2C1F}
.copy{margin-top:10px;color:var(--soft);font-size:11px}
.spacer{flex:1;min-height:32px}
.foot{display:flex;justify-content:space-between;gap:24px;padding-top:14px;border-top:1px solid var(--rule);font-size:10.5px;color:var(--faint)}
.copy-footer{display:none}
@media print{.copy-footer{display:block;position:fixed;bottom:4mm;left:16mm;right:16mm;font-size:8px;color:var(--soft)}.sheet{width:210mm;height:297mm;max-width:none;padding:16mm 16mm 12mm}}
@media screen and (max-width:560px){
 .sheet{padding:28px 18px 24px}.logo{width:120px}h1{font-size:18px}
 .grid{grid-template-columns:1fr;gap:20px;padding:20px 0}
 .i,.q,.r{display:none}.s small{display:block}.a{width:auto}
 .end{grid-template-columns:1fr;gap:16px}.sum{order:-1}
 .foot{flex-direction:column;gap:4px}
}`;

/** The full HTML page. appearance only changes the frame on screen; the content is identical. */
export function renderInvoiceDoc(d: InvoiceDoc, appearance: "screen" | "print" = "print"): string {
  const date = d.issuedAt ? new Date(d.issuedAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "Not issued";
  const s = STATUS[d.status];
  const off = d.takenOff ?? [];
  const net = d.totalPaise - off.reduce((n, o) => n + o.paise, 0);
  const after = off.length ? off.map((o) => `<div><span>${esc(o.name)}, taken off</span><b>− ${inr(o.paise)}</b></div>`).join("") + `<div class="total"><span>New total</span><b>${inr(net)}</b></div>` : "";
  const part = d.leftPaise !== undefined && d.leftPaise < d.totalPaise ? `<div><span>Paid so far</span><b>${inr(d.totalPaise - d.leftPaise)}</b></div><div class="total"><span>Left to pay</span><b>${inr(d.leftPaise)}</b></div>` : "";
  const lines = d.lines.map((l, i) => `<tr><td class="i">${i + 1}</td><td class="s">${esc(l.name)}<small>${l.quantity} × ${inr(l.unitPaise)}</small></td><td class="n q">${l.quantity}</td><td class="n r">${inr(l.unitPaise)}</td><td class="n a">${inr(l.totalPaise)}</td></tr>`).join("");
  const rows = [
    `<div><span>Subtotal</span><b>${inr(d.subtotalPaise)}</b></div>`,
    d.discount && d.discount.paise ? `<div><span>${esc(d.discount.label)}</span><b>− ${inr(d.discount.paise)}</b></div>` : "",
    ...(d.tax ?? []).filter((t) => t.paise > 0).map((t) => `<div><span>${esc(t.label)}</span><b>${inr(t.paise)}</b></div>`),
    d.roundOffPaise ? `<div><span>Round off</span><b>${d.roundOffPaise < 0 ? "− " : ""}${inr(Math.abs(d.roundOffPaise))}</b></div>` : "",
  ].join("");
  const logo = logoDataUri(LOGO_HORIZONTAL_SVG);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(d.number)}</title><style>${CSS}</style></head><body class="${appearance}"><article class="sheet">
<header class="head"><img class="logo" src="${logo}" alt="AutoDeck"><h1>INVOICE</h1></header>
<section class="grid"><div><p class="label">From</p><p class="name">${esc(d.studio.name)}</p><p class="soft">${esc(d.studio.address)}</p>${d.studio.phone ? `<p class="soft">${esc(d.studio.phone)}</p>` : ""}</div>
<div><dl class="meta"><dt>Invoice no.</dt><dd>${esc(d.number)}</dd><dt>Date</dt><dd>${esc(date)}</dd><dt>Status</dt><dd><span class="stamp ${d.status}">${s.label}</span></dd></dl></div></section>
<section class="grid"><div><p class="label">Bill to</p><p class="name">${esc(d.billedTo || "Customer")}</p></div>${d.vehicle ? `<div><p class="label">Vehicle</p>${d.vehicle.name ? `<p>${esc(d.vehicle.name)}</p>` : ""}<p class="plate">${esc(d.vehicle.plate)}</p></div>` : ""}</section>
<table class="items"><thead><tr><th class="i">#</th><th>Description</th><th class="n q">Qty</th><th class="n r">Rate</th><th class="n a">Amount</th></tr></thead><tbody>${lines}</tbody></table>
<section class="end"><div><p class="label">Amount in words</p><p class="words">${esc(invoiceWords(net))}</p><p class="status">${esc(s.note)}.</p>${d.status === "void" && d.voidReason ? `<p class="void-note">Reason: ${esc(d.voidReason)}</p>` : ""}${d.historical ? `<p class="copy">${HISTORICAL}</p>` : ""}</div><div class="sum">${rows}<div class="total"><span>Total</span><b>${inr(d.totalPaise)}</b></div>${after}${part}</div></section>
<div class="spacer"></div>
<footer class="foot"><span>Thank you for choosing ${esc(d.studio.name)}.</span><span>This is a computer-generated invoice and needs no signature.</span></footer>
</article>${d.historical ? `<div class="copy-footer">${esc(d.number)} | ${HISTORICAL}</div>` : ""}</body></html>`;
}
