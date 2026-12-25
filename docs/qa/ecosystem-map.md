# AutoDeck ecosystem map (QA)

Mapped from the code on `staging` (8 Dec 2026). Three apps, one backend:

| Part | Folder | Signs in with | Reads | Writes |
| --- | --- | --- | --- | --- |
| Customer | `apps/customer` | Google | own bookings, payments, invoices, notifications, inspections (Firestore rules); jobs through `getCustomerJobs` only | Cloud Functions only |
| Studio (staff) | `apps/studio` | Mobile + PIN (`staffPinSignIn`) | jobs, bookings, customers, studio settings for the tenant | Cloud Functions only |
| Admin (owner) | `apps/admin` | Owner's Google account only | everything in the tenant, plus audit log (Price changes) | Cloud Functions only |
| Backend | `functions` | | 292 exported functions, Firestore rules, Storage rules | |

Status words used below:

- **Covered**: an existing test in the repo asserts it (emulator suite, green on staging CI run 48027256724).
- **QA test**: a new ZZ-QA test asserts it (PR #144). Result: see `run-results.md`.
- **Untested**: no automated test asserts it yet.
- **Broken**: a test or code reading shows it is wrong today (see `proposed-fixes.md`).

## 1. Customer app

| Area | Screens (route) | Buttons, forms, statuses | Backend |
| --- | --- | --- | --- |
| Sign in | `/(auth)/login`, `welcome`, `setup`, `claim`, `staff` | Continue with Google, profile setup, claim a walk-in record with a code | `setupCustomerProfile`, `resolveClaims`, `claimCustomerRecord` |
| Home | `/(tabs)/index` | live job card with 4 stages (Car received, Work started, Final checks, Ready), Approve extra work | `getCustomerJobs`, `respondToApproval` |
| Services journey | `/services`, `catalogue/index` (category), `catalogue/brands` (brand), `catalogue/[id]` (product), `catalogue/enquiry` | car size chips (Hatchback, Sedan, SUV, Compact SUV, MUV / XUV), options, add-ons, price per size | `getServiceCatalogue`, `calculateServicePrice` |
| Booking | `book/[serviceId]`, `book/confirm` | date, time, extras, pay at studio or 20% advance online, pickup and drop | `getAvailability`, `createBooking`, `requestAdvancePayment`, `getPickupQuote` |
| Bookings | `bookings/index`, `bookings/[id]`, `reschedule`, `inspection`, `invoice` | statuses Pending, Confirmed, Checked in, In progress, Quality check, Ready for pickup, Delivered, Cancelled; Cancel, Reschedule, Notes row | `cancelBooking`, `requestBookingReschedule`, `getInvoicePdfUrl` |
| Cars | `garage/index`, `garage/[id]`, `garage/add`, `garage/history`, `cars/*` | add car, photos, documents (RC, insurance, PUC), protection, archive | `createVehicle`, `updateVehicle`, `archiveVehicle`, `publishVehiclePhoto`, `createMyProtection` |
| Documents | `garage/[id]` documents tab, `profile` licence | upload, view | `issueLicensePhotoUploadUrl`, `publishLicensePhoto`, `getPrivateFileUrl` |
| Warranty | `garage/[id]` protection | warranty cards from invoices | reads `warranties` |
| Quotes | `quotes`, `quote-request` | quote lines, Approve, Decline | `getServiceQuotes`, `respondToBookingQuote`, `updateServiceQuote` |
| Approvals | `approvals/[id]` | extra work Approve or Decline | `respondToApproval` |
| Payments | booking page, advance modal | pay online (Razorpay), pay at studio | `initiatePayment`, `createCheckoutOrder`, `verifyCheckoutPayment` |
| Invoices | `invoice/[number]`, `bookings/invoice` | PDF | `getInvoicePdfUrl`, `getVisitInvoicePdfUrl` |
| Pickups | Pickup card on booking | request pickup, drop or both, studio note | `requestPickupDrop`, reads `pickupRequests` |
| Notifications | `notifications/index` | Price updated, booking, quote, approval notices | `markNotificationRead` |
| Membership | `membership/*` | plans, purchase, usage, history | `getMembershipPlans`, `purchaseMembership`, `getMembershipUsage` |

## 2. Studio app (staff)

| Area | Screen | Buttons, forms, statuses | Backend |
| --- | --- | --- | --- |
| Today | `(tabs)/index` | today's cars by stage, My day actions, floor pulse | `getStudioJobs`, `getExpectedVisits` |
| Jobs board | `(tabs)/jobs/_layout`, `jobs/[id]` | Work, Money, Office tabs; stage taps Checked in, In progress, Quality check, Ready for pickup, Delivered; Arrived - standby; Send back for rework | `advanceJobStatus`, `standbyBooking`, `assignBay` |
| Bays | `(tabs)/bays` | bay board, Move into a bay, Confirm bay change, release | `assignBay`, `releaseCompletedBay`, `moveVisitBay` |
| Calendar | `(tabs)/calendar` | day view, Reschedule | `getStudioJobs`, `rescheduleBooking` |
| Pickups | `(tabs)/pickups` | Confirm, Decline, agreed times, handover | `updatePickupRequest`, `pickupHandover` |
| Lookup | `lookup/index`, `lookup/customer/[id]`, `lookup/vehicle/[id]` | find by phone or plate | Firestore reads |
| Walk-in onboarding | `(tabs)/walkin` | new or existing customer, car, car size (STAFF_SEGMENTS), service, bay or waiting area, price preview | `createWalkinCustomer`, `createVehicle`, `calculateServicePrice`, `createWalkinJob` |
| Inspection | `jobs/inspection/[jobId]` | checklist per service, rating, damage notes, photos | `startInspection`, `updateInspection`, `issueInspectionPhotoUploadUrl`, `finalizeInspection` |
| Job card per service | Ticks on the car's page, team by team; what film or coating was fitted | Garage, studio and one bill side by side, filled from the ticks | `saveJobWork` |
| Checklists per service | Final check on job page | tick and untick, who and when | `saveJobFinalChecks` |
| Add services | job page, Request Approval | extra work to customer | `createApproval` |
| Garage quotation | `GarageQuotation`, `(tabs)/service-quotes` | quote lines, findings, send to office | `submitQuoteDraft` |
| Price edit pencil | `JobPriceEditor` | main line, add-ons, approved extras, reason | `setJobPrices` |
| Change service | `JobServiceEditor` (studio job page, admin job header) | new service, new price, reason; before work and payment only | `changeJobService` |
| Record payment | `RecordPaymentFields` | Cash (staff), UPI (office confirms) | `recordManualPayment`, `confirmManualPayment`, `recordOfflineReceipt` |
| Customer pays later | job page | ask the office; hand over after a yes | `requestAdminApproval`, `advanceJobStatus` |
| Handover | Delivery confirm, declaration | Mark delivered | `advanceJobStatus` |
| Car arrival | `jobs/arrive/[jobId]`, `(tabs)/check-in` | check-in code scan, photo, km, marks, Car is here | `saveCarArrival`, `saveCarReadyPhoto`, `issueCarPhotoUploadUrl`, `advanceJobStatus` |
| Me: report a problem | `(tabs)/account` | Send to office | `requestAdminApproval` |
| Attendance | `(tabs)/account` | check in, break, check out | `checkInAttendance`, `startAttendanceBreak`, `checkOutAttendance` |
| Memberships | `(tabs)/memberships` | sell at counter, confirm payment | `createWalkinMembership`, `confirmMembershipPayment` |

## 3. Admin app (office)

| Area | Route | Main actions | Backend |
| --- | --- | --- | --- |
| Bookings calendar | `/bookings`, `/bookings/[id]` | view, cancel, reschedule | `adminCancelBooking`, `rescheduleBooking` |
| Books on behalf of customer | `/customers/[id]/book` | service, car, date, time, Note (optional) | `createBooking` with `onBehalfOfCustomerId` |
| Customer pays later | `/jobs/[id]`, `/office-requests`, `/payments` | allow or take back; list of money to collect with call and WhatsApp | `setPayLater` |
| Payments and refunds | `/payments` | confirm UPI, refunds | `confirmManualPayment`, `initiateRefund`, `settleManualRefund` |
| Customers | `/customers`, `/customers/[id]` | cars, documents, notifications | `updateVehicle`, `createVehicle` |
| Memberships | `/memberships` | plans, sell, upgrade, refund | `createMembershipPlan`, `adminUpgradeMembership`, `cancelMembership` |
| Pricing and catalogue | `/services`, `/menu`, `/garage-prices` | drafts, Review and publish | `saveCatalogueDraft`, `publishManagedCatalogue` |
| Inventory | `/inventory` | items, stock moves | `addInventoryItem`, `recordInventoryTxn` |
| Reports | `/daily-close`, `/reports` | office report, money | `getOfficeReport`, `getAccountantMoney` |
| Daily close | `/daily-close` | close the day | `getDailyClose`, `performDailyClose` |
| Staff | `/staff`, `/attendance` | add, role, deactivate, documents | `addStaffMember`, `updateStaffRole` |
| Gifts | from customer and payments pages | gift wash, payment link | `gift`, `requestGiftPaymentLink` |
| Approvals | `/office-requests` | staff requests | `respondToAdminApproval` |
| Price changes log | `/price-changes` | every job price edit, who and why | reads `auditLog` where action is `job.price_overridden` |
| Quotes | `/service-quotes` | send or return garage quotes, answer by phone | `decideQuoteDraft`, `officeAnswerQuote` |
| Jobs | `/jobs`, `/jobs/[id]` | stage, price edit, payment | same as Studio |
| Past service | `/invoices/past` | enter a past job and invoice | `createPastService` |

## 4. Links between the apps

| # | Action in one app | What changes in the others | Status |
| --- | --- | --- | --- |
| L1 | Admin books on behalf of a customer | Studio Today and Calendar show the job; customer sees the booking and price | QA test (C1, C2, X1) |
| L2 | Admin reschedules | Studio Calendar moves it; customer booking date changes | QA test (C4) |
| L3 | Admin note on book-on-behalf | Customer booking page shows it as "Notes" | Broken? QA-03, owner decision |
| L4 | Customer books | Studio Today and Calendar, Admin bookings | Covered (booking.emulator suites) |
| L5 | Staff walk-in | Customer sees it in their app if they have an account | QA test (D13 for a walk-in who registers later) |
| L6 | Staff taps a stage | Customer live card moves through the 4 stages | QA test (X1), Covered (stage-command) |
| L7 | Staff or admin edits a price | Only that job and booking change; admin alert; Price changes row; customer "Price updated" | QA test (B1 to B7, X1) |
| L8 | Price edit and the catalogue | Catalogue and other jobs unchanged | QA test (B1, X1) |
| L9 | Staff drafts a garage quote | Office sees it to send or return | QA test (D3, D10), Covered (garage-quote-draft) |
| L10 | Office sends a quote | Customer sees it with Approve and Decline | QA test (D3), browser test (Scenario B) |
| L11 | Customer approves or declines | Studio can start work and take payment, or not | QA test (D3, D7, D8) |
| L12 | Staff records cash | Invoice on all three apps | QA test (D3, X1) |
| L13 | Staff tries UPI | Refused; office records or confirms | QA test (D4) |
| L14 | Inspection photos and damage notes | Customer reads the inspection | QA test (D2, F6) |
| L15 | Studio checklist | Customer sees which checks are done (when, not who) | QA test (F1 to F4), Covered (customer projection) |
| L16 | Pickup request by customer | Studio Pickups Confirm or Decline; customer sees the studio note | Covered (pickup-confirm-decline) |
| L17 | Admin catalogue publish | Studio and Customer menus and prices | QA test (A1 to A6) |
| L18 | Membership sold at counter | Customer membership screen | Covered (membership suites) |
| L19 | Cancellation and refund | Customer sees cancelled and the refund | Covered (booking-cancel-money, money-refund); QA test (F8) |
| L20 | Admin price alerts | Should be admin only; staff can read them today | Broken: QA-02 |
| L21 | Every function an app calls exists in the backend | | QA test (contract, passing) |
| L22 | Callables reachable on live (IAM invoker) and CORS for uploads | | Untested automatically; live read-only browser checks ready, need saved logins |

## 5. Backend functions called from the apps

Generated from the source (`httpsCallable(functions, "<name>")`).

| Backend function | Admin | Studio | Customer |
| --- | --- | --- | --- |
| `calculateServicePrice` | yes | yes | yes |
| `createVehicle` | yes | yes | yes |
| `getAvailability` | yes | yes | yes |
| `getMembershipUsage` | yes | yes | yes |
| `getRetainedTransportList` | yes | yes | yes |
| `getServiceCatalogue` | yes | yes | yes |
| `getServiceQuotes` | yes | yes | yes |
| `getVisitInvoicePdfUrl` | yes | yes | yes |
| `initiatePayment` | yes | yes | yes |
| `offerWalkinVisitIntake` | yes | yes | yes |
| `prepareWalkinVisitIntake` | yes | yes | yes |
| `publishLicensePhoto` | yes | yes | yes |
| `publishVehiclePhoto` | yes | yes | yes |
| `rescheduleBooking` | yes | yes | yes |
| `respondToWalkinVisitIntake` | yes | yes | yes |
| `updateServiceQuote` | yes | yes | yes |
| `updateVisitRequest` | yes | yes | yes |
| `advanceJobStatus` | yes | yes |  |
| `archiveVehicle` | yes |  | yes |
| `completeVisitHandover` | yes | yes |  |
| `confirmManualPayment` | yes | yes |  |
| `confirmMembershipPayment` | yes | yes |  |
| `createBooking` | yes |  | yes |
| `createWalkinCustomer` | yes | yes |  |
| `createWalkinMembership` | yes | yes |  |
| `executeRetainedTransport` | yes | yes |  |
| `getExpectedVisits` | yes | yes |  |
| `getMyMemberships` | yes | yes |  |
| `getPrivateFileUrl` | yes |  | yes |
| `getStaffDocument` | yes | yes |  |
| `getStaffJobWorkCoverage` | yes | yes |  |
| `getStaffVisitBill` | yes | yes |  |
| `getVisitBayOptions` | yes | yes |  |
| `getVisitCoordinationRequests` |  | yes | yes |
| `getVisitJoinOptions` | yes | yes |  |
| `getVisitScheduleReview` | yes | yes |  |
| `getWorkRecordReceipt` | yes | yes |  |
| `joinVisit` | yes | yes |  |
| `listCarListings` | yes |  | yes |
| `moveVisitBay` | yes | yes |  |
| `prepareVisitBill` | yes | yes |  |
| `recordJobPerformedWork` | yes | yes | Older visits only; new visits use `saveJobWork` |
| `recordManualPayment` | yes | yes |  |
| `recordOfflineReceipt` | yes | yes |  |
| `recordVisitReceipt` | yes | yes |  |
| `registerPushToken` | yes |  | yes |
| `releaseVisitBay` | yes | yes |  |
| `reportJobDelay` | yes | yes |  |
| `rescheduleVisit` | yes | yes |  |
| `restoreVehicle` | yes |  | yes |
| `reviewRetainedTransport` | yes | yes |  |
| `saveJobFinalChecks` | yes | yes |  |
| `saveJobWork` | yes | yes |  |
| `setJobPrices` | yes | yes |  |
| `changeJobService` | yes | yes |  |
| `settleMembershipCoveredJob` | yes | yes |  |
| `setupCustomerProfile` |  | yes | yes |
| `standbyBooking` | yes | yes |  |
| `startVisitHandover` | yes | yes |  |
| `updatePickupRequest` | yes | yes |  |
| `updateVehicle` | yes |  | yes |
| `updateVisitCoordinationRequest` |  | yes | yes |
| `activateMembership` | yes |  |  |
| `addGalleryImage` | yes |  |  |
| `addHoliday` | yes |  |  |
| `addInventoryItem` | yes |  |  |
| `adminCancelBooking` | yes |  |  |
| `adminRequestPickupDrop` | yes |  |  |
| `adminSaveListing` | yes |  |  |
| `adminSellGift` | yes |  |  |
| `adminUpgradeMembership` | yes |  |  |
| `approveListingPhoto` | yes |  |  |
| `assignBay` |  | yes |  |
| `cancelAccountDeletion` |  |  | yes |
| `cancelApproval` |  | yes |  |
| `cancelBooking` |  |  | yes |
| `cancelMembership` | yes |  |  |
| `cancelStartedJob` | yes |  |  |
| `cancelVisitService` | yes |  |  |
| `cancelWalkinJob` |  | yes |  |
| `claimCustomerRecord` |  |  | yes |
| `createApproval` |  | yes |  |
| `createCheckoutOrder` |  |  | yes |
| `createExpense` | yes |  |  |
| `createGift` |  |  | yes |
| `createMembershipPlan` | yes |  |  |
| `createMyProtection` |  |  | yes |
| `createPastService` | yes |  |  |
| `createProtection` | yes |  |  |
| `createService` | yes |  |  |
| `createWalkinJob` |  | yes |  |
| `decideBookingRescheduleRequest` | yes |  |  |
| `decideQuoteDraft` | yes |  |  |
| `deleteExpense` | yes |  |  |
| `deleteGalleryImage` | yes |  |  |
| `deleteMyPaper` |  |  | yes |
| `deleteStory` | yes |  |  |
| `deleteVehicle` |  |  | yes |
| `discardCatalogueDraft` | yes |  |  |
| `expressInterest` |  |  | yes |
| `finalizeInspection` |  | yes |  |
| `finalizeMyPaper` |  |  | yes |
| `finishManagedCatalogueRecovery` | yes |  |  |
| `getAccountantMoney` | yes |  |  |
| `getCashReconciliationReview` | yes |  |  |
| `getCatalogueDescriptionStatus` | yes |  |  |
| `getCatalogueDrafts` | yes |  |  |
| `getCustomerJobs` |  |  | yes |
| `getDailyClose` | yes |  |  |
| `getEmployeeAttendance` | yes |  |  |
| `getGiftCode` |  |  | yes |
| `getInvoicePdfUrl` | yes |  |  |
| `getManagedCataloguePublishStatus` | yes |  |  |
| `getMyListingSubmission` |  |  | yes |
| `getMyVisitBill` |  |  | yes |
| `getMyVisitRequests` |  |  | yes |
| `getMyVisitReview` |  |  | yes |
| `getNoShowResolution` | yes |  |  |
| `getOfficeReport` | yes |  |  |
| `getOfflineReceiptReview` | yes |  |  |
| `getPickupHandover` |  | yes |  |
| `getPickupHandoverPhotos` |  | yes |  |
| `getPickupQuote` |  |  | yes |
| `getQuoteInspectionTerms` |  |  | yes |
| `getServiceReviews` |  |  | yes |
| `getStudioInfo` |  |  | yes |
| `getStudioJobs` |  | yes |  |
| `getVisitFeedback` | yes |  |  |
| `getVisitInvoice` | yes |  |  |
| `getVisitWindows` |  |  | yes |
| `initiateRefund` | yes |  |  |
| `inspectManagedCatalogueRecovery` | yes |  |  |
| `issueClaimCode` |  | yes |  |
| `issueInspectionPhotoUploadUrl` |  | yes |  |
| `listOffers` | yes |  |  |
| `listRefundWork` | yes |  |  |
| `listStories` | yes |  |  |
| `lookupGift` | yes |  |  |
| `manageWalkinVisitIntake` | yes |  |  |
| `markAttendance` | yes |  |  |
| `markMyListingSold` |  |  | yes |
| `markNotificationRead` |  |  | yes |
| `officeAnswerQuote` | yes |  |  |
| `performDailyClose` | yes |  |  |
| `previewNoShowResolution` | yes |  |  |
| `processRefundOutbox` | yes |  |  |
| `publishCatalogueDescription` | yes |  |  |
| `publishManagedCatalogue` | yes |  |  |
| `purchaseMembership` |  |  | yes |
| `qualifyCatalogueDescriptionProtocol` | yes |  |  |
| `recordInventoryTxn` | yes |  |  |
| `recordMembershipRefresh` |  | yes |  |
| `recordNoShowContact` | yes |  |  |
| `recordPickupHandover` |  | yes |  |
| `recordWebVital` |  |  | yes |
| `redeemGift` |  |  | yes |
| `releaseCompletedBay` |  | yes |  |
| `removeHoliday` | yes |  |  |
| `removeMyListingPhoto` |  |  | yes |
| `removeMyVehicleImage` |  |  | yes |
| `replaceMyListingPhoto` |  |  | yes |
| `requestAccountDeletion` |  |  | yes |
| `requestAdminApproval` |  | yes |  |
| `requestAdvancePayment` |  |  | yes |
| `requestBookingReschedule` |  |  | yes |
| `requestGiftPaymentLink` |  |  | yes |
| `requestPickupDrop` |  |  | yes |
| `requestReferenceQuote` |  |  | yes |
| `requestServiceQuote` |  |  | yes |
| `requestVisit` |  |  | yes |
| `requestVisitCoordination` |  |  | yes |
| `resolveNoShow` | yes |  |  |
| `respondToAdminApproval` | yes |  |  |
| `respondToApproval` |  |  | yes |
| `respondToBookingQuote` |  |  | yes |
| `restoreMembershipRefresh` | yes |  |  |
| `reviewCatalogueDescription` | yes |  |  |
| `reviewCatalogueDraftVersion` | yes |  |  |
| `reviewListing` | yes |  |  |
| `reviewManagedCatalogue` | yes |  |  |
| `reviewManagedCatalogueRecovery` | yes |  |  |
| `reviewPaper` | yes |  |  |
| `reviewStaffDocument` | yes |  |  |
| `reviewVisitService` | yes |  |  |
| `saveCatalogueDraft` | yes |  |  |
| `sendCustomerMessage` | yes |  |  |
| `setBookingQuote` | yes |  |  |
| `setCarLeadStatus` | yes |  |  |
| `setMembershipPlanActive` | yes |  |  |
| `setServiceActive` | yes |  |  |
| `settleCancellationFee` | yes |  |  |
| `settleManualRefund` | yes |  |  |
| `settleOfflineReturn` | yes |  |  |
| `startInspection` |  | yes |  |
| `submitMyListing` |  |  | yes |
| `submitMyPaper` |  |  | yes |
| `submitPaper` | yes |  |  |
| `submitQuoteDraft` |  | yes |  |
| `submitReview` |  |  | yes |
| `submitStaffDocument` |  | yes |  |
| `updateCustomerContact` | yes |  |  |
| `updateExpense` | yes |  |  |
| `updateGalleryImage` | yes |  |  |
| `updateInspection` |  | yes |  |
| `updateInventoryItem` | yes |  |  |
| `updateMembershipPlan` | yes |  |  |
| `updateMyPaper` |  |  | yes |
| `updateMyProtection` |  |  | yes |
| `updateOffer` | yes |  |  |
| `updatePaper` | yes |  |  |
| `updateProtection` | yes |  |  |
| `updateService` | yes |  |  |
| `updateStory` | yes |  |  |
| `updateStudioSettings` | yes |  |  |
| `upgradeMembership` |  |  | yes |
| `upsertBay` | yes |  |  |
| `verifyCheckoutPayment` |  |  | yes |
| `voidGift` | yes |  |  |
| `voidInvoice` | yes |  |  |

217 functions called from the apps.
