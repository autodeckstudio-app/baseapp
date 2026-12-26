// Where a joined booking's online refund is sent: Razorpay live, a pretend one on the emulator.
import { getPaymentProvider, RazorpayProvider } from "./razorpay-provider.js";
import { RazorpayVisitRefundProtocol } from "./razorpay-visit-refund.js";
import type { VisitRefundPort } from "./visit-online-return.js";
import type { VisitRefundEvidence } from "./visit-online-return-state.js";

/** Emulator only: every refund is processed at once. */
export class MockVisitRefundPort implements VisitRefundPort {
  private readonly made = new Map<string, VisitRefundEvidence>();
  async create(input: Parameters<VisitRefundPort["create"]>[0]) {
    const id = `rfnd_mock_${input.referenceId}`;
    this.made.set(id, { id, paymentId: input.providerPaymentId, amountPaise: input.amountPaise, currency: "INR", referenceId: input.referenceId, status: "processed" });
    return { id };
  }
  async fetch(id: string) { return this.made.get(id); }
  async discover(referenceId: string, providerPaymentId: string) {
    return { complete: true, refunds: [...this.made.values()].filter((e) => e.referenceId === referenceId && e.paymentId === providerPaymentId) };
  }
}
const mockPort = new MockVisitRefundPort();

export function getVisitRefundPort(): VisitRefundPort {
  const provider = getPaymentProvider();
  return provider instanceof RazorpayProvider ? new RazorpayVisitRefundProtocol((request) => provider.refundRequest(request)) : mockPort;
}
