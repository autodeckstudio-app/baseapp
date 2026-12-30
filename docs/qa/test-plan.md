# Regression test plan

What has to keep working in AutoDeck, and what proves it. Written 29 December 2026; it replaces the plan of 8 December.

How to read a line: **Server** names the test that proves the rule on the server. **Screens** names the test that draws
the page and taps it. **Browser** names the test that goes through it in a real browser. **Phone** says when a person
checks it by hand: `release` (before each release) or `month`. Empty in all of the first three means nothing automatic
covers it today.

Server and screen tests run on every pull request, and so do the browser tests. A pull request is merged only when they pass.
Live is only ever looked at, never written to.

## Sign-in and accounts

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Customer signs in with Google and lands where they were | Customer | | login, NavigationGuard | cross-app-job | release |
| Someone looks around without signing in, then signs in to book | Customer | guest-catalogue | NavigationGuard | apps-load | release |
| Same Google email as a counter record: one person, one account | Customer, Office | join-customers | | | |
| Same mobile, other email: Office is asked, nothing joins by itself | Office | join-customers | customer-panels | | |
| Two people Office told apart stay apart | Office | join-customers | | | |
| Mobile number asked once and kept | Customer | join-customers | | | release |
| Team member signs in with mobile and PIN | Team | staff-pin | login | cross-app-job | release |
| Five wrong PINs lock it; a new PIN from Office opens it | Team, Office | staff-pin | | | |
| Someone who left cannot sign in | Team | staff-pin, staff-system | | | |
| Only the owner's Google account opens Office | Office | three-roles | auth-context | cross-app-job | |
| Customer deletes their account; not while money is owed | Customer | account-deletion | account-section | | |
| Another person signs in on the same phone: nothing of the first one is seen | Customer | | customer-session-boundary, saved-copy | | month |

## Cars

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Add a car: plate, model, size, colour, photo | Customer | vehicle-normalized-update | add.native-photo | | release |
| A model that is not on the list, approved in Office | Customer, Office | car-list | car-other, car-list | | |
| Same plate added twice | Customer | vehicle-duplicate-rc | add.native-photo | | |
| Two or more cars: Home, My cars, Services and a car's page change with a swipe | Customer | | side-swipe | | release |
| The size changes the price everywhere | Customer, Office | selection-price-preview | vehicle-size.canonical | | |
| Papers: add, read, wrong photo, end date, reminder | Customer, Office | papers-integrity, papers-stale-and-failure | garage-detail.documents, papers-review | | month |
| A car's photo is private to its owner | All | storage-rules, paper-metadata-privacy.rules | | | |
| Remove a car; its history stays | Customer | vehicle-delete | archive-states | | |

## Booking a wash or detailing

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Pick a service, a time, pay, booked | Customer | customer, booking | connected-standard-booking | journeys-washes | release |
| Two people take the last bay at the same moment: one gets it | Customer | multiday-booking, mixed-bay-booking | | | |
| Double tap on Pay or Book makes one booking | Customer | rate-limit | confirm-states | | |
| The time ran out while paying | Customer | full-payment-rule, unfinished-payment | confirm-states | | |
| The price changed while the page was open | Customer | selection-price-preview | confirm-pickup-total | | |
| Closed days, holidays and opening hours | Customer, Office | multiday-booking, availability | bay-hours | | |
| Several services in one visit, washes that already include others | Customer | combo-booking, combined-create | visit-services | journeys-big-work | release |
| Pickup and drop: inside the area, outside it, fee | Customer, Team | pickup-quote, pickup-confirm-decline | PickupOptions, pickups-handover | | month |
| Office books for someone who called | Office | qa-admin-to-studio.emulator | book-on-behalf | cross-app-job | release |
| Move it once by themselves, later the same day stays free | Customer | booking-reschedule | reschedule-states | | |

## Work that needs a product: ceramic, PPC, PPS, PPF, modifications, parts

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| In stock: pay 20% or all, pick a time, come in | Customer | advance-callable, product-order | advance-modal-flow | | release |
| Not in stock: 50%, ordered, received, pick a time, pay the rest | All | product-order | order-apart, orders | journeys-big-work | release |
| Two customers want the last one: the first to pay gets it | Customer, Office | product-order | | | |
| Not available, damaged or wrong product | Office | product-order | orders | | |
| No time picked for 60 days | Customer | product-order | | | |
| Price on request: ask, answer, yes, no | All | service-quote-journey, quote-on-request-walkin | quote-request, quotes, waiting-yes | cross-app-job, journeys-big-work | release |
| Office or the team says no to a request | Office, Team | garage-quote-journey | cant-do, waiting-yes | | |
| Work over several days, drying outside, the bay is free for the next car | All | multiday-booking, drying-outside | | journeys-big-work | |
| The team never sees vendor prices | Team | product-order | | | |

