// The live reader, run on answers from the studio: good ones, odd ones and broken ones.
import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const { outputFiles } = await build({ stdin: { contents: 'export * from "./src/lib/live"; export * from "./src/lib/links";', resolveDir: new URL("..", import.meta.url).pathname, loader: "ts" }, bundle: true, write: false, format: "esm", define: { "import.meta.env": "undefined" } });
const live = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`);
const answer = (body, ok = true) => { globalThis.fetch = async () => ({ ok, json: async () => body }); };
const row = (id, priceLabel, family, extra = {}) => ({ id, name: `Service ${id}`, description: "One\n- Two\n\n", priceLabel, customerMenu: { home: "paint", family }, ...extra });

test("prices only pass in the two shapes the studio uses", () => {
  for (const ok of ["From ₹6,500", "₹600", "₹1,25,000", "From ₹999.50", "Studio inspection"]) assert.equal(live.priceText(ok), ok);
  for (const bad of ["₹6,500 - ₹12,000", "From ₹6,500 + GST", "6500", "Rs 500", "<b>₹500</b>", "₹", null, 500]) assert.equal(live.priceText(bad), "");
});
test("the menu is grouped by kind of work and shows the lowest price", async () => {
  answer({ services: [row("a", "From ₹90,000", "PPF"), row("b", "₹85,000", "PPF"), row("c", "₹18,000", "Ceramic"), row("d", "Studio inspection", "PPS"), row("bad id!", "₹1", "PPF"), row("e", "₹5 only", "Glass"), { id: "x" }, null] });
  const list = await live.liveServices(true);
  assert.deepEqual(list.map((s) => [s.id, s.kind]), [["a", "film"], ["b", "film"], ["c", "ceramic"], ["d", "sprayed-film"], ["e", "glass"]]);
  assert.deepEqual(list[0].points, ["One", "Two"]);
  assert.equal(live.startsAt(list, "film"), "From ₹85,000");
  assert.equal(live.startsAt(list, "ceramic"), "₹18,000");
  assert.equal(live.startsAt(list, "film", "ceramic"), "From ₹18,000");
  assert.equal(live.startsAt(list, "sprayed-film"), "Price after a look");
  assert.equal(live.startsAt(list, "glass"), "Price after a look");
  assert.equal(live.startsAt(list, "wash"), "");
  answer({ services: [row("a", "₹1", "PPF"), row("b", "₹2", "PPF"), row("c", "₹3", "PPF")], supply: { a: "stock", b: "order", c: 4 } });
  assert.deepEqual((await live.liveServices(true)).map((s) => s.supply), ["stock", "order", null]);
});
test("a menu that cannot be read is an error, never an empty menu, and the next try starts fresh", async () => {
  answer({}, false); await assert.rejects(live.liveServices(true));
  answer({ nope: 1 }); await assert.rejects(live.liveServices());
  answer({ services: [] }); assert.deepEqual(await live.liveServices(), []);
});
test("cars for sale never show a price, a plate, an owner or an unreviewed photo", async () => {
  const car = { id: "c1", status: "live", make: "Hyundai", model: "Creta", variant: "SX", year: 2021, kmDriven: 42150, fuel: "diesel", gearbox: "automatic", askingPricePaise: 90000000, sellerName: "Someone", photoUrl: "https://evil.test/a.jpg" };
  answer({ result: { listings: [car, { ...car, id: "c2", status: "sold" }, { ...car, id: "c3", model: "Creta GJ01AB1234" }, { ...car, id: "c4", status: "reserved", variant: undefined }] } });
  const cars = await live.liveCars();
  assert.deepEqual(cars, [{ id: "c1", name: "Hyundai Creta SX", year: "2021", facts: ["42,150 km", "Diesel", "Automatic"], reserved: false }, { id: "c4", name: "Hyundai Creta", year: "2021", facts: ["42,150 km", "Diesel", "Automatic"], reserved: true }]);
});
test("the shelf shows products only while the store is open", async () => {
  const p = { id: "p1", name: "Scent", department: "Scent", blurb: "", priceLabel: "₹650", fittedAtStudio: false, facts: [{ label: "Size", value: "8 ml" }, {}], limitedCount: null, variants: [{ label: "M", soldOut: true }], soldOut: false, stock: 12 };
  answer({ open: true, products: [p, { ...p, id: "p2", priceLabel: "free" }] });
  const shelf = await live.liveShelf();
  assert.equal(shelf.items.length, 1);
  assert(!("stock" in shelf.items[0]));
  assert.deepEqual(shelf.items[0].facts, [{ label: "Size", value: "8 ml" }]);
  answer({ open: false, products: [p] }); assert.deepEqual(await live.liveShelf(), { open: false, items: [] });
  answer({}, false); await assert.rejects(live.liveShelf());
});
test("links into the app take the picked car along, and nothing when no car was picked", () => {
  assert.equal(live.appLink("/catalogue?home=paint", { make: "Maruti Suzuki", model: "Swift", colour: "Red" }), "https://app.autodeck.in/catalogue?home=paint&carMake=Maruti+Suzuki&carModel=Swift&carColour=Red");
  assert.equal(live.appLink("/", null), "https://app.autodeck.in/");
  assert.equal(live.bookPath("paint-protection"), "/catalogue?home=paint&family=PPF");
  assert.equal(live.bookPath("garage"), "/catalogue?home=garage");
});
