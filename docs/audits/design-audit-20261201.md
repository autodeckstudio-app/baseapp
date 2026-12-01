# Design consistency audit: 1 December 2026

Scope: the public site, the customer app, the studio app and admin. The question was whether each one has one consistent header, clean spacing, proper alignment and readable type, and what still needs fixing.

## How this was checked

- All four apps ran locally from `staging` (commit 33dd6495) against the Firebase emulator, signed in as a customer, a studio staff member and an admin, with sample cars and bookings.
- Screens were captured at phone width (390 px) and desktop (1440 px), one screen at a time so animations and lazy images load like they do for a visitor.
- Each page was also scanned for text below the 12 px floor in `docs/30-unified-design-system.md`, tap targets under 44 px and sideways scrolling. No page scrolled sideways.
- Errors such as "internal" or "Listings could not load" appear on some screens because no Cloud Functions ran locally. Those errors are not findings. How the error is shown is a finding.

Status: **Fixed** means fixed in the pull request that adds this file. **Open** means it still needs work, in priority order (P1 is the most visible).

## Rules every app should follow

These come from `docs/30-unified-design-system.md` and from what the customer app already does well.

1. One header pattern per app, used on every tab and inner screen. Same position, same size, same actions.
2. The tab label, the header label and the page title use the same word.
3. One page-title size per app, and the title starts at the same height on every tab.
4. No text below 12 px.
5. Errors say what failed in a plain sentence, never a code such as `internal` or a database message.
6. One primary action per group. Secondary actions look quiet, and all buttons in a row share one style.
7. Icons come from one family. Actions that are only an icon carry a visible label where space allows.

## Customer app

| # | Finding | Where | Status |
|---|---|---|---|
| C1 | Three different headers on the five tabs. Home had a left-aligned wordmark with Help and a bell. Services (web) had the wordmark with a cart and no Help or bell. Bookings, Garage and You had a centred wordmark with the screen name. | Home, Services, Bookings, Garage, You | **Fixed**: all five use the shared header (`AppBarView`). Services keeps its cart beside Help and notifications. |
| C2 | Names didn't match. The tab said "Bookings", the header said "Visits" and the title said "Your visits". | Bookings | **Fixed**: "Bookings" / "Your bookings". |
| C3 | Header text was 10–11 px (screen name, Back, Help). Home greeting and hero tag were 9–10 px. | Shared header, Home | **Fixed**: 12–13 px. |
| C4 | The Services "could not refresh" notice ran flush against the screen edge with no padding. | Services (web) | **Fixed**: padded card, same side margin as the page. |
| C5 | The Services page title was 30 px. The other tabs use 22 px. | Services (web) | **Fixed**: 22 px, same as the other tabs. |
| C6 | Guests saw a notifications bell that leads to a sign-in wall. | Services as a guest | **Fixed**: guests see Help only. |
| C7 | The profile email broke mid-word ("autode / ck.dev"). | You | **Fixed**: long emails stack under the name instead of wrapping beside the photo. An existing rule forbids shortening the email with "...". |
| C8 | The next-visit card has icon-only cancel (X) and edit (pencil) buttons, misaligned, with a large empty gap under them. | Bookings | **Fixed**: labelled "Reschedule" and "Cancel" buttons on the status row; the empty row is gone. |
| C9 | Garage puts a filled "Book a service" next to "SERVICE HISTORY" as uppercase plain text. These are two different button styles side by side. | Garage | **Fixed**: Service history is a quiet button in the same shape as Book a service. |
| C10 | Mixed icon families: the bell and the You-page list use 3D objects, while the tab bar and Help use line icons. "Driving licence" uses a magnifier icon. | Header, You | Partly fixed: the licence row uses a person icon instead of a magnifier. One icon family for list rows is still open, P2. |
| C11 | Retry on error cards is a lone refresh icon with no label. | Home, Membership, Gifts and about 20 other screens | **Fixed**: the shared Button always shows the words beside the refresh icon. |
| C12 | Inner screens are inconsistent. Some have a small heading above the title (Notifications, Add a car, Your visit), some don't (Gifts). Membership has no title when loading fails. Booking detail repeats "YOUR VISIT / Your visit". | Inner screens | Partly fixed: Membership keeps its title when loading fails; booking detail no longer repeats "Your visit" as the title. One rule for the small heading across inner screens: Open, P3. |
| C13 | Home still has text at 9–10 px: category labels under the circles, "Swipe to switch". | Home | Partly fixed: shortcut labels, hints and Home cards are 12 px. Story-circle labels stay small: the owner keeps the full word "Modifications" (1 Dec), which does not fit under a circle at 12 px. |
| C14 | The tab bar is icons only. The labels exist for screen readers but aren't visible. | Tab bar | Decided (owner, 1 Dec): no visible labels; icons only. |

## Studio app

