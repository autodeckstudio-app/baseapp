# autodeck.in

The public website: the gate into the app. Astro, static pages, no framework in the browser.

| Page | Answers |
| --- | --- |
| `/` | What does my car need? Tap the part, see the fix and the price. Then: everything we do, how a visit goes, how to find the right door |
| `/services`, `/services/<slug>` | What do you do and where do prices start? |
| `/shop` | What is on the shelf? |
| `/cars` | Which cars are for sale? |
| `/app`, `/faq`, `/terms`, `/privacy`, `/credits` | The rest |

- **Live data** (`src/lib/live.ts`): menu and prices from `getPublicCatalogue`, cars from `listPublicCarListings`, store from `getPublicStore`. Nothing is typed into the site. While the store is closed or cannot be read, the page says the shelf is being filled.
- **Your car** (`src/lib/my-car.ts`): the picked car stays in the browser and goes along on every link into the app, where Add a car starts with it filled in (`apps/customer/src/lib/car-from-site.ts`).
- **Pictures**: `scripts/copy-pictures.mjs` copies the cars from the apps before every build. Only the wide studio pictures live here (`public/pictures/wide`, made by `scripts/car-pictures/wide.py`).
- **Colours and icons** come from `packages/ui`; service words from `packages/core/src/service-words.ts`.

```bash
pnpm --filter @autodeck/site dev
pnpm --filter @autodeck/site test
```

A local run reads live data unless `PUBLIC_FUNCTIONS_ORIGIN` points at the emulator.
