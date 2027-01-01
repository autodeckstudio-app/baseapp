# Design rules

One page for how screens look, move and speak in the customer app, the Team
app (studio floor) and the Office app (admin). Every new or rebuilt screen is
checked against it. The design boards show the screens; this page holds the
rules behind them. Code names stay in `naming.md`.

Agreed with the owner on 16 Dec 2026.

## The four rules

1. **One main button, pinned, same spot on every step.** 48 tall at the
   bottom. It never jumps between steps. Everything else on the screen is a
   quiet text link. Buttons are always one line.
2. **The full price shows before the tap.** Service, extras, pickup and total
   sit next to the button. The total is the biggest number. No surprise on the
   next screen. Prices still come from the server, in paise.
3. **Motion is quick and on the thing you touched.** 0.12 to 0.32 seconds,
   never over 0.4. The button you tapped changes; nothing pops up elsewhere.
   Customer app only: a page or sheet may take up to 0.42, and the view may travel
   through the hall for up to 1.5 behind it. Words and buttons never wait for it
   (`docs/STUDIO-WORLD-PLAN.md`).
   Movement is smooth and seamless (owner, 24 Dec 2026): the browser runs it,
   with `transform` and `opacity` in CSS, never a script timer or a size change,
   and it starts only when the next page is there. Check it with the phone slowed
   down 4 times. The Office shutter after sign-in is the one longer movement, 0.8 s.
   Every screen also works with motion off (`prefers-reduced-motion`).
4. **Forms never lose your work.** Label above the box. Checked when you leave
   it. The message says how to fix it. Back returns to the same place with the
   answers kept.

## Sizes

| Thing | Value |
| --- | --- |
| Side margin | 16 in the customer and Team apps |
| Spacing steps | 8, 16, 24, 32 and on in eights. 4 only for a tight gap inside one line or between a title and its own line |
| Main button | 48 tall on a page, 44 in a pinned bar or a card. Pill corners |
| Touch area | Never under 44, the one size off the grid. A smaller button gets the rest as unseen room around it |
| Corners | Card 16, button and box 12, sheet 24 |
| Row height | 56 with a car or service, 48 text only |
| Text, all apps | Four sizes: 24 the one first read, 16 section names, 14 body and rows, 12 small print. Nothing in between (`four-sizes` check). Boxes people type in are 16 |
| Gaps, customer | 24 between sections, 8 from a title to its content. The page container sets the gap, a section adds none of its own |
| First read | One per screen, 24: the page name, the amount or the next step |
| Glass | One recipe (`paneGlass`, `glassPane`; `--of-glass` in Office) for every bar, sheet and pop-up: nearly solid, a blur of 16, a thin edge. Solid where the browser cannot blur |
| Soft light | Every page fades from light at the top to its flat ground. Never behind a list or a table |
| Shadow | Only on things that float: sheets, menus, pinned bar |
| Motion | Tap 0.12 s, icon 0.18 s, tab and sheet 0.24 s, page 0.32 s |
| Fonts | Montserrat for titles, Inter for text |

## Patterns

| Pattern | How it behaves |
| --- | --- |
| Grey button says why | A disabled main button shows one line under it: what to do to continue ("Pick a drop-off time to continue."). |
| Check on leaving | A field is checked on blur, not on every key. The error says how to fix it ("Enter all 10 digits, like 98765 43210."). |
| Selected state | Black 2px border and a tick. Orange only marks selected or active. |
| The button says it worked | After a save, the button turns green with the result ("Saved") for about 1.5 s, then resets. |
| Hold to confirm | Cancel, delete and void are a red outline button held for 1.2 s. Letting go stops it. A hint line says so. |
| Tabs that slide | Pill tabs; the pill slides in 0.24 s. |
| Grey shapes while loading | Skeleton blocks in the shape of the content, never a spinner on a whole screen. |
| Button becomes progress | Pay and uploads fill the button as a bar, then show the result ("Paid ₹16,500"). |
| Menu from its button | The "..." menu grows from its button. A destructive item is last, red, after a divider. |
| Search that forgives typos | "ceramik" finds Ceramic coating and says "Showing results for ceramic". |
| Page scene | Each main page opens with its own dark studio photo, its name, one line of live detail and at most one action (`PageScene`). No two pages share a picture. Quiet pages (Notifications, Settings, Messages) use a 3D object and the title on one line (`ObjectHeader`). |
| Tab head | The five main tabs open with one low row: the tab's own object, its name and one live line (`TabHead`). No large plain headings. |
| Card and lines | Lists sit in one card with a thin border and hairlines between rows (`cardBox`, `listBox`, `Pane`). Never bare rows on the page, never a card inside a card. Text stays compact so a row fits one or two lines. |
| Service area page | Wash, Protection, Detailing, Garage and Modifications share one layout (`AreaPage`): photo, filters, sections, then rows with a picture, a name, what you get, the price and one button. |
| Explore next | Two photo tiles at the foot of a page lead to related pages, each with the picture that page opens with. Not on Bookings, which holds only booking content. |
| One line first | Picture beside words, status beside a name, price beside a service. A second line only when the text needs it. |
| Bottom bar | Glass, 48 tall, icons only, a small light over the open tab (`NavLamp`, `navGlass`). Dark glass for customers, light glass for the team. |
| Pick, do not type | A row of pills (`PickRow`) wherever a tap can replace typing: car brand, model, colour. The picked one is black. The car list (`car-models.ts`) then sets the size. |
| Empty state | One line on what is missing and one action ("No cars yet", Add a car). |

