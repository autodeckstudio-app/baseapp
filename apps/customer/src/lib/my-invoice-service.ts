import { httpsCallable } from "firebase/functions";
import { parseVisitInvoiceRead, type VisitInvoiceRead } from "@autodeck/core";
import { functions } from "./firebase";

export type MyInvoiceRef = { kind: "job" | "visit"; invoiceId: string };

/** The /invoice/<number> link carries only a number. The server finds which invoice it is, for this customer only. */
export async function findMyInvoice(invoiceNumber: string, call = httpsCallable<{ invoiceNumber: string }, MyInvoiceRef>(functions, "findMyInvoice", { timeout: 15000 })): Promise<MyInvoiceRef | null> {
  const number = invoiceNumber.trim().toUpperCase();
  if (!/^INV-\d{4}-\d{5,}$/.test(number)) return null;
  try {
    const { data } = await call({ invoiceNumber: number });
    if (!data || (data.kind !== "job" && data.kind !== "visit") || typeof data.invoiceId !== "string" || !data.invoiceId) throw Error("Invoice unavailable.");
    return data;
  } catch (e) {
    if ((e as { code?: string })?.code === "functions/not-found") return null;
    throw e;
  }
}

/** One issued visit invoice (one visit, one invoice). Visit invoices have no client read rule: the server checks ownership. */
export async function getMyVisitInvoice(invoiceId: string, call = httpsCallable<{ invoiceId: string }, unknown>(functions, "getVisitInvoice", { timeout: 15000 })): Promise<VisitInvoiceRead> {
  if (!/^vi_vr_[a-f0-9]{64}$/.test(invoiceId)) throw Error("Invoice unavailable.");
  const { data } = await call({ invoiceId });
  return parseVisitInvoiceRead(data);
}
