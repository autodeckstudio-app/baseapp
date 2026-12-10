# Garage quotes: one system (plan, 10 Dec 2026)

Owner-approved on 10 Dec 2026. This replaces the split between the two quote paths.

## The owner's flow

1. The customer books a free garage inspection. They bring the car in, the studio inspects it, and the customer gets a quote. No bay is reserved.
2. Staff write the quote: part and labour lines, plus findings the customer can see.
3. The office approves it and sends it to the customer, or returns it to staff with a note.
4. The customer says yes or no.
   - **Yes:** the customer books a work slot through the normal booking flow. The approved quote is the price, and the work booking is linked to the quote.
   - **No:** the quote stays in history for the customer, staff and office, by customer, car and job. Either side can **reopen** it. Once it is accepted, it becomes a job.
5. Every step is audit-logged, and the next person is alerted.

## What exists today (before this plan)

| | Path A: garage visit quote | Path B: service quote journey |
| --- | --- | --- |
| Entry | Customer "Book free inspection" (visit flow), studio quote walk-ins | Catalogue "custom quote" (PPF and coatings references) |
| Record | `bookings` (`priceOnRequest`, `quoteStatus`, `sentQuote`) plus `quoteDrafts` | `serviceQuoteJourneys` |
| Staff quote | Part and labour lines, then office approves or returns | Findings text only; the office types one total |
| After yes | Work starts on the same job | Customer books a slot at the quoted price (`createBooking` with `quoteJourneyId`) |
| After no | Dead end; the office cancels by hand | Phase `declined`, cannot reopen |
| History | None per customer or car | List by phase only |
| Audit | Yes | No |
| Alerts | Customer only (sent, declined) | None |

## Target: one quote record

Build on `serviceQuoteJourneys` (`packages/core/src/quote-journey.ts`). It is a pure, tested state machine, and it already supports "accept, then book the slot at the quoted price".

New in the record:
- `draft`: staff lines, findings and revision, with state `with_office`, `returned` or `sent`, plus the office's return note.
- `offer.lines`: the approved part and labour lines (the total is their sum, computed on the server, in paise).
- `history`: a short list of who did what and when (the full trail is in `auditLog`).
- `inspectionBookingId`: the inspection visit that produced it, so studio and office see it on that car and job.

New commands:
- `draft` (staff or office): submit lines and findings after the car arrives.
- `return_draft` (office): send it back with a note.
- `offer` (office): built from the staff draft (lines must match), or typed directly as today.
- `reopen` (customer or office): from `declined` back to `offered`, so the customer can say yes.
- `office_answer` (office): yes or no for a customer who is not on the app (phone, WhatsApp, counter), with a note.

Server: every command writes an audit entry, and the alert rules cover the new actions:
- staff draft: alert the office
- office return: alert staff
- offer sent: alert the customer
- customer yes or no: alert staff and the office
- reopened: alert the other side

## Delivery (small PRs into staging)

1. Core state machine and server commands, with audit, alerts and tests.
2. Studio: write the quote on the arrived car; see quote history on the car and customer.
3. Admin: review a staff draft, send or return it, record a phone answer, reopen; history per customer and car.
4. Customer: lines on the quote, yes then book the slot, no, reopen; history on the car.
5. Switch the "Book free inspection" visit lines to create the quote record. Path A stays readable for old jobs and takes no new garage quotes.

Later, separately: link quote part lines to stock (inventory `USAGE`).