## Where each pattern is used

**Customer app**

- Pinned button with total: Book, Service page, Checkout, Pay, Garage quote, Store product.
- Picked for you: last car, last service and the next free time on Book.
- Check on leaving: Sign-up, Add a car, Add a paper, Ask for a garage quote, Check-up.
- Grey button says why: Book (pick a time), Add a car (enter the plate), Pay.
- Hold to confirm: cancel a booking, remove a car, delete account.
- Menu from its button: the "..." on a booking and on a car.
- Grey shapes while loading: Home, Bookings, My cars, Store.
- Search that forgives typos: Services and Store search.
- Back keeps your place: Services list, Store, Bookings history.
- Icons only: bottom tab bar (each icon still has a spoken name).
- Recently viewed: Store only.

**Team app (studio floor)**

- Pinned button: Job page stage button, Car here, Hand over, Take payment.
- Picked for you: walk-in remembers the customer and their last car and work.
- Check on leaving: New car, Write quote, Running late.
- Grey button says why: Hand over (tick the checks), New car (pick a job).
- The button says it worked: every stage update on the Job page.
- Hold to confirm: cancel a job, hand a car over without payment.
- Tabs that slide: Today, Bays and Later days.
- Grey shapes while loading: Today and Bays.
- Big buttons near the thumb; screens used all day move as little as possible.
- Button becomes progress: photo uploads and taking payment.

**Office app (admin)**

- Pinned save bar: Services, Garage quotes, Club, Setup.
- Full price beside the button: Bills, Day close, Garage quote approval.
- Check on leaving: every form (prices, staff, setup).
- Grey button says why: Publish, Close the day, Approve a quote.
- The button says it worked: Save and Approve.
- Menu from its button: the "..." on each row; Delete last, in red, after a line.
- Hold to confirm: delete, cancel or void anything.
- Search that forgives typos: Customers, Bookings, Services, Store orders.
- Back keeps your place: tables keep their scroll and filters.
- Tabs that slide: Reports (Today, Week, Month).
- Shorter text lines: notes and terms stop at about 66 letters wide.

## Words on screen

One word for one thing in all three apps.

| Use | Not | Notes |
| --- | --- | --- |
| Garage quote | garage price, estimate | Staff "write a quote"; the office approves it. |
| Bill | invoice, receipt | The PDF itself is headed "Tax invoice". |
| Club | membership | The programme. Its tiers are plans: Starter, Silver, Gold, Platinum. |
| Pickup and drop | we collect | Car transport. "Collect" only means the customer coming to the studio. |
| Booking | | Before the car arrives. |
| Visit | | At the studio. Staff may say "job". |
| Check-up | inspection | |

**Stages**, the same five everywhere: Car is here, Working on it, Final check,
Ready, Handed over.

**App names**: AutoDeck (customers), AutoDeck Team (staff), AutoDeck Office
(admin). "AutoDeck Studio" is the place.

## Kept from the owner's decisions

- The main button stays black. Orange only marks what is selected or active.
- No address search with a map pin (needs Google's paid service). Saved
  addresses instead, last one filled in.
- No blur fades, mask reveals or cards growing into pages. Pages slide in
  quickly instead.
- Home's Club card and service tiles move gently on their own (owner, 23 Dec
  2026): only position and light, stopped off screen and for reduced motion
  (`HomeMotionStyle`). Nowhere else.
- Six small movements answer a touch (owner, 29 Dec 2026), all in
  `ui/touches.tsx`: a price rolls to its new figures; the main button changes
  its words and shows a ring that closes into a tick; the search icon opens
  into the bar and folds back (the one allowed reveal); rows of a list arrive
  one after another, only the first time a page opens; an item travels on a
  curve into the bag, which gives a little; tab icons go from outline to
  filled. Use these pieces, do not add a seventh. While a new price loads, the
  old one stays up with the button off.
- Check every customer screen at 360 and at 430 wide.
- No live driver map. No photos at every job stage. Never show the number of
  bays. Show the studio photo whole, never cropped. Use the real AutoDeck logo.

- **Navigation and fingers.** The navigation is on every page; a page's own button bar sits above it. It makes
  way only for a step: booking, paying, adding a car, taking a car in. A side swipe does what tapping the next tab
  does, a swipe on a car's picture shows the customer's next car, a pop-up from the bottom drags closed, and
  pulling down on a main page loads it again. All of it lives in `packages/ui/src/web/touch.ts`: mark the part,
  write no gesture code in a page. Payment pop-ups never close by dragging.

## Not copying

- Magnetic buttons, cards that tilt under the finger, liquid effects: heavy on
  mid-range Android, or mouse only.
- Hiding services to cut choices. Every service stays; we group and order
  instead.
- GoMechanic's look or layout.
