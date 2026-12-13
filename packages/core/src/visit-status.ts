// One visit, two status fields (standard: one write path per fact).
//
// The job status is authoritative for everything after the car is booked in.
// The booking status mirrors it at two moments only, and only through
// bookingStatusAfterJob, which advanceJobStatus applies in the same
// transaction as the job move:
//   job VEHICLE_RECEIVED -> booking ACTIVE
//   job DELIVERED        -> booking COMPLETED
// Before arrival the booking owns its own status (PENDING hold, CONFIRMED,
// EXPIRED, CANCELLED); cancel paths cancel the job and the booking together.
import { BOOKING_STATUS_TRANSITIONS, JOB_STATUS_TRANSITIONS } from "./constants.js";
import type { BookingStatus } from "./types/booking.js";
import type { JobStatus } from "./types/job.js";


/** The booking status a job move writes, or null when the booking does not change. */
export function bookingStatusAfterJob(nextJobStatus: JobStatus): BookingStatus | null {
  if (nextJobStatus === "VEHICLE_RECEIVED") return "ACTIVE";
  if (nextJobStatus === "DELIVERED") return "COMPLETED";
  return null;
}

export function isJobTransition(from: JobStatus, to: JobStatus): boolean {
  return (JOB_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

export function isBookingTransition(from: BookingStatus, to: BookingStatus): boolean {
  return (BOOKING_STATUS_TRANSITIONS[from] ?? []).includes(to);
}