| # | Finding | Where | Status |
|---|---|---|---|
| S1 | Titles started at different heights on each tab, and Today used a larger custom title. | Today, Bays, Pickups, Calendar, Lookup, Account | **Fixed**: one title block (`CanvasTitle`) and the same top spacing everywhere. |
| S2 | The tab said "Pickups" but the page said "Requests". | Pickups | **Fixed**: "Pickups" / "Completed pickups". |
| S3 | Walk-in used the default system header with no Back. Job and Inspection use a Back header. | Walk-in | **Fixed**: same Back header as Job. |
| S4 | Raw database errors reached staff, e.g. "evaluation error at L236:22 for 'get'...". | Job, and any screen using `ErrorState` | **Fixed**: technical text is replaced by a plain sentence. Retry is centred. |
| S5 | Account showed the email as the name and the internal studio id ("Studio-Ahmedabad"). | Account | **Fixed**: name first, then email and role. |
| S6 | Tab labels were 11 px. | Tab bar | **Fixed**: 12 px. |
| S7 | Today stacks "New walk-in" and "Visit requests" as two full-width pills of equal weight. | Today | **Fixed**: New walk-in is the one main button; Visit requests is a quiet link. |
| S8 | KPI labels wrap onto two lines in the four small tiles ("On the floor"). | Today | **Fixed**: two by two on phones, one row on wide screens; labels stay on one line. |
| S9 | Lookup's search field uses a tiny text glyph instead of the search icon. | Lookup | **Fixed**: shared line search icon. |
| S10 | Account's document section stacks four lines of fine print and three buttons in different styles. | Account | **Fixed**: the three fine-print lines are one short note. |

## Admin

| # | Finding | Where | Status |
|---|---|---|---|
| A1 | KPI labels, table headers, chips and tab labels were 9–11 px, set separately across six stylesheets. | All pages | **Fixed**: raised to 12 px everywhere. |
| A2 | Error boxes showed backend codes ("internal"). | Payments, Invoices, Customers, Audit, Reports | **Fixed** on all five. |
| A3 | Page titles are inconsistent. Payments puts its title below two info boxes. Invoices loses its title when loading fails. Dashboard uses a much larger greeting with no section label. | Payments, Invoices, Dashboard | **Fixed** for Payments (title first, refund work right under it) and for Customers, Payments, Invoices and Audit (title kept while loading and on errors). Dashboard greeting: Open, P3, owner decision. |
| A4 | A technical data-limit box ("Up to 300 bookings / Counts, filters & search / Loaded bookings only / Full history: Not included") sits above the main content. | Bookings, Payments | **Fixed**: one quiet line with the same wording (a test pins it). On Payments it sits under the list. |
| A5 | On phones, three KPI tiles in a two-column grid leave an orphan tile. The section chips wrap onto two rows. | Bookings, Customers (phone) | **Fixed**: KPIs share one row; section tabs scroll on one row instead of wrapping. |
| A6 | Date fields show US format (12/01/2026, mm/dd/yyyy). | Bookings, Expenses, Studio setup | No change possible in code: date boxes use the browser built-in picker, which follows the device language. A device set to English (India) shows DD/MM/YYYY. |
| A7 | Expenses: "Record expense" looks like a disabled grey link, not the page's primary action. | Expenses | No change needed: it is the primary style, faded only while it is disabled until an amount is entered. |
| A8 | Team: a full-width "Retry status" button under every person dominates the list. | Team | **Fixed**: a small inline Retry link instead of a full-width button per person. |
| A9 | Pricing: service cards are a narrow single column at desktop width, leaving most of the screen empty. | Pricing | No change needed: each brand group has one service, so one card per group is correct. |
| A10 | Customers: two search fields (name/phone and number plate) plus a "Find" button. "Clear" in the To collect column reads like a button. | Customers | **Fixed**: the second box is relabelled "Any plate, all records" / "Look up plate", since it searches all records, not the loaded list. |
| A11 | Large empty gap between the KPI cards and "Needs attention". | Dashboard (desktop) | No change: intentional. The panels sit at the bottom of the photo header by design. |

## Public site

| # | Finding | Where | Status |
|---|---|---|---|
| W1 | Header links (Book, Menu), eyebrow labels, card tags, step labels and footer links were 8–11 px. | All pages | **Fixed**: 12 px floor in `site.css` and the page styles. |
| W2 | "Swipe or scroll to browse" showed even when no cars loaded, because its CSS overrode the hidden attribute. | Cars, Home | **Fixed**. |
| W3 | Home section labels mix numbered ("01 Explore services") and unnumbered ("Before you book", "Start with your car") styles, and the app section adds its own "01 / 05". | Home | **Fixed**: "Before you book" is numbered 02; the sections after it run 03 to 06. |
| W4 | On desktop, the hero film caption ("Everyday roads, put it to the test") shows faintly behind the headline and buttons. | Home (desktop) | **Fixed**: on desktop a dark fade over the lower part of the film hides the burned-in caption behind the headline and buttons. |
| W5 | "Your day, at a glance" card has a large empty area under its one-line description. | Home | No change: intentional. The space is reserved so the card does not jump as its five screens change text. |
| W6 | Some labels are still under 12 px because they use relative units ("Apparel · Concept", step numbers). | Home, Store | **Fixed**: section numbers, app screen numbers, merch tags and the film caption are 12 px. |

## Across all apps

- Customer and studio share `@autodeck/ui`, but each draws its own header. The customer header is now one component. Studio uses `CanvasTitle` on tabs and a Back header on inner screens. Admin has its own `PageHead`. That is acceptable per role, as long as each app keeps one pattern.
- Errors: `readableErrorMessage` in `@autodeck/ui` (subpath `@autodeck/ui/readable-error`) now turns raw backend text into a plain sentence. New screens should pass errors through it, or through `ErrorState`, which does it automatically.
- Type floor: 12 px is now enforced by values in CSS but not by a check. A lint or guard that fails on new sub-12 px sizes would stop this coming back.

## Not covered

- Native iOS and Android builds (not shipped yet).
- Tablet layouts, keyboard-only navigation and reduced motion. Still pending, as `docs/31-screen-state-review.md` records.
- Flows that need live Cloud Functions or payments (checkout, invoices with data, reports with figures).