## Cancel, late, missed and refund

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Cancel in time: everything back | Customer | booking-cancel-money, cancellation-policy | cancel-and-late | journeys-washes | release |
| Cancel late: 20% on washes, 10% up to Rs 5,000 on other work | Customer | booking-cancel-money, remove-service | cancel-rules | journeys-washes | |
| Cancel after the product was ordered: half stays | Customer | product-order | | | |
| AutoDeck cancels: everything back | Office | product-order | cancel-and-late | | |
| Take one service off a visit, before and after paying | Customer, Office | remove-service | take-service-off, remove-service | | |
| Missed a paid booking: first time a new time, then the charge | Customer, Office | kept-visit, booking-noshow | | journeys-washes | |
| Refund above Rs 5,000 waits for the owner's second yes | Office | refund-second-approval | refund-simple | | |
| Refund fails at the bank, or the message comes twice | Office | refund-processed, razorpay-webhook-http | | | |
| Money that arrives late or twice is flagged, never lost | Office | late-capture-review, advance-webhook | job-payment-review | | |

## The car is here

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Arrival: code or plate, photos, into a bay | Team | bay-checkin-occupancy | car-arrival | journeys-washes | release |
| A car without a booking | Team | walkin-bayboard | walkin | journeys-counter | release |
| Never two cars in one bay | Team, Office | bay-checkin-occupancy, bay-type-locks | visit-bay-control | | |
| Steps ticked; the customer sees each stage | Team, Customer | stage-command, job-card | job-detail, quick-track | cross-app-job, journeys-washes | release |
| Something extra found: price, yes or no from the customer | All | approval, quote-flow | GarageQuoteCard, approval-stale | journeys-counter | release |
| Garage: check, quote, Office sends, customer decides | All | garage-quote-journey | quote-inspections, quotes | journeys-big-work | release |
| Studio and garage work on one car at once | Team | mixed-bay-booking, shared-visit | JoinVisit | | |
| Hand a car to a colleague | Team | staff-system | car-person | | |
| Check-up notes written without internet are sent later | Team | | check-up-offline, check-up-outbox | | month |
| Running late: the customer hears it | Team, Customer | job-delay | job-delay | | |

## Payment, bill and handover

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Pay online: paid, failed, closed halfway | Customer | razorpay-webhook, unfinished-payment | booking-payment | journeys-washes | release |
| Cash at the studio, UPI in Office | Team, Office | record-manual-payment-amount, payment-confirm | CombinedCashReceipt | journeys-counter | release |
| A lower price before or after the bill | Office | lower-price | lower-price-card | | |
| Pay later: only the owner allows it, the bill says Not paid, then Paid | All | pay-later | pay-later, PayLaterAsk | journeys-counter | release |
| One number per bill, no number used twice | Office | settle-manual-refund, invoice-builder | invoice-identity | | |
| Bill as PDF: right name, amount, Paid or Not paid | Customer, Office | invoice-pdf | use-visit-invoice-pdf | | release |
| Not handed over before it is paid or allowed | Team | shared-visit, protection-delivery | hand-over | | |
| Several services, one bill | All | visit-billing, combined-settlement | visit-charges | journeys-big-work | |
| Warranty card appears by itself, right product and years | All | protection-effects, warranty-certificate | e-warranty-card, hand-over | journeys-big-work | release |
| Day close, reports and spending add up | Office | cash-reconciliation, refunds-in-reports, month-bills | cash-reconciliation, money | | month |

## Club, gifts and offers

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Join, renew, upgrade, end | Customer | membership, membership-refresh | purchase.hosted, club-plans | journeys-washes | release |
| Free wash is used, given back, or lost by the rules | Customer | membership-covered, remove-service | given-washes | journeys-washes | |
| Today's wash counts towards the plan | Customer, Office | counted-wash | club-today-row | | |
| Care wash after big work, friend's gift, yearly limit | Customer | earned-gifts | given-washes | | |
| Gift: buy, send, open, use, expired | Customer | gift-purchase, gift-native-payment | gifts.states, gift-expired | | month |
| Club money back | Office | membership-refund-policy | club | | |

