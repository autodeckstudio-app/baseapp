# Car pictures

Makes the pictures of real Indian cars that all three apps show, in ten paints. Run in this order, one car at a time. The scripts expect a working folder at `/work/cars` with the 3D models in `glb/` and Blender as a Python module.

1. `run.sh cut:<model>:<prefix>` films the car alone from three sides (`render.py`), for Team and Office.
2. `run.sh pic:<model>:<prefix>` films it in the studio, lit and dark (`stage.py`), for the customer app. It also writes where the parts of the car sit; those numbers go into `packages/core/src/car-parts.ts`.
3. `run.sh cover:<model>:<prefix>` drops the orange cover on the car and pulls it off (`cover.py`).
4. `run.sh svc:<model>:<prefix>` films the four close-ups on the Services pages, one of them wet (`closeups.py`). `DO=svc paint.py` and `export.py svc` finish them into `public/services`. The cabin there is one picture for every car.
5. `paint.py`, `cover-mix.py` and `covered.py` mix every paint from one white and one black film, so a new colour needs no new filming.
6. `export.py pic|cut|cover <prefixes>` writes the finished pictures into each app's `public/cars`.
7. `wide.py <model> <prefix> 14` films the wide studio for the website and prints where the parts sit (`CAR_PARTS_WIDE` in `packages/core/src/car-parts.ts`); `wide-paint.py <prefix>` paints it. Save the PNGs as WebP into `apps/site/public/pictures/wide`.

`real.py` and `studio.py` hold the light, the room and the clean-up for each model.

A new car also needs a line in `packages/core/src/car-shapes.ts`, its maker on `apps/site/src/pages/credits.astro` and in `CAR_CREDIT`. The 3D models are in the owner's Drive folder "AD - 3D Models" (CC BY 4.0, makers must be credited) and are not kept here.
