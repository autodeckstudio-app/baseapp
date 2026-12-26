# Booking rules: every screen that changes

Agreed 26 December 2026. Tick a line only after the screen was opened at 360px width. Rules: `packages/core/src/booking-rule-set.ts`.

## Customer app

- [ ] **Home**: Next step for an order: Price ready, Ordered, It is here. “Pick a time by” for a missed visit. New ready time when a car runs late.
- [ ] **Services, brands and search**: In stock, or We order this. Paused products are hidden. Offers and suggestions follow the same stock.
- [ ] **Product page**: What to pay now, and one button: Pick a time or Order.
- [ ] **Ask for a price**: Same form. The answer says if we have it or must order it.
- [ ] **Quotes**: Good till a date. Ended price: ask again in one tap. Yes leads to Pay 50% or Pick a time.
- [ ] **Order** (new): Its own page: steps, expected day, message us, cancel. Also “not available”: pick another, wait, or full refund.
- [ ] **Pick a time**: Earliest time we can take, bring it the evening before, and the day they take the car home.
- [ ] **Wash and film together** (new): Choice when film must be ordered: wash now and film later, or both together.
- [ ] **Confirm and pay**: 20% or full. Free until an exact day and time. The charge after that, in rupees. If rules changed meanwhile, they look again.
- [ ] **Bookings list**: Orders sit above bookings. Clear words for each state.
- [ ] **Booking page**: Free until, ready time, stays tonight, product on the shelf. Change, cancel, or take one service off.
- [ ] **Move your visit** (new): Whole visit or one service, on days when it all fits. When it is late: ask us.
- [ ] **Take one service off** (new): New total and refund before they confirm.
- [ ] **Cancel**: Paid, charge with its reason, refund. Moving is offered first.
- [ ] **Missed visit**: Last day to pick a time, and what happens after.
- [ ] **Approvals**: Car is bigger than booked, or the paint needs work first: price, photos, yes or no.
- [ ] **Bills**: Order payment, rest to pay, charge and its reason.
- [ ] **Club**: Washes left and “1 late visit forgiven”. Plan pages explain it before buying.
- [ ] **Gifts**: Same gift, same end date. After one late visit: message us to book.
- [ ] **After the visit**: 7 days to tell us about the finish. A free check visit if needed.
- [ ] **Alerts and messages**: Every new message opens the right page.
- [ ] **Help and terms**: Rewritten in the same words as the pay page.
- [ ] **No internet**: Order, expected day and booking still open. Paying waits.

## Office

- [ ] **Today**: Needs you gets Orders, Running low, Tell the customer, and Cars running late.
- [ ] **Orders** (new): To order, On the way, Here. Ordered, Received, Change the day, Not available, Problem with this.
- [ ] **Vendors** (new): Name, phone, brands, usual days, last price. Order several products in one WhatsApp.
- [ ] **Stock**: Brand, vendor, on the shelf, held for a car, what one car uses, last date.
- [ ] **Services, a product**: Vendor, tell me at, our cost, stop selling for now.
- [ ] **Quotes**: Ask the vendor, our cost beside the customer price, good till, ended.
- [ ] **Bookings and booking page**: Free hand, move the whole visit, take one service off, bring it the evening before.
- [ ] **Add a booking**: In stock or order it, take the 50%, for customers without the app.
- [ ] **Cars**: Stays tonight, running over, another bay offered.
- [ ] **We can’t do these today** (new): Pick cars, one message to all, see who has answered.
- [ ] **Days off and bays**: Shows bookings on that day first. Move them all or refund.
- [ ] **Booking rules** (new): Every number, and who changed it last.
- [ ] **How many at once** (new): Film and ceramic cars your team can work on at the same time.
- [ ] **Tell the customer** (new): Ready words on the job card, booking and order. WhatsApp, Copy, Call.
- [ ] **Customer page**: Open orders, late visits, Club washes, give one back.
- [ ] **Payments and refunds**: Money held for orders, charges, return some of the 50%.
- [ ] **Spending**: A received order adds the vendor bill, if you want.
- [ ] **Reports and close the day**: Order money and charges on their own lines.
- [ ] **Club and gifts**: Late visits counted. Give a wash back, or add days to a gift.

## Team app

- [ ] **New car**: In stock or must order. Take 50%. Start now or tomorrow. Finish tonight for late washes.
- [ ] **Today**: Stays tonight, running late, dropped off the evening before.
- [ ] **Coming in**: Product is on the shelf.
- [ ] **Car arrives**: Correct the size, paint not ready, late arrival with a new ready time.
- [ ] **Bays**: Warning before the next car would have to wait.
- [ ] **Job page**: What was used and the roll number. Stop midway.
- [ ] **Handover**: Rest to pay, from the order.
- [ ] **Quotes from the garage**: Mark a part as “must order”.
- [ ] **Customer and car search**: Shows an open order.
- [ ] **Alerts**: Car added, moved, removed, stays tonight, product here.

## Website

- [ ] **Terms**: Paying, orders, moving, cancelling, missed visits, Club, gifts, refunds.
- [ ] **Questions**: How do I pay, can I move or cancel, what if you must order it.
- [ ] **Service pages and prices**: In stock or We order this, from the same stock.
- [ ] **Club and gift pages**: The late visit rule in one line.
