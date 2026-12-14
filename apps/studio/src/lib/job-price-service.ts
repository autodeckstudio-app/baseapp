import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

export type SetJobPricesInput = {
  jobId: string;
  reason: string;
  mainPaise?: number;
  addOns?: { id: string; pricePaise: number }[];
  extras?: { approvalId: string; unitPaise: number }[];
};

export async function setJobPrices(input: SetJobPricesInput): Promise<{ jobId: string }> {
  const fn = httpsCallable<SetJobPricesInput, { jobId: string }>(functions, "setJobPrices");
  return (await fn(input)).data;
}

/** The client never sends a total, a duration or a service name. pricePaise is the typed main-line price; omit it to use the catalogue price. */
export type ChangeJobServiceInput = {
  jobId: string;
  serviceId: string;
  reason: string;
  expectedUpdatedAt: string;
  pricePaise?: number;
};

export async function changeJobService(input: ChangeJobServiceInput): Promise<{ jobId: string; serviceId: string; totalAmount: number }> {
  const fn = httpsCallable<ChangeJobServiceInput, { jobId: string; serviceId: string; totalAmount: number }>(functions, "changeJobService");
  return (await fn(input)).data;
}
