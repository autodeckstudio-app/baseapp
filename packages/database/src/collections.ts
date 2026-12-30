/**
 * Canonical Firestore collection paths for AutoDeck.
 * All paths are functions to enforce required parameters and prevent typos.
 * Multi-tenant: every operational collection requires tenantId to be passed.
 */

// Root collections
export const COLLECTIONS = {
  tenants: () => "tenants",
  /** First-party RUM beacons from the web apps. Server only (default-deny rules); never read by clients. */
  webVitals: () => "webVitals",
  customers: () => "customers",
  vehicles: () => "vehicles",
  // Tickets for the studio picture of a car, gone once it is made. Server only (default-deny rules).
  carPictures: () => "carPictures",
  // Cars and colours typed by hand because they were not on the list, for the office to add. Server only (default-deny rules).
  carRequests: () => "carRequests",
  // Tombstones for permanently deleted cars (doc id == old vehicleId); Cloud Functions write only.
  deletedVehicles: () => "deletedVehicles",
  bookings: () => "bookings",
  // Customer copy of each booking (doc id == bookingId), kept in sync by a Cloud Function and
  // cleaned of staff notes, staff ids and provider references. The customer app reads only this.
  customerBookings: () => "customerBookings",
  // Garage quotation drafts (doc id == bookingId). Staff and office read; Cloud Functions write only.
  quoteDrafts: () => "quoteDrafts",
  pickupRequests: () => "pickupRequests",
  // Server-only pickup fee quotes (getPickupQuote): default-deny rules, never read by clients.
  pickupQuotes: () => "pickupQuotes",
  // Server-only monthly routing-call counters (kill-switch). Default-deny rules.
  routingUsage: () => "routingUsage",
  accountDeletionRequests: () => "accountDeletionRequests",
  jobs: () => "jobs",
  approvals: () => "approvals",
  // Customer copy of each additional-work approval (doc id == approvalId), without staff ids.
  customerApprovals: () => "customerApprovals",
  // Staff-to-admin approval requests (distinct from customer additional-work approvals)
  adminApprovalRequests: () => "adminApprovalRequests",
  payments: () => "payments",
  // Customer copy of each payment (doc id == paymentId): no provider ids, counter references or staff ids.
  customerPayments: () => "customerPayments",
  // Staff-only attention items (reason code + references, no customer data). Cloud Function writes only.
  staffAlerts: () => "staffAlerts",
  invoices: () => "invoices",
  warranties: () => "warranties",
  // inspections/{jobId} — one per job (id == jobId), same pattern as warranties
  inspections: () => "inspections",
  memberships: () => "memberships",
  membershipPlans: () => "membershipPlans",
  services: () => "services",
  employees: () => "employees",
  attendance: () => "attendance",
  // staffAccessRequests/{uid} - a signed-in person asking the admin for studio access
  staffAccessRequests: () => "staffAccessRequests",
  // staffPins/{employeeId} - server-only: the hashed sign-in PIN and its lockout counters. No client rule.
  staffPins: () => "staffPins",
  expenses: () => "expenses",
  inventoryItems: () => "inventoryItems",
  inventoryTxns: () => "inventoryTxns",
  // Products we sell and buy from a vendor, counted in cars (doc id == serviceId). Office only: default-deny rules.
  productStock: () => "productStock",
  // productSupply/{tenantId}: per service, in stock or ordered for the car. Never a count. Read by functions only.
  productSupply: () => "productSupply",
  // Who we buy from. Office only: default-deny rules.
  vendors: () => "vendors",
  papers: () => "papers",
  // Customer copy of each car paper (doc id == paperId), without reviewer, staff notes or staff transcriptions.
  customerPapers: () => "customerPapers",
  dailyClosings: () => "dailyClosings",
  gallery: () => "gallery",
  stories: () => "stories",
  offers: () => "offers",
  jobMessages: () => "jobMessages",
  /** Gift-a-wash codes (hashed). Server only; rules deny all client access. */
  gifts: () => "gifts",
  /** Failed gift-code attempts per account and per network address, for the lockout. Server only. */
  giftAttempts: () => "giftAttempts",
  /** Server only (default-deny rules): the plain gift code, so a buyer who closed the app after paying can get it again. */
  giftSecrets: () => "giftSecrets",
  /** Server only (default-deny rules): one in-flight gift purchase per buyer, serializes concurrent createGift calls. */
  giftPurchaseSlots: () => "giftPurchaseSlots",
  carListings: () => "carListings",
  carLeads: () => "carLeads",
  studioConfig: () => "studioConfig",
  // Recovery snapshots written by purgeTestBookings BEFORE any test-data delete: full JSON of every removed doc. Server only.
  cleanupSnapshots: () => "cleanupSnapshots",
  auditLog: () => "auditLog",
  notifications: () => "notifications",
  // reviews/{bookingId} — one customer rating per completed booking (Cloud Function write only)
  reviews: () => "reviews",
  // customerMessages/{id} — customer and office app messages, both ways. Server only (callables); clients have no rule access.
  customerMessages: () => "customerMessages",
  bookingIntents: () => "bookingIntents",
  // invoiceCounters/{tenantId} — atomic invoice number counter (Admin SDK only)
  invoiceCounters: () => "invoiceCounters",
  // paymentEvents/{providerEventId} — idempotency guard for webhook/event deduplication
  // refundRequests/{requestId} — booking refund outbox: reservation -> provider -> projection
  refundRequests: () => "refundRequests",
  // paymentRefunds/pr_<paymentId>_<providerRefundId> — durable per-refund
  // identity ledger: one doc per provider refund, written transactionally
  // with its projection so the same refund can never be counted twice
  // across webhook event types, duplicate deliveries, or code paths.
  paymentRefunds: () => "paymentRefunds",
  paymentEvents: () => "paymentEvents",
  // shopRateLimits/{hashedKey} — shared abuse-limiter windows (server only)
  shopRateLimits: () => "shopRateLimits",
  // storeProducts/{id} — store items and prices, written by admin through functions only
  storeProducts: () => "storeProducts",
  // storeOrders/{id} — customer store orders, written through functions only
  storeOrders: () => "storeOrders",
  // storeSettings/{tenantId} — store open switch and delivery charge (functions only)
  storeSettings: () => "storeSettings",
  // storeCounters/{tenantId} — order number counter (functions only)
  storeCounters: () => "storeCounters",
  // carReportLinks/{sha256(token)} — car history share links, one live link per car (functions only)
  carReportLinks: () => "carReportLinks",
  // rateLimits/{tenantId__uid__action} — server-only fixed-window abuse counters
  rateLimits: () => "rateLimits",
  // bayLocks/{tenantId__studioId__bayId} — server-only deterministic-document
  // touch used to give Firestore's transaction conflict detection a
  // document-version-based signal for bay-assignment races. Firestore
  // transactions do NOT reliably detect a "phantom" conflict from a QUERY
  // whose result set changes due to a concurrent transaction's write
  // (confirmed empirically, Phase 7 hostile audit) — reading and writing a
  // query result alone is not sufficient to serialize two concurrent
  // callers racing for the same bay. Reading+writing this specific document
  // measurably reduces (empirically: ~50%→~10-15% failure rate under
  // adversarial back-to-back stress testing) that race, but does NOT fully
  // eliminate it — repeated stress-testing still shows occasional
  // double-assignment. This is a KNOWN, OPEN, documented gap requiring a
  // proper claim/lock document with a real lifecycle as follow-up work, not
  // a complete fix. See createBooking.ts's usage and the corresponding test
  // file comments for the full account. Never read directly for any other
  // purpose — it carries no meaningful data, only a version.
  bayLocks: () => "bayLocks",

  // Declared 13 Dec 2026 from what the code already reads and writes, so the
  // registry covers every collection (checked by scripts/checks/collections.mjs).
  bookingCancelIntents: () => "bookingCancelIntents",
  carListingSubmissions: () => "carListingSubmissions",
  carVisits: () => "carVisits",
  cashReconciliationAttempts: () => "cashReconciliationAttempts",
  cashReconciliations: () => "cashReconciliations",
  catalogueCustomerSnapshots: () => "catalogueCustomerSnapshots",
  catalogueDrafts: () => "catalogueDrafts",
  catalogueNativeDescriptionOperations: () => "catalogueNativeDescriptionOperations",
  catalogueNativeDescriptionReviews: () => "catalogueNativeDescriptionReviews",
  cataloguePanelOperations: () => "cataloguePanelOperations",
  cataloguePanelStates: () => "cataloguePanelStates",
  cataloguePublishLocks: () => "cataloguePublishLocks",
  cataloguePublishedVersions: () => "cataloguePublishedVersions",
  cataloguePublishes: () => "cataloguePublishes",
  catalogueRecoveryReviews: () => "catalogueRecoveryReviews",
  catalogueRuntimeQualifications: () => "catalogueRuntimeQualifications",
  catalogueSourceAccessLocks: () => "catalogueSourceAccessLocks",
  catalogueSourcePriceBaselines: () => "catalogueSourcePriceBaselines",
  catalogueSourcePriceImports: () => "catalogueSourcePriceImports",
  catalogueSourcePriceReviews: () => "catalogueSourcePriceReviews",
  catalogueSourceRegistries: () => "catalogueSourceRegistries",
  catalogueSourceRuntimeGates: () => "catalogueSourceRuntimeGates",
  claimChallenges: () => "claimChallenges",
  combinedManualReturns: () => "combinedManualReturns",
  consultApprovedDeltas: () => "consultApprovedDeltas",
  consultQuoteApprovals: () => "consultQuoteApprovals",
  customerUidBindings: () => "customerUidBindings",
  jobPerformedWork: () => "jobPerformedWork",
  jobStageCommands: () => "jobStageCommands",
  localVisitDecisionRetirements: () => "localVisitDecisionRetirements",
  membershipClaims: () => "membershipClaims",
  offlineReceipts: () => "offlineReceipts",
  offlineReturnObligations: () => "offlineReturnObligations",
  offlineReturnRecords: () => "offlineReturnRecords",
  pickupHandovers: () => "pickupHandovers",
  pushTokens: () => "pushTokens",
  salaries: () => "salaries",
  staffLeave: () => "staffLeave",
  servicePrivate: () => "servicePrivate",
  serviceQuoteJourneys: () => "serviceQuoteJourneys",
  staffDocumentUploads: () => "staffDocumentUploads",
  staffDocuments: () => "staffDocuments",
  visitBayReceipts: () => "visitBayReceipts",
  visitBillHeads: () => "visitBillHeads",
  visitBillOperations: () => "visitBillOperations",
  visitBills: () => "visitBills",
  visitCancellationChargeAttempts: () => "visitCancellationChargeAttempts",
  visitCancellationChargeInvoices: () => "visitCancellationChargeInvoices",
  visitCancellationChargeReceipts: () => "visitCancellationChargeReceipts",
  visitCancellationCharges: () => "visitCancellationCharges",
  visitCancellationReceipts: () => "visitCancellationReceipts",
  visitCancellationRestores: () => "visitCancellationRestores",
  visitCoveredCancellations: () => "visitCoveredCancellations",
  visitGiftCancellations: () => "visitGiftCancellations",
  visitHandovers: () => "visitHandovers",
  visitIntakeLocks: () => "visitIntakeLocks",
  visitIntakeRequests: () => "visitIntakeRequests",
  visitIntakes: () => "visitIntakes",
  visitInvoices: () => "visitInvoices",
  visitJoinReceipts: () => "visitJoinReceipts",
  visitOnlineApplications: () => "visitOnlineApplications",
  visitOnlineReceipts: () => "visitOnlineReceipts",
  visitProviderAttempts: () => "visitProviderAttempts",
  visitProviderCaptures: () => "visitProviderCaptures",
  visitProviderEvents: () => "visitProviderEvents",
  visitProviderHeads: () => "visitProviderHeads",
  visitProviderIngressReviews: () => "visitProviderIngressReviews",
  visitReceiptAttempts: () => "visitReceiptAttempts",
  visitReceipts: () => "visitReceipts",
  visitRefundIngress: () => "visitRefundIngress",
  visitRetainedTransportInvoices: () => "visitRetainedTransportInvoices",
  visitScheduleReceipts: () => "visitScheduleReceipts",
  visitServiceManualReturns: () => "visitServiceManualReturns",
  visitServiceOnlineReturnCaptures: () => "visitServiceOnlineReturnCaptures",
  visitServiceOnlineReturns: () => "visitServiceOnlineReturns",
  visitServiceProviderRefunds: () => "visitServiceProviderRefunds",
  visitServiceReturnApprovals: () => "visitServiceReturnApprovals",
  visitServiceReturnPlans: () => "visitServiceReturnPlans",
  visitServiceReturns: () => "visitServiceReturns",
  visitTransportClosures: () => "visitTransportClosures",
  visitTransportProgressReceipts: () => "visitTransportProgressReceipts",
  visitTransportRetentions: () => "visitTransportRetentions",
  workRecordReceipts: () => "workRecordReceipts",
  workTermSnapshots: () => "workTermSnapshots",
} as const;

