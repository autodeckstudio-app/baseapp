# Booking rules: every screen that changes

Agreed 26 December 2026. Tick a line only after the screen was opened at 360px width. Rules: `packages/core/src/booking-rule-set.ts`.

## Customer app

- [x] **Home**: Next step for an order: Price ready, Ordered, It is here. “Pick a time by” for a missed visit. New ready time when a car runs late.
- [x] **Services, brands and search**: In stock, or We order this. Paused products are hidden. Offers and suggestions follow the same stock.
- [x] **Product page**: What to pay now, and one button: Pick a time or Order.
- [x] **Ask for a price**: Same form. The answer says if we have it or must order it.
- [x] **Quotes**: Good till a date. Ended price: ask again in one tap. Yes leads to Pay 50% or Pick a time.
- [x] **Order** (new): Its own page: steps, expected day, message us, cancel. Also “not available”: pick another, wait, or full refund.
- [x] **Pick a time**: Earliest time we can take, and the day they take the car home.
- [x] **Wash and film together** (new): Choice when film must be ordered: wash now and film later, or both together.
- [x] **Confirm and pay**: 20% or full. Free until an exact day and time. The charge after that, in rupees. If rules changed meanwhile, they look again.
- [x] **Bookings list**: Orders sit above bookings. Clear words for each state.
- [x] **Booking page**: Bring it the evening before (seen). Free until, ready time, stays tonight, product on the shelf. Change, cancel, or take one service off.
- [x] **Move your visit** (new): Whole visit or one service, on days when it all fits. When it is late: later the same day, or ask us.
- [x] **Take one service off** (new): New total and refund before they confirm.
- [x] **Cancel**: Paid, charge with its reason, refund. Moving is offered first.
- [x] **Missed visit**: Last day to pick a time, and what happens after.
- [x] **Approvals**: Car is bigger than booked, or the paint needs work first: price, photos, yes or no.
- [x] **Bills**: Order payment, rest to pay, charge and its reason.
- [x] **Club**: Washes left and “1 late visit forgiven”. Plan pages explain it before buying.
- [x] **Gifts**: Same gift, same end date. After one late visit: message us to book.
- [x] **After the visit**: 7 days to tell us about the finish. A free check visit if needed.
- [x] **Alerts and messages**: Every new message opens the right page.
- [x] **Help and terms**: Rewritten in the same words as the pay page.
- [x] **No internet**: Order, expected day and booking still open. Paying waits.

## Office

- [x] **Today**: Needs you gets Orders, Running low, Tell the customer, and Cars running late.
- [x] **Orders** (new): To order, On the way, Here. Ordered, Received, Change the day, Not available, Problem with this.
- [x] **Vendors** (new): Name, phone, brands, usual days, last price. Order several products in one WhatsApp.
- [x] **Stock**: Brand, vendor, on the shelf, held for a car, what one car uses, last date.
- [x] **Services, a product**: Vendor, tell me at, our cost, stop selling for now.
- [x] **Quotes**: Ask the vendor, our cost beside the customer price, good till, ended.
- [x] **Bookings and booking page**: Free hand, move the whole visit, take one service off, bring it the evening before.
- [x] **Add a booking**: In stock or order it, take the 50%, for customers without the app.
- [x] **Cars**: Stays tonight, running over, another bay offered.
- [x] **We can’t do these** (new): Pick cars, one tap asks them all for a new time, close the day.
- [x] **Days off and bays**: Shows bookings on that day first. Move them all or refund.
- [x] **Booking rules** (new): Every number on one page.
- [x] **Tell the customer** (new): Ready words on the job card, booking and order. WhatsApp, Copy, Call.
- [x] **Customer page**: Open orders, late visits, Club washes, give one back.
- [x] **Payments and refunds**: Money held for orders, charges, return some of the 50%.
- [x] **Spending**: A received order adds the vendor bill, if you want.
- [x] **Reports and close the day**: Order money and charges on their own lines.
- [x] **Club and gifts**: Late visits counted. Give a wash back, or add days to a gift.

## Team app

- [x] **New car**: In stock or must order. Take 50%. Start now or tomorrow. Finish tonight for late washes.
- [x] **Today**: Stays tonight, running late, dropped off the evening before.
- [x] **Coming in**: Product is on the shelf.
- [x] **Car arrives**: Correct the size, paint not ready, late arrival with a new ready time.
- [x] **Bays**: Warning before the next car would have to wait.
- [x] **Job page**: What was used and the roll number. Stop midway.
- [x] **Handover**: Rest to pay, from the order.
- [x] **Quotes from the garage**: Mark a part as “must order”.
- [x] **Customer and car search**: Shows an open order.
- [x] **Alerts**: Car added, moved, removed, stays tonight, product here.

## Website

- [x] **Terms**: Paying, orders, moving, cancelling, missed visits, Club, gifts, refunds.
- [x] **Questions**: How do I pay, can I move or cancel, what if you must order it.
- [x] **Service pages and prices**: In stock or We order this, from the same stock.
- [x] **Club and gift pages**: The late visit rule in one line.
