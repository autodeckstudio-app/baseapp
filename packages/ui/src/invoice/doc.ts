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
  voidReason?: string | null | undefined;
  /** Older invoices issued before snapshots: shown as a copy, never as a verified original. */
  historical?: boolean;
}

export function inr(paise: number): string {
  return `\u20B9${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "Fifteen Thousand Rupees" becomes "Rupees Fifteen Thousand Only", the way Indian bills read. */
export function invoiceWords(paise: number): string {
  const w = amountInWords(paise).replace(/\s+Rupees?\b/, "").replace(/^Zero$/, "Zero");
  const [rupees, paisePart] = w.split(/\s+and\s+/);
  return `Rupees ${rupees}${paisePart ? ` and ${paisePart}` : ""} Only`;
}

const STATUS: Record<InvoiceDocStatus, { label: string; note: string }> = {
  paid: { label: "Paid", note: "Settled in full. Thank you." },
  membership: { label: "Membership", note: "Covered by your AutoDeck membership." },
  issued: { label: "Issued", note: "Payable at the studio." },
  void: { label: "Void", note: "This invoice was cancelled and is not payable." },
  draft: { label: "Draft", note: "Not issued yet." },
};

const HISTORICAL = "Historical copy - issuer or customer/vehicle details were not fully snapshotted. Not verified for PDF issuance.";

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Montserrat:wght@500;600;700&display=swap');
@page { size: A4 portrait; margin: 0; }
*{box-sizing:border-box}html,body{margin:0;padding:0}p,h1,h2,h3{margin:0}
body{--paper:#FBFAF7;--ink:#17181A;--soft:#5E6168;--faint:#8D9097;--rule:#E6E3DC;--tint:#F4F1EA;--orange:#EC8638;--orange-ink:#B5611F;
 background:var(--paper);color:var(--ink);font:13px/1.5 Inter,Arial,sans-serif;font-variant-numeric:tabular-nums;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sheet{position:relative;display:flex;flex-direction:column;max-width:794px;margin:0 auto;padding:44px 52px 36px;background:var(--paper);overflow:hidden}
.sheet:before{content:'';position:absolute;left:0;right:0;top:0;height:6px;background:var(--orange)}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:24px}
.logo{width:176px;height:auto;margin-top:6px}
.doc{text-align:right}
.kicker,.label,th{font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--faint);font-weight:500}
.num{font:600 22px/1.2 Montserrat,Arial,sans-serif;letter-spacing:-.01em;margin-top:6px}
.date{color:var(--soft);margin-top:4px}
.state{display:flex;align-items:center;gap:14px;margin:30px 0 26px;padding:14px 18px;background:var(--tint);border-radius:12px}
.stamp{font:700 11px/1 Montserrat,Arial,sans-serif;letter-spacing:.18em;text-transform:uppercase;padding:8px 12px;border-radius:7px;border:1.5px solid var(--ink);color:var(--ink)}
.stamp.paid,.stamp.membership{border-color:var(--orange);color:var(--orange-ink);background:#FDF1E7}
.stamp.void{border-color:#A4412D;color:#A4412D}
.state p{color:var(--soft)}
.parties{display:grid;grid-template-columns:1.2fr 1fr;gap:28px;padding-bottom:26px;border-bottom:1px solid var(--rule)}
.who{font:600 18px/1.3 Montserrat,Arial,sans-serif;letter-spacing:-.015em;margin-top:8px}
.car{font-weight:500;margin-top:8px}
.plate{display:inline-block;margin-top:8px;padding:4px 9px;border:1px solid var(--ink);border-radius:5px;font:600 11.5px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.12em}
table{width:100%;border-collapse:collapse;margin-top:22px}
th{text-align:left;padding:0 0 10px;border-bottom:1px solid var(--rule)}
th.n,td.n{text-align:right;white-space:nowrap}
td{padding:15px 0;border-bottom:1px solid var(--rule);vertical-align:top}
tr{break-inside:avoid}
td.i{width:34px;color:var(--faint);font:500 11px/1.9 ui-monospace,Menlo,Consolas,monospace}
td.s{padding-right:16px}.s b{font-weight:500}.s small{display:none;color:var(--soft);margin-top:4px}
td.q{width:56px}td.r{width:110px}td.a{width:120px;font-weight:600}
.money{display:grid;grid-template-columns:1fr 300px;gap:36px;margin-top:22px;align-items:start}
.words p{margin-top:8px;font-weight:500;line-height:1.55}
.sum>div:not(.total){display:flex;justify-content:space-between;gap:16px;padding:5px 0;color:var(--soft)}
.sum>div:not(.total) b{color:var(--ink);font-weight:500}
.total{display:flex;justify-content:space-between;align-items:baseline;gap:16px;margin-top:10px;padding:16px 18px;background:var(--ink);color:#fff;border-radius:12px}
.total span{font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#C9CBD0}
.total strong{font:700 26px/1 Montserrat,Arial,sans-serif;letter-spacing:-.02em;white-space:nowrap}
.void-note{margin-top:14px;color:#A4412D}
.copy{margin-top:14px;color:var(--soft);font-size:11px}
.spacer{flex:1;min-height:28px}
.foot{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;padding-top:22px;border-top:1px solid var(--rule)}
.tag{font:600 15px/1.35 Montserrat,Arial,sans-serif;letter-spacing:-.015em}.tag em{font-style:normal;color:var(--orange)}
.addr{margin-top:10px;color:var(--soft);font-size:11px;line-height:1.7}
.mark{font:600 10px/1 Montserrat,Arial,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:var(--orange-ink)}
.thanks{margin-top:18px;text-align:center;color:var(--faint);font-size:10.5px;letter-spacing:.04em}
.copy-footer{display:none}
@media print{.copy-footer{display:block;position:fixed;bottom:4mm;left:15mm;right:15mm;font-size:8px;color:var(--soft)}body{background:var(--paper)}.sheet{width:210mm;height:297mm;max-width:none;padding:14mm 15mm 11mm}}
@media screen and (max-width:560px){
 .sheet{padding:34px 20px 26px;border-radius:0}
 .top{flex-direction:column;gap:18px}.doc{text-align:left}.logo{width:150px}
 .state{margin:22px 0 20px;align-items:flex-start}
 .parties{grid-template-columns:1fr;gap:18px}
 th.q,th.r,td.q,td.r,td.i,th.i{display:none}.s small{display:block}
 td.a{width:auto}
 .money{grid-template-columns:1fr;gap:18px}.sum{order:-1}
 .total strong{font-size:22px}
 .foot{flex-direction:column;align-items:flex-start}
}`;

/** The full HTML page. appearance only changes the frame on screen; the content is identical. */
export function renderInvoiceDoc(d: InvoiceDoc, appearance: "screen" | "print" = "print"): string {
  const date = d.issuedAt ? new Date(d.issuedAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }) : "Not issued";
  const s = STATUS[d.status];
  const lines = d.lines.map((l, i) => `<tr><td class="i">${String(i + 1).padStart(2, "0")}</td><td class="s"><b>${esc(l.name)}</b><small>${l.quantity} × ${inr(l.unitPaise)}</small></td><td class="n q">${l.quantity}</td><td class="n r">${inr(l.unitPaise)}</td><td class="n a">${inr(l.totalPaise)}</td></tr>`).join("");
  const rows = [
    `<div><span>Subtotal</span><b>${inr(d.subtotalPaise)}</b></div>`,
    d.discount && d.discount.paise ? `<div><span>${esc(d.discount.label)}</span><b>− ${inr(d.discount.paise)}</b></div>` : "",
    ...(d.tax ?? []).filter((t) => t.paise > 0).map((t) => `<div><span>${esc(t.label)}</span><b>${inr(t.paise)}</b></div>`),
    d.roundOffPaise ? `<div><span>Round off</span><b>${d.roundOffPaise < 0 ? "− " : ""}${inr(Math.abs(d.roundOffPaise))}</b></div>` : "",
  ].join("");
  const logo = logoDataUri(LOGO_HORIZONTAL_SVG);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(d.number)}</title><style>${CSS}</style></head><body class="${appearance}"><article class="sheet">
