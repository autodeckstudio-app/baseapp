# The car library

Real photos of cars the customer app shows until a customer adds their own. One photo per model and shape; `make.py` repaints it in every colour that car is sold in.

1. Find a free photo (CC BY, CC BY-SA, CC0 or public domain): front three-quarter view, whole car, no people or stickers. Only **red or orange** and **white** cars can be repainted well.
2. Run it through the picture maker in `src/car-picture.ts` (cut out, our plate, studio light) and save it as `<id>.webp`.
3. Add the car to `cars.json`. `how` is the paint it was photographed in. `keep` lists points on parts that are never painted, on a 1000 x 750 view: glass, wheels, lamps, the plate. `[x, y, 0]` means "not this". A part it cannot find is outlined by hand: `{"shape": [[x, y], ...]}`. `dark` (0.12 unless given) is how dark a white car's paint may get in shade before it counts as black trim.
4. Look at `to` and `from`: a new shape is a different car.
5. `python make.py <cut-outs> <folder with the SAM model files>`, then look at every picture at full size.

It also writes `packages/core/src/car-library-list.ts` and the makers' names on the website's credits page. The licences ask for both the name and a note of what changed.
