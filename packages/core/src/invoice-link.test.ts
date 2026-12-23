import { describe, it, expect } from "vitest";
import { customerInvoiceLink, customerInvoiceMessage, whatsappToCustomer } from "./invoice-link";

describe("customer invoice link", () => {
  it("points at the customer app, never at Admin", () => {
    expect(customerInvoiceLink(" inv-2026-00025 ")).toBe("https://app.autodeck.in/invoice/INV-2026-00025");
    expect(customerInvoiceMessage({ invoiceNumber: "INV-2026-00025", totalPaise: 1_500_000, studioName: "AutoDeck" }))
      .toBe("Your AutoDeck invoice INV-2026-00025 (₹15,000) is ready. View and download it here: https://app.autodeck.in/invoice/INV-2026-00025");
  });
  it("opens the customer's chat when the number is known", () => {
    expect(whatsappToCustomer("hi", "98986 79711")).toBe("https://wa.me/919898679711?text=hi");
    expect(whatsappToCustomer("hi", "+91 98986 79711")).toBe("https://wa.me/919898679711?text=hi");
    expect(whatsappToCustomer("hi", null)).toBe("https://wa.me/?text=hi");
  });
});
