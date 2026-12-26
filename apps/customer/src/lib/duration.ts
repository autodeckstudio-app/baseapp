import { formatDuration } from "@autodeck/core";
export { formatDuration };

/** Booking confirm and booking detail: "~" prefix; a day or more stays "~N hrs of service time" as before (service time, not calendar time). */
export function formatServiceTime(minutes: number): string {
  if (minutes < 24 * 60) return `~${formatDuration(minutes)}`;
  return `~${Math.round(minutes / 60)} hrs of service time`;
}
