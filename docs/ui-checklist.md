# Screens against the approved designs

**As checked:** 23 December 2026. Each design screen was compared with the code
for what it shows and does, not pixel by pixel. "Release" is where a gap gets
fixed (see [doc 21](21-current-implementation-status.md)).

## Customer app (48 designs)

Built: sign in, sign-up, Home, stories, Services, service page, add car, my
cars, car page, add a paper, bookings, book, change or cancel, live visit,
ready, pay, bill, garage, check-up, garage quote, club, gifts, claim, offers,
notifications, chat, studio and help, buy and sell, car history, search,
settings, language, You, and all store screens (switched off).

| Missing or partly built | Release |
| --- | --- |
| Store: recently viewed, limited drop, gift wrap, buy again | 2 |
| Check-in code to show at the desk (and the staff scan) | 3 |
| Share a car with family | 3 |
| Before and after photos of each visit | 3 |
| Service page: after care, questions, owners say, pairs well with | 3 |
| "Recommended for your car" on Services | 3 |
| Care tips and a next step on the car-ready screen | 3 |
| Photo with a check-up or quote request | 3 |
| Report a problem about a visit or bill | 3 |
| Offline: show the last saved bookings and papers, not only a banner | 3 |
| Gujarati and Hindi beyond the main words | 3 |
| Search that forgives spelling mistakes | 3 |
| Hold for one second to cancel a booking or delete the account | 3 |

Not possible in a web app: lock screen stages and home screen widgets. They
wait for store apps.

## Studio app (23 designs)

Built: sign in, Today, bays, coming in, later days, job page, final check,
running late, extra work, change bay, take payment, hand over, pickups, garage
quotes, new car, find, customer, club, messages, Me.

| Missing or partly built | Release |
| --- | --- |
| Scan the customer's check-in code | 3 |
| Arrival step with photo, km and "already damaged" on one screen | 3 |
| "Customer pays later" on take payment | 3 |
| Language and report a problem on Me | 3 |
| Inspections that keep working without internet | 3 |

## Admin (18 designs)

Built: sign in, dashboard, floor, bookings, garage quotes, pickups, customers,
staff and attendance, club, reviews, bills, payments, day close, reports,
services and prices, store orders, setup, offers and stories, audit log, and
the phone layout.

| Missing or partly built | Release |
| --- | --- |
| Counter sales | 2 |
| Add a booking from the Bookings page (today: from the studio app) | 3 |
| Week view with how full each window is | 3 |
| Download all bills for a month | 3 |
| Reports: change against the week before, and income by kind of service | 3 |
| Club: who is ending this week | 3 |

## Design points that differ from later decisions

- Sign-in for staff is mobile and PIN, not Google (ADR-014).
- Club plans run for one month and do not renew on their own, so "Stop
  auto-renew" and "UPI autopay" are not built.
