# Customer app installed experience and responsiveness

Scope: existing customer Expo app and public website installation handoff. No
rebuild, new paid dependencies, Admin/Studio change, or server business rules.
Use separate branches from current main. Owner reviews and promotes deployments.

## Release sequence

| Increment | Scope | Required proof |
| --- | --- | --- |
| Installation | Early install offer, canonical customer origin, standalone and safe areas, relevant help | iPhone Safari (Open as Web App), Android Chrome native and manual install, in-app link guidance, old icon replacement; no guide inside installed app or booking |
| Navigation state | Preserve visited tab history and scroll; only explicit reselect resets | Home, Services, Bookings, Garage, You; browser/hardware Back, deep links, nested routes, account switch, accessible focus; no document reload between internal screens |
| Responsive rendering | Inventory blocking route loaders; render correct, account-scoped known data immediately; local placeholders for missing details | Cold/warm route traces, weak connection, no stale car/account crossover, no flash of empty or false status |
| Route warming | Preload only high-probability route code after first interaction/idle; check Expo SDK compatibility and effect side effects before mounting screens | Compare transfer and request count, 4G and data saver; no speculative booking/payment calls |
| Motion | Lightweight, direction-aware web transitions on content (not global navigation); honor reduced motion, focus and gestures | Measure dropped frames on mid-range Android; verify older browsers, keyboard and VoiceOver/TalkBack |
| Safe offline/update | Public/static assets only in service worker; account-scoped in-memory data; stale content explicitly labeled; do not activate update over booking/payment | Offline start and reconnect, version upgrade, sign-out/account isolation, fresh server price/slot/payment status, no duplicate submissions |

## Measure before claiming completion

Use the browser preview at 360 CSS px and physical iPhone/Android with the
installed app. Record at least five cold and ten warm runs per critical
journey (Home to Services to detail, bookings and Garage). Report device,
connection/CPU setting, median and p95. On representative mid-range devices:
target visible touch acknowledgement within 100 ms, warm route shell visible
within 300 ms and smooth motion near 60 FPS on 60 Hz devices. These are targets,
not measured results. Test reduced motion and offline/slow network explicitly.
Use the existing web-vitals instrumentation; compare against baseline rather
than claiming improvement from animation alone.

Cold startup, authentication, initial data requests and external payment
handoffs have separate timing budgets. Do not hide failures or weaken accuracy
to meet targets. The price/availability/payment server remains authoritative.

A release requires green repo checks, unit and render suites, emulator and
browser journey QA, preview screenshots and owner approval. Record remaining
device-only checks before marking a PR ready. Keep unrelated design changes
out of performance PRs.
