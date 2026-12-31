import type { AuditLog, Booking, Customer, Invoice, Membership, Notification, Payment, Protection, ServiceJob, Vehicle, Warranty } from "@autodeck/core";

/** Everything the one-customer page shows. */
export interface CustomerData {
  customer: Customer;
  vehicles: Vehicle[];
  bookings: Booking[];
  jobs: ServiceJob[];
  memberships: Membership[];
  payments: Payment[];
  invoices: Invoice[];
  notifications: Notification[];
  audit: AuditLog[];
  warranties: Warranty[];
  protections: Array<Protection & { vehicleId: string }>;
}
