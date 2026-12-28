# autodeck.in

The public website: the gate into the app. Astro, static pages, no framework in the browser.

| Page | Answers |
| --- | --- |
| `/` | What does my car need? Pick the car and the work, see today's price, book it in the app. Then real work, how a visit goes, a walk through the building, how to find us |
| `/services`, `/services/<slug>` | What do you do, how does it go, and where do prices start? |
| `/work`, `/studio` | Can I trust you with my car? Real cars, and the building room by room |
| `/shop`, `/cars` | What is on the shelf, and which cars are for sale? |
| `/app`, `/guides`, `/faq`, `/terms`, `/privacy`, `/credits` | The rest |

- **Live data** (`src/lib/live.ts`): menu and prices from `getPublicCatalogue`, cars from `listPublicCarListings`, store from `getPublicStore`. Nothing is typed into the site. While the store is closed or cannot be read, the page says the shelf is being filled.
- **Your car** (`src/lib/my-car.ts`): the picked car stays in the browser and goes along on every link into the app, where Add a car starts with it filled in (`apps/customer/src/lib/car-from-site.ts`).
- **Pictures**: `scripts/copy-pictures.mjs` copies the cars from the apps before every build. Photos of the studio's own work are in `public/pictures/real`; number plates and faces are hidden in the files. Pictures that are drawn, or taken from free photo libraries, never go on Our work (`src/data/real-work.ts`).
- **Motion**: the surface behind every page (`scripts/background.ts`), the opening shot (`scripts/opening.ts`) and the walk through the building (`scripts/walk.ts`) are drawn on the phone's graphics chip with one small helper (`lib/shader.ts`). Where that is not possible, or the visitor asks for less motion, the still pictures stay.
- **Colours and icons** come from `packages/ui`; service words from `packages/core/src/service-words.ts`.

```bash
pnpm --filter @autodeck/site dev
pnpm --filter @autodeck/site test
```

A local run reads live data unless `PUBLIC_FUNCTIONS_ORIGIN` points at the emulator.