<header class="top"><img class="logo" src="${logo}" alt="AutoDeck"><div class="doc"><p class="kicker">Invoice</p><p class="num">${esc(d.number)}</p><p class="date">${esc(date)}</p></div></header>
<section class="state"><span class="stamp ${d.status}">${s.label}</span><p>${esc(s.note)}</p></section>
<section class="parties"><div><p class="label">Billed to</p><p class="who">${esc(d.billedTo || "Customer")}</p></div>${d.vehicle ? `<div><p class="label">Vehicle</p>${d.vehicle.name ? `<p class="car">${esc(d.vehicle.name)}</p>` : ""}<span class="plate">${esc(d.vehicle.plate)}</span></div>` : ""}</section>
<table><thead><tr><th class="i"></th><th>Service</th><th class="n q">Qty</th><th class="n r">Rate</th><th class="n a">Amount</th></tr></thead><tbody>${lines}</tbody></table>
<section class="money"><div class="words"><p class="label">Amount in words</p><p>${esc(invoiceWords(d.totalPaise))}</p>${d.voidReason !== undefined && d.status === "void" ? `<p class="void-note">${d.voidReason ? `Reason: ${esc(d.voidReason)}` : ""}</p>` : ""}${d.historical ? `<p class="copy">${HISTORICAL}</p>` : ""}</div><div class="sum">${rows}<div class="total"><span>Total</span><strong>${inr(d.totalPaise)}</strong></div></div></section>
<div class="spacer"></div>
<footer class="foot"><div><p class="tag">Complete car care.<br><em>All under one roof.</em></p><p class="addr">${esc(d.studio.name)} · ${esc(d.studio.address)}<br>${d.studio.phone ? `${esc(d.studio.phone)} · ` : ""}@autodeck.studio</p></div><p class="mark">Considered care.</p></footer>
<p class="thanks">Thank you for choosing AutoDeck.</p>
</article>${d.historical ? `<div class="copy-footer">${esc(d.number)} | ${HISTORICAL}</div>` : ""}</body></html>`;
}
