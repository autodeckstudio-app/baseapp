// Car history share link. The page is built on the server; the app only asks for it and shows it.
import { httpsCallable } from "firebase/functions";
import type { CarReport, CarReportLinkState } from "@autodeck/core";
import { functions } from "./firebase";

export async function getMyCarReportLink(vehicleId: string): Promise<CarReportLinkState> {
  return (await httpsCallable<{ vehicleId: string }, CarReportLinkState>(functions, "getMyCarReportLink")({ vehicleId })).data;
}

export async function setCarReportLink(vehicleId: string, share: boolean, showPrices: boolean): Promise<CarReportLinkState> {
  return (await httpsCallable<{ vehicleId: string; share: boolean; showPrices: boolean }, CarReportLinkState>(functions, "setCarReportLink")({ vehicleId, share, showPrices })).data;
}

export async function getCarReport(token: string): Promise<CarReport> {
  return (await httpsCallable<{ token: string }, CarReport>(functions, "getCarReport")({ token })).data;
}

/** The address a buyer opens. On the web it follows the site the customer is on (preview, local); elsewhere the live app. */
export function carReportUrl(token: string): string {
  const origin = (globalThis as { location?: { origin?: string } }).location?.origin;
  const base = origin && /^https?:\/\//.test(origin) ? origin : "https://app.autodeck.in";
  return `${base}/report/${token}`;
}

export function carReportErrorText(e: unknown): string {
  const code = (e as { code?: string } | null)?.code ?? "";
  if (code.endsWith("not-found")) return "This report link has expired or was turned off. Ask the owner for a new link.";
  if (code.endsWith("resource-exhausted")) return "Too many tries. Wait a minute and try again.";
  return "Could not open the report. Check your connection and try again.";
}
