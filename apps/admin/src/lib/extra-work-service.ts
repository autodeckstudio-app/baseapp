import { httpsCallable } from "firebase/functions";
import type { ServiceJob } from "@autodeck/core";
import { functions } from "./firebase";

export interface AskDone { approvalId: string; asked: boolean; lessPaise?: number; refundPaise?: number; removalId?: string }

/** Office taps in what the customer said in person or on the phone. */
export async function answerExtraWork(approvalId: string, decision: "approved" | "rejected"): Promise<void> {
  await httpsCallable(functions, "respondToApproval")({ approvalId, decision, forCustomer: true });
}
/** A lower price is saved at once. Money already paid goes back after the refund is approved. */
export async function lowerTotal(jobId: string, lessPaise: number): Promise<AskDone> {
  return (await httpsCallable<object, AskDone>(functions, "createApproval")({ jobId, lessPaise })).data;
}
/** They said yes to a higher price already, before paying anything online: the main work simply costs more. */
export async function raiseAgreed(job: Pick<ServiceJob, "id" | "priceBreakdown">, amountPaise: number, reason: string): Promise<void> {
  const { basePrice, scopeAdjustment } = job.priceBreakdown;
  await httpsCallable(functions, "setJobPrices")({ jobId: job.id, mainPaise: basePrice + scopeAdjustment + amountPaise, ...(reason.length >= 3 ? { reason } : {}) });
}
/** More to pay needs the customer's yes. `amountPaise` is before tax. */
export async function askForMore(jobId: string, reason: string, amountPaise: number): Promise<AskDone> {
  return (await httpsCallable<object, AskDone>(functions, "createApproval")({ jobId, reason, lines: [{ kind: "labour", label: reason.slice(0, 80), amountPaise }] })).data;
}