// Subcollection paths
export const SUBCOLLECTIONS = {
  membershipUsage: (membershipId: string) => `memberships/${membershipId}/usage`,
  // Interior refresh records live apart from `usage`: see MembershipRefreshUsage.
  membershipRefreshUsage: (membershipId: string) => `memberships/${membershipId}/refreshUsage`,
  // jobPhotos: deferred capability (Phase 3F/3H audit) — job.statusHistory[]
  // is the embedded-array successor to the old jobStatusHistory subcollection
  // design, which has been removed; jobPhotos has no superseding mechanism
  // and is kept as the reserved path for that still-unbuilt capability.
  jobPhotos: (jobId: string) => `jobs/${jobId}/photos`,
  vehicleProtections: (vehicleId: string) => `vehicles/${vehicleId}/protections`,
  // Edit history of performed-work records and walk-in estimates.
  jobPerformedWorkRevisions: (jobId: string) => `jobPerformedWork/${jobId}/revisions`,
  visitIntakeRevisions: (intakeId: string) => `visitIntakes/${intakeId}/revisions`,
  // Command log of a garage quote journey.
  serviceQuoteJourneyActions: (journeyId: string) => `serviceQuoteJourneys/${journeyId}/actions`,
} as const;

// Collection-group ids: the last part of a subcollection path, for db.collectionGroup().
export const COLLECTION_GROUPS = {
  // vehicles/{id}/protections (index: tenantId + status, collection-group scope)
  protections: "protections",
} as const;

// Document paths
export const DOC_PATHS = {
  tenant: (tenantId: string) => `tenants/${tenantId}`,
  customer: (customerId: string) => `customers/${customerId}`,
  vehicle: (vehicleId: string) => `vehicles/${vehicleId}`,
  booking: (bookingId: string) => `bookings/${bookingId}`,
  job: (jobId: string) => `jobs/${jobId}`,
  approval: (approvalId: string) => `approvals/${approvalId}`,
  payment: (paymentId: string) => `payments/${paymentId}`,
  invoice: (invoiceId: string) => `invoices/${invoiceId}`,
  warranty: (warrantyId: string) => `warranties/${warrantyId}`,
  membership: (membershipId: string) => `memberships/${membershipId}`,
  membershipPlan: (planId: string) => `membershipPlans/${planId}`,
  membershipUsage: (membershipId: string, usageId: string) =>
    `memberships/${membershipId}/usage/${usageId}`,
  service: (serviceId: string) => `services/${serviceId}`,
  employee: (employeeId: string) => `employees/${employeeId}`,
  studioConfig: (studioId: string) => `studioConfig/${studioId}`,
  auditEntry: (entryId: string) => `auditLog/${entryId}`,
} as const;
