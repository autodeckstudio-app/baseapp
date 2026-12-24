"use client";
// Money, month: every bill dated in that month, as one PDF or one spreadsheet.
import { useEffect, useState } from "react";
import { FIRST_STUDIO_ID } from "@autodeck/core";
import { printInvoiceHtml } from "@autodeck/ui/invoice";
import { useAdminAuth } from "../lib/auth-context";
import { getServicesIncludingHidden } from "../lib/catalogue-service";
import { saveCsv } from "../lib/csv";
import { Row, Rows, Sec } from "../experience/office-kit";
import { getMonthBills, monthBillsCsv, monthBillsHtml } from "../lib/month-bills";

export function MonthBillsDownload({ month }: { month: string }) {
  const { claims } = useAdminAuth();
  const [busy, setBusy] = useState<"pdf" | "sheet" | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => setNote(""), [month]);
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
    <Sec title="This month's bills">
      <Rows>
        <Row onPress={() => { if (!busy) void run("pdf"); }} title="All bills as PDF" sub="To print or send" end={busy === "pdf" ? "Preparing" : "Get"} />
        <Row onPress={() => { if (!busy) void run("sheet"); }} title="Spreadsheet" sub="For the accountant" end={busy === "sheet" ? "Preparing" : "Get"} />
      </Rows>
      {note ? <p className="of-soft" role="status">{note}</p> : null}
    </Sec>
  );
}
