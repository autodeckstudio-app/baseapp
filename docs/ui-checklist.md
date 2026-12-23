# Screens against the approved designs

**As checked:** 23 December 2026. Each design screen was compared with the code
for what it shows and does, not pixel by pixel. The gaps found that day were
built in release 3 (see [doc 21](21-current-implementation-status.md)).

## Customer app (48 designs)

Built: sign in, sign-up, Home, stories, Services, service page, add car, my
cars, car page, add a paper, bookings, book, change or cancel, live visit,
ready, pay, bill, garage, check-up, garage quote, club, gifts, claim, offers,
notifications, chat, studio and help, buy and sell, car history, search,
settings, language, You, and all store screens (switched off).

Added in release 3: check-in code, before and after photos, after care and
questions on service pages, "For your car", care tips when the car is ready, a
photo with a check-up request, "Report a problem", the last saved copy when
offline, forgiving search, and hold to cancel or delete.

The apps are in English only for now (owner, 23 Dec 2026). Gujarati is
removed. The Hindi words done so far stay in
`packages/ui/src/language/words.ts`, and the language choice comes back when
every text is translated and checked by a person who speaks Hindi.

Dropped by the owner on 16 December 2026: sharing a car with family.

Not possible in a web app: lock screen stages and home screen widgets. They
wait for store apps.

## Studio app (23 designs)

Built: sign in, Today, bays, coming in, later days, job page, final check,
running late, extra work, change bay, take payment, hand over, pickups, garage
quotes, new car, find, customer, club, messages, Me.

Added in release 3: scan the check-in code, one-screen arrival (photo, km, marks),
check-ups that keep working without internet, language and "Report a problem" on Me.

| Not built | Why |
| --- | --- |
| "Customer pays later" on take payment | Needs the owner's money rule: who may allow it, up to how much, and for how long |

## Admin (18 designs)

Built: sign in, dashboard, floor, bookings, garage quotes, pickups, customers,
staff and attendance, club, reviews, bills, payments, day close, reports,
services and prices, store orders, counter sales, setup, offers and stories, audit log, and
the phone layout.

Added in release 3: add a booking, all bills of a month as a PDF or a
spreadsheet, and reports with the week before and income by kind of service.

## Design points that differ from later decisions

- Sign-in for staff is mobile and PIN, not Google (ADR-014).
- Club plans run for one month and do not renew on their own, so "Stop
  auto-renew" and "UPI autopay" are not built.
