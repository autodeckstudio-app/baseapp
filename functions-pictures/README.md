# Car pictures

One function, `makeCarPicture`. A customer (or the team) adds a photo of a car; a moment later the app shows that car
cut out, standing in the AutoDeck studio, with the AutoDeck name on its number plate.

1. `publishVehiclePhoto` saves the photo as before and writes a ticket in `carPictures`.
2. `makeCarPicture` wakes, finds the car and its plate, and saves `cover.cut.<id>.webp` (1200 x 900, see-through, wheels
   at 700) next to it.
3. The car's `photoUrl` moves to the new picture, only if that photo is still the car's photo. The first photo, which
   shows the real plate, is deleted.

A photo from before this existed is sent here once, the first time its owner opens the car (`askForPicture` in
`functions/src/lib/car-picture-ticket.ts`). Such a picture is never offered to other customers.

A photo with no car, a very small car, or a car that runs out of the frame stays as it is.

It lives apart from `functions` because its tools are large (about 230 MB of models, fetched while it is being built and
checked by fingerprint, see `src/models.ts`). It is not part of the pnpm workspace; it has its own `package-lock.json`.

- Check: `npm ci && npm run typecheck && npm run build && npm test`
- Deploy: `scripts/cs-deploy.sh` does it after the main functions, with the `firebase.json` in this folder.
- The apps work without it: photos then simply stay as they were taken.

The real cars shown before a customer adds a photo (`packages/core/src/car-library.ts`,
`apps/customer/public/cars/real`) came out of the same maker, from free Pexels photos. To add one: run a photo through
`carPicture`, save `<id>.webp` and a 240 px wide `<id>-s.webp`, and add its line to the list.
