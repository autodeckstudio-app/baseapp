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
