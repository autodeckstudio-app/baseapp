/** Where a customer opens their own invoice: the customer app, after signing in with their own account. */
export const CUSTOMER_INVOICE_BASE_URL = "https://app.autodeck.in/invoice";

/** The link the office sends a customer. It carries the invoice number only; the app checks the account on the server. */
export function customerInvoiceLink(invoiceNumber: string): string {
  return `${CUSTOMER_INVOICE_BASE_URL}/${encodeURIComponent(invoiceNumber.trim().toUpperCase())}`;
}

/** WhatsApp message for the office's "Send to customer". No staff names, no amounts beyond the total. */
export function customerInvoiceMessage(args: { invoiceNumber: string; totalPaise: number; studioName: string; /** Not paid yet: what is left. */ leftPaise?: number }): string {
  const words = (paise: number) => (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return `Your ${args.studioName} invoice ${args.invoiceNumber.trim().toUpperCase()} (₹${words(args.totalPaise)}) is ready. ${args.leftPaise ? `₹${words(args.leftPaise)} is left to pay. ` : ""}View and download it here: ${customerInvoiceLink(args.invoiceNumber)}`;
}

/** wa.me link: straight to the customer's chat when their number is known, else WhatsApp asks whom to send it to. */
export function whatsappToCustomer(text: string, phone?: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  const to = digits.length === 10 ? `91${digits}` : digits.length >= 11 ? digits : "";
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