## Store, and cars for sale

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Closed store: nothing can be bought anywhere | All | store-order | store-not-live | | |
| Order, pay, collect or deliver, cancel | Customer, Office | store-order, store-sales | store-checkout, store | journeys-counter | month |
| Sale at the counter, discount, exchange within 7 days | Office | store-sales | counter-sale, store | | month |
| Part fitted to a car, paid before fitting | Team, Office | store-sales | store-orders | | |
| Sell a car: photos, check, live, sold | Customer, Office | listing-photo, listing-submission-retry | sell.native, cars-sale | | month |
| Every car in Office shows in the app and on the website | All | | cars-sale | | release |

## Office and team

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Everything in Needs you can be finished, and then goes away | Office | office-queue, joined-cancel | questions, tidy-panel | | release |
| Change a price or service: the same everywhere at once | All | save-services, qa-catalogue-parity.emulator | services-page | cross-app-job | release |
| Add, change, remove a team member; Delete for good | Office | staff-system | staff-panel | | |
| Check in and out, forgotten day, extra time, days off | Team, Office | staff-system | useMyDay.cd, staff-asks | | month |
| Salary: advances, paid once, undo | Office | staff-system | staff-panel | | month |
| Remove test records and bring them back | Office | test-records | records | | |
| Messages both ways, WhatsApp words for those without the app | All | floor-messages, product-order | job-messages, messages-service | | release |

## Alerts

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Right person, once, in plain words | All | notifications, staff-alert-text-coverage | notification-states | | |
| Tapping an alert opens the right page and Back returns | Customer | | notification-states | | month |
| The alert really arrives on an iPhone and an Android, app closed | All | | | | release |

## Privacy and safety

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Six kinds of people, every record: only their own is read | All | qa-roles-matrix.emulator, security-rules | | | |
| Nobody writes to the database past the server | All | security-rules, booking-rules | | | |
| Too many tries are slowed down | All | rate-limit | | | |
| The team never sees pay, refunds or Office prices of others | Team | staff-document-rules, staff-system | | | |
| Every important change is on record, with who did it | Office | qa-price-edit.emulator | audit-display | | |

## The phone itself

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Every page opens at 360px: no errors, no endless loading, nothing cut off | Customer, Team, Office | | | walk-360 | |
| The navigation is always there; only steps like paying hide it | All | | nav-stays | touch | release |
| Swipe between tabs, pull down to load again, drag a pop-up closed | All | | side-swipe | touch | release |
| iPhone: Safari and added to the Home Screen | All | | | | release |
| Old Android, slow 4G | All | | | | month |
| Internet goes away while paying, booking or handing over | All | | | | month |
| A new version arrives while the app is open | All | | client-update | | month |
| Large text, screen reader, less motion | All | | contrast | | month |
| Keyboard open: the box you type in stays in sight | All | | | | month |

## Website

| Scenario | App | Server | Screens | Browser | Phone |
| --- | --- | --- | --- | --- | --- |
| Every page is built, with the right menu, prices and terms | Website | catalogue-website-projection | build, services, terms-page | | |
| Book in the app opens the right service with the right car | Website, Customer | | car-from-site | | release |
| Cars for sale and shop show what Office has now | Website | public-listing | live | | release |
| Every page on a phone: whole pictures, no gaps, smooth | Website | | | | release |

## When each part runs

1. **Every change:** all server, screen and browser tests, by themselves, about 30 minutes. One red test stops the merge.
2. **Every release:** the lines marked `release`, on one iPhone and one Android, about 30 minutes. After it, a look at the live apps without changing anything.
3. **Every month:** the lines marked `month`, about an hour, and one restore from backup into a test project.

A fault found in real use first gets a test that fails, then the fix. A failing test is never switched off to get a release out.

## What to build next, in this order

1. Done, December 2026: **twelve whole journeys in a browser**, customer to team to Office and back (`journeys-washes`, `journeys-big-work`, `journeys-counter`; `pnpm qa:journeys`). They run with the store open; the other browser tests prove it stays closed on live.
2. **The iPhone's own browser engine** next to Chrome in the same tests.
3. **Bad internet:** the same journeys on slow 4G and with the connection cut at the worst moment.
4. **The website** in the browser tests, every page at 360px.
5. **After each release:** a read-only check of the live apps with test sign-ins (`pnpm qa:live`), which needs one test account per role.
