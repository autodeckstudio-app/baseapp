# Studio (staff) app audit: 2 December 2026

Scope: the staff app (`apps/studio`) and the Cloud Functions it calls, used as a staff member.

## How this was checked

- I ran the full backend locally: Firestore, Auth, Storage and all 276 Cloud Functions in the Firebase emulator. I added the catalogue (`seed-menu`), 2 wash bays, 3 protection bays and 3 garage bays, one customer with five cars, and a staff login (role `studio`).
- As that staff member I worked through these flows: a wash walk-in, a protection (ceramic) walk-in and a garage repair walk-in. I then took the wash job through Start work, Quality check and Ready.
- I captured screens at phone width (390 px) and desktop width (1280 px), and checked type size and sideways scrolling.
- I also read the backend code for walk-ins, job stages, bays, attendance and quotes.

Status: **Fixed** means fixed in the pull request that adds this file. **Next** means planned for the design pull request that follows. **Owner** means it needs a decision or a data change in admin.

## Bays

| # | Finding | Status |
|---|---|---|
| B1 | The studio wants 2 wash bays, 3 protection bays and 3 garage bays. The seed data has 2 / 2 / 2, and the garage bays are named "General Bay 1, 2". Bays are live data held in Studio setup, not in code. | **Owner**: in Admin → Studio setup, add Protection Bay 3 and Garage Bay 3, and rename General Bay 1/2 to Garage Bay 1/2. The seed now creates 2 / 3 / 3 with Garage names. |
| B2 | The Bays tab heads the garage group "General (3)". Admin's studio screen also says "General". Customers already see "Garage". | **Fixed**: "Garage" everywhere staff and the office look. The stored type stays `general`, so no data migration. |
| B3 | The protection group is called "Protection & Detailing" on Bays, "Detailing Bay" for customers and "Protection" in admin. | **Fixed** for staff and admin: "Protection". The customer label is unchanged. |

## Backend and data

| # | Finding | Severity | Status |
|---|---|---|---|
| D1 | **My day always fails before check-in.** The attendance record only exists after check-in. The database rule reads a field of the record, so reading a record that doesn't exist yet is refused. Every morning, Today shows "Your day is unavailable" instead of "Check in". | High | **Fixed**: the rule allows a staff member to read their own tenant's record id when it doesn't exist yet. Emulator test added. |
| D2 | **The walk-in price follows a size that staff pick, not the car's saved size.** The server prices from the "Vehicle type" chip staff tap, even when the car already has a saved size. PPF is priced by size, so picking Hatchback for an SUV under-charges. | High (money) | **Fixed**: the server uses the car's saved size and refuses a different one. The chip row only shows when the car has no saved size. |
| D3 | **The Walk-in inspections screen (garage findings) can't be reached.** It exists, but no button or menu leads to it. Staff can't mark a garage inspection car as arrived or send findings to the office. | High (garage flow) | **Fixed**: linked from Today ("Garage inspections") and from the side menu. |
| D4 | A garage repair walk-in shows "Job total ₹0" and "Waiting for customer price approval". Staff cannot fill a quote, and nothing says who acts next. | High (garage flow) | **Next**, owner flow (2 Dec): staff fill the quotation on the inspection job, the office approves it, which sends it to the customer, and the customer's approval turns it into the work job. |
| D5 | "Record work" (warranty coverage for film and coatings) shows on every job, wash and garage included. It offers "Service / Install" for a wash and stays disabled ("coverage not confirmed"). | Medium | **Fixed**: shown only on protection jobs. |
| D6 | Pricing source: the walk-in list, the customer menu and admin all read the same published catalogue (`getActiveServices`), and every price is computed on the server. They agree. | OK | No change. |
| D7 | Fixed garage checks (inspection ₹1,000, alignment ₹1,500, AC ₹800, battery ₹500) carry a price. Repairs, tint, wraps and accessories are "Studio inspection". The same rule applies in all three apps. | OK | No change. |

## Job card (the most used screen)

The job card is one long column of about 14 sections of equal weight. "Start work", the action used most, is the last button on the page, below Approvals, Delay, Ask the office and Record work.

| # | Finding | Status |
|---|---|---|
| J1 | The main action sits at the bottom, below four rarely used tools. | **Next**: one main action fixed at the top under the car, sized for a thumb. |
| J2 | Stage history is a plain list. There's no sense of progress or time left. | **Next**: a 5-step stage bar (Received → Working → Quality check → Ready → Delivered) and a time bar (elapsed against planned). |
| J3 | Payment shows twice (in the details card and in its own section). | **Next**: one payment line with a status chip. |
| J4 | "Same visit" is a lone button with no explanation, floating between sections. | **Next**: moved into "More". |
| J5 | Approvals, Report delay, Ask the office, Reassign bay and Cancel each take a full card. | **Next**: grouped under one "More actions" list that opens on tap. |
| J6 | The status word differs by screen: "Vehicle Received" (job), "Checked in" (Today), "Vehicle in" (Bays). | **Fixed**: every staff screen uses the shared names from the 30 Nov owner decision ("Checked in", "In progress", "Quality check", "Ready for pickup", "Delivered"). |
| J7 | Wash, protection and garage jobs look the same. A ceramic job of about 8 hours and a 45-minute wash share one layout. | **Next**: each kind gets its own accent and icon, and shows what matters for it (protection: coverage and film; garage: inspection and quote; wash: quick timer). |

## Today, Bays and Calendar

| # | Finding | Status |
|---|---|---|
| T1 | Two of the four counters always match ("On the floor" and "In the studio"). Plain numbers, no chart. | **Next**: one stage pipeline bar (Vehicle in · Working · QC · Ready) and bay occupancy rings for Wash 2, Protection 3 and Garage 3. |
| T2 | Today repeats the full bay list that the Bays tab already shows. | **Next**: Today shows occupancy per bay type. Bays keeps the full list. |
| T3 | Floor cards stack four separate chips (stage, "Planned end in…", "WALK-IN", unpaid), all 11 px. | **Next**: one stage chip plus a thin progress bar. "Walk-in" and "Unpaid" become small inline icons. 12 px floor. |
| T4 | Bays cards show "unpaid" in lower case and three chips stacked on the right. | **Next**: compact tiles with a progress bar. |
| T5 | Labels at 11 px: Bays "Available", stage chips, "Planned end". | **Fixed**: the phone label size is 12 px (shared with the customer app). |
| T6 | On desktop, the side menu highlights nothing on a job page. | **Next**: the parent tab stays highlighted. |

## Walk-in

| # | Finding | Status |
|---|---|---|
| W1 | Two Back buttons on each step (header and in-page). | **Next**: one. |
| W2 | "Add another service" overlaps the service name on the review step. | **Next**. |
| W3 | Step 4 asks for the vehicle type even when the car already has one (see D2). | **Fixed**. |
| W4 | No bay is pre-selected, even when only one is free. "Start job" sits under the tab bar. | **Next**: the first free bay is pre-selected, and Start job is pinned above the tab bar. |
| W5 | Ceramic shows "From ₹22,000" after the car is chosen. | **Next**: the exact price for that car once it's known. |

## Account

| # | Finding | Status |
|---|---|---|
| A1 | Account shows "Check in" while Today shows "unavailable" for the same record (same cause as D1). | **Fixed** with D1. |

## Not covered

- Native phone builds (not shipped).
- Payment provider flows (UPI QR claims were not tested end to end).
- Pickup and drop with real drivers.
