"use client";
// Bills page: every bill dated in one month, as one PDF or one spreadsheet.
import { useState } from "react";
import { FIRST_STUDIO_ID } from "@autodeck/core";
import { printInvoiceHtml } from "@autodeck/ui/invoice";
import { useAdminAuth } from "../lib/auth-context";
import { getServicesIncludingHidden } from "../lib/catalogue-service";
import { saveCsv } from "../lib/csv";
import { studioToday } from "../lib/format";
import { getMonthBills, monthBillsCsv, monthBillsHtml } from "../lib/month-bills";

export function MonthBillsDownload() {
  const { claims } = useAdminAuth();
  const now = studioToday().slice(0, 7);
  const [month, setMonth] = useState(now);
  const [busy, setBusy] = useState<"pdf" | "sheet" | null>(null);
  const [note, setNote] = useState("");
  if (claims?.role !== "admin") return null;

  async function run(kind: "pdf" | "sheet") {
    setBusy(kind); setNote("");
    try {
      const [bills, services] = await Promise.all([getMonthBills(claims!.studioId ?? FIRST_STUDIO_ID, month), getServicesIncludingHidden().catch(() => [])]);
      const count = bills.bills.length + bills.visitBills.length;
      if (!count) { setNote("No bills are dated in this month."); return; }
      const names = Object.fromEntries(services.map((s) => [s.id, s.name]));
      if (kind === "sheet") saveCsv(`autodeck-bills-${month}`, monthBillsCsv(bills, names));
      else printInvoiceHtml(monthBillsHtml(bills, names));
      setNote([
        `${count} ${count === 1 ? "bill" : "bills"} ready.`,
        kind === "pdf" ? "Choose Save as PDF in the print window." : "",
        bills.separateBills ? `${bills.separateBills} cancellation or transport ${bills.separateBills === 1 ? "bill is" : "bills are"} not in this file.` : "",
      ].filter(Boolean).join(" "));
    } catch (e) {
      setNote(e instanceof Error && e.message && !/^internal$/i.test(e.message) ? e.message : "The bills could not load. Check your internet and try again.");
    } finally { setBusy(null); }
  }

  return (
    <section className="ax-panel" aria-label="Download a month of bills" style={{ marginBottom: 16 }}>
      <h2 className="ax-close-h">Download a month of bills</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <input type="month" aria-label="Month" value={month} max={now} min="2024-01" onChange={(e) => { setMonth(e.target.value); setNote(""); }} style={{ minHeight: 44, width: "auto" }} />
        <button type="button" className="ax-button" disabled={!!busy || !month} onClick={() => void run("pdf")}>{busy === "pdf" ? "Preparing" : "All bills as PDF"}</button>
        <button type="button" className="ax-button" disabled={!!busy || !month} onClick={() => void run("sheet")}>{busy === "sheet" ? "Preparing" : "Spreadsheet"}</button>
      </div>
      {note ? <p className="ax-note" role="status">{note}</p> : null}
    </section>
  );
}
