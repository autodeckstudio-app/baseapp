import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

export type SetJobPricesInput = {
  jobId: string;
  reason: string;
  mainPaise?: number;
  addOns?: { id: string; pricePaise: number }[];
  extras?: { approvalId: string; unitPaise: number }[];
};

export async function setJobPrices(input: SetJobPricesInput): Promise<{ jobId: string; awaitingCustomer?: boolean }> {
  const fn = httpsCallable<SetJobPricesInput, { jobId: string; awaitingCustomer?: boolean }>(functions, "setJobPrices");
  return (await fn(input)).data;
}
