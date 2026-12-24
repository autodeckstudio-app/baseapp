import { PAINT_HEX, addedColours, squashCar } from "./car-additions.js";

/**
 * Factory colours by car, as each brand names them on its own India site or brochure
 * (AutoDeck Car Master sheet, 24 Dec 2026). Two-tone roofs are left out: the body
 * colour is what matters here. The swatch is our own close match, not a paint code.
 */
const SHADES: Record<string, string[]> = {
  "#17181B": ["Abyss Black", "Attitude Black", "Aurora Black", "Blackish Ageha", "Bluish Black", "Crystal Black", "Deep Black", "Ebony Black", "Fusion Black", "Glossy Carbon Black", "Magic Black", "Metal Black", "Midnight Black", "Napoli Black", "Onyx Black", "Sparkling Black", "Starry Black", "Stealth Black", "Timeless Black", "Titanium Black", "Titanium Black Matte", "Twilight Mist Black"],
  "#1B2436": ["Starry Night"],
  "#1D3566": ["Caspian Blue", "Classy Blue", "Classy Blue Matte", "Dark Blue", "Imperial Blue", "Jeans Blue", "Mystic Sapphire", "NEXA Blue", "Nebula Blue", "Obsidian Blue", "Opera Blue", "Oxford Blue", "Royal Blue"],
  "#1E3E55": ["Oceanic"],
  "#1F4A3D": ["Robust Emerald"],
  "#1F6A6A": ["Digital Teal Green"],
  "#1F7F9C": ["Cyantafic"],
  "#2A6C8F": ["Pool Side"],
  "#2E4B3A": ["Avocado", "Deep Forest", "Evergreen", "Forest Green", "Mountain Jade Green", "Mystic Jadeite Green", "Nordic Forest", "Seaweed Green"],
  "#2F65A7": ["Arctic Blue", "Brisk Blue", "Celadon Blue", "Frost Blue", "Hazel Blue", "Infinity Blue", "Insta Blue", "Lava Blue", "Luster Blue", "Ocean Blue", "Speedy Blue", "Spunky Blue", "Zanskar Blue"],
  "#3E4247": ["Dark Gun Metal Matte", "Xclusive Matte Graphite"],
  "#4B4F55": ["Panthera Metal"],
  "#4E9A3A": ["Mamba Green"],
  "#5B3A29": ["Caffeine Brown", "Dignity Brown", "Nutmeg Brown", "Rustic Brown"],
  "#6B6A4C": ["Brave Khaki", "Olive Bronze", "Pewter Olive", "Ranger Khaki"],
  "#6B7078": ["Amazon Grey", "Carbon Steel", "Carbon Steel Grey", "Concrete Grey", "Daytona Grey", "Ecotronic Grey", "Ecotronic Grey Matte", "Galaxy Grey", "Gaming Grey", "Glistening Grey", "Grandeur Grey", "Granite Grey", "Gravity Grey", "Havana Grey", "Iconic Grey", "Magma Grey", "Metal Ash", "Metallic Grey", "Meteoroid Grey", "Pebble Grey", "Pure Grey", "Shadow Grey", "Titan Grey"],
  "#6E1420": ["Flare Garnet Red"],
  "#6E8F73": ["Shimla Green"],
  "#7A1424": ["Ruby Velvet"],
  "#7A6448": ["Avant-Garde Bronze"],
  "#8A6B45": ["Golden Bronze"],
  "#8B9197": ["Battleship Grey", "Steel Grey"],
  "#8E4A2B": ["Burnished Copper", "Burnt Sienna", "Supernova Copper"],
  "#9A9EA2": ["Cement Grey"],
  "#A5161C": ["Auburn Red", "Bengal Rouge", "Cherry Red", "Dragon Red", "Emotional Red", "Fearless Red", "Fiery Red", "Fire Red", "Gallant Red", "Glaze Red", "Intense Red", "Magma Red", "Nitro Crimson", "Opulent Red", "Radiant Red", "Sizzling Red", "Sportin Red", "Tango Red", "Velvet Red", "Wild Cherry Red"],
  "#B99B62": ["Cosmic Gold", "Golden Brown", "Gravity Gold Matte", "Premium Earth Gold"],
  "#BCC1C7": ["Artemis Silver", "Aurora Silver", "Blade Silver", "Brilliant Silver", "Diamond Silver", "Dsat Silver", "Enticing Silver", "Ivory Silver", "Ivory Silver Matte", "Lunar Silver", "Moonlight Silver", "Pewter Silver", "Reflex Silver", "Silky Silver", "Silver", "Sparkling Silver", "Splendid Silver", "Typhoon Silver"],
  "#C3AD8A": ["Caramel", "Dune Beige", "Grassland Beige", "Neutral Beige", "Rockey Beige"],
  "#D9581C": ["Lucent Orange", "Novel Orange", "Sunrise Copper Orange"],
  "#D9C22A": ["Citrine Yellow", "Oasis Yellow"],
  "#F4F5F6": ["Arctic White", "Astra White", "Atlas White", "Cafe White", "Candy White", "Clear White", "Diamond White", "Everest White", "Frost White", "Glacier White", "Ice Cool White", "Optic White", "Pearl White", "Platinum White", "Polar White", "Precious White", "Pristine White", "Snow White", "Storm White", "Super White", "White"],
};
const HEX = new Map(Object.entries(SHADES).flatMap(([hex, names]) => names.map((n) => [n, hex] as const)));
const FACTORY: Record<string, Record<string, string[]>> = {
  "Maruti Suzuki": {
    "Alto K10": ["Silky Silver", "Granite Grey", "Sizzling Red", "Speedy Blue", "Premium Earth Gold", "White", "Bluish Black"],
    "Celerio": ["Speedy Blue", "Glistening Grey", "Arctic White", "Silky Silver", "Fire Red", "Caffeine Brown", "Bluish Black"],
    "Wagon R": ["White", "Silky Silver", "Magma Grey", "Gallant Red", "Pool Side", "Nutmeg Brown", "Bluish Black"],
    "Swift": ["Sizzling Red", "Luster Blue", "Novel Orange", "Magma Grey", "Splendid Silver", "Arctic White"],
    "Grand Vitara": ["Arctic White", "Grandeur Grey", "Midnight Black", "NEXA Blue"],
    "XL6": ["Arctic White", "Brave Khaki", "Grandeur Grey", "NEXA Blue", "Opulent Red", "Splendid Silver"],
    "Ertiga": ["Auburn Red", "Arctic White", "Splendid Silver", "Magma Grey", "Oxford Blue", "Dignity Brown"],
    "Eeco": ["White", "Silky Silver", "Bluish Black", "Glistening Grey", "Brisk Blue"],
  },
  "Hyundai": {
    "i20": ["Amazon Grey", "Abyss Black", "Fiery Red", "Atlas White", "Starry Night", "Titan Grey"],
    "i20 N Line": ["Starry Night", "Titan Grey", "Atlas White", "Titanium Black"],
    "Aura": ["Atlas White", "Typhoon Silver", "Abyss Black"],
    "Verna": ["Polar White", "Ebony Black", "Silver", "Fiery Red", "Diamond Silver"],
    "Exter": ["Abyss Black", "Ranger Khaki", "Starry Night", "Atlas White", "Titan Grey"],
    "Venue": ["Mystic Sapphire", "Hazel Blue", "Dragon Red", "Atlas White", "Titan Grey", "Abyss Black"],
    "Venue N Line": ["Dragon Red", "Hazel Blue", "Atlas White", "Abyss Black", "Titan Grey"],
    "Creta": ["Robust Emerald", "Fiery Red", "Ranger Khaki", "Abyss Black", "Atlas White", "Titan Grey", "Starry Night", "Ecotronic Grey", "Ecotronic Grey Matte", "Titanium Black", "Titanium Black Matte"],
    "Creta N Line": ["Ecotronic Grey Matte", "Titanium Black", "Titanium Black Matte", "Atlas White"],
    "Bayon": ["Fiery Red", "Atlas White", "Ecotronic Grey", "Golden Bronze", "Titanium Black", "Classy Blue", "Titanium Black Matte", "Classy Blue Matte"],
    "Alcazar": ["Pewter Silver", "Mystic Jadeite Green", "Timeless Black", "Astra White", "Burnished Copper", "Evergreen"],
    "Ioniq 5": ["Midnight Black", "Optic White", "Gravity Gold Matte", "Titan Grey"],
  },
  "Tata": {
    "Tiago": ["Daytona Grey", "Pangong Pulse", "Pristine White", "Pure Grey", "Sobo Surge", "Varanasi Vibrance"],
    "Altroz": ["Dune Glow", "Ember Glow", "Pristine White", "Pure Grey", "Royal Blue"],
    "Punch": ["Bengal Rouge", "Caramel", "Coorg Cloud", "Cyantafic", "Daytona Grey", "Pristine White"],
    "Nexon": ["Daytona Grey", "Grassland Beige", "Ocean Blue", "Pristine White", "Pure Grey", "Royal Blue"],
    "Curvv": ["Glossy Carbon Black", "Nitro Crimson", "Opera Blue", "Pristine White", "Pure Grey"],
    "Harrier": ["Daytona Grey", "Fearless Red", "Nitro Crimson", "Pristine White", "Pure Grey", "Seaweed Green"],
    "Safari": ["Cosmic Gold", "Daytona Grey", "Frost White", "Pure Grey", "Royal Blue", "Supernova Copper"],
    "Sierra": ["Andaman Adventure", "Bengal Rouge", "Coorg Cloud", "Munnar Mist", "Pristine White", "Pure Grey"],
  },
  "Mahindra": {
    "Bolero": ["Stealth Black", "Diamond White", "Dsat Silver", "Rockey Beige"],
    "Bolero Neo": ["Stealth Black", "Jeans Blue", "Rockey Beige", "Pearl White", "Diamond White"],
    "Bolero Neo Plus": ["Pearl White", "Diamond White", "Napoli Black", "Dsat Silver"],
    "Scorpio Classic": ["Galaxy Grey", "Diamond White", "Stealth Black", "Everest White"],
    "Scorpio N": ["Stealth Black", "Everest White", "Deep Forest", "Oceanic", "Galaxy Grey"],
    "Thar": ["Galaxy Grey", "Battleship Grey", "Tango Red", "Everest White", "Stealth Black", "Artemis Silver", "Jeans Blue", "Deep Forest"],
    "Thar Roxx": ["Deep Forest", "Burnt Sienna", "Nebula Blue", "Tango Red", "Battleship Grey", "Everest White", "Stealth Black", "Citrine Yellow"],
    "XUV 3XO": ["Dune Beige", "Deep Forest", "Galaxy Grey", "Nebula Blue", "Tango Red", "Everest White", "Stealth Black", "Citrine Yellow", "Jeans Blue"],
    "XUV 3XO EV": ["Deep Forest", "Galaxy Grey", "Nebula Blue", "Tango Red", "Everest White", "Stealth Black"],
    "XUV400": ["Everest White", "Galaxy Grey", "Nebula Blue", "Infinity Blue", "Arctic Blue", "Stealth Black"],
    "XUV 7XO": ["Galaxy Grey", "Desert Myst", "Midnight Black", "Nebula Blue", "Stealth Black", "Everest White", "Ruby Velvet"],
  },
  "Kia": {
    "Syros": ["Frost Blue", "Ivory Silver", "Ivory Silver Matte", "Gravity Grey", "Imperial Blue", "Magma Red", "Pewter Olive", "Glacier White", "Aurora Black"],
    "Syros EV": ["Frost Blue", "Sparkling Silver", "Gravity Grey", "Imperial Blue", "Intense Red", "Pewter Olive", "Glacier White", "Aurora Black"],
    "Sonet": ["Gravity Grey", "Sparkling Silver", "Intense Red", "Pewter Olive", "Glacier White", "Imperial Blue", "Clear White", "Aurora Black"],
    "Seltos": ["Aurora Black", "Gravity Grey", "Intense Red", "Imperial Blue", "Glacier White", "Sparkling Silver", "Pewter Olive", "Morning Haze", "Magma Red", "Frost Blue", "Ivory Silver", "Xclusive Matte Graphite"],
    "Carens Clavis": ["Ivory Silver", "Sparkling Silver", "Gravity Grey", "Imperial Blue", "Intense Red", "Pewter Olive", "Clear White", "Aurora Black"],
    "Carens Clavis EV": ["Ivory Silver Matte", "Pewter Olive", "Imperial Blue", "Aurora Black", "Glacier White", "Gravity Grey"],
    "Carnival": ["Fusion Black", "Glacier White"],
    "Sorento": ["Imperial Blue", "Dark Gun Metal Matte", "Pewter Olive", "Gravity Grey", "Aurora Black"],
    "EV9": ["Pebble Grey", "Panthera Metal", "Snow White", "Aurora Black", "Ocean Blue"],
  },
  "Toyota": {
    "Glanza": ["Sportin Red", "Cafe White", "Bluish Black", "Digital Teal Green", "Gaming Grey", "Insta Blue", "Enticing Silver"],
    "Taisor": ["Lucent Orange", "Cafe White", "Enticing Silver", "Gaming Grey", "Sportin Red"],
    "Rumion": ["Spunky Blue", "Rustic Brown", "Iconic Grey", "Cafe White", "Enticing Silver"],
    "Urban Cruiser Hyryder": ["Cafe White", "Sportin Red", "Enticing Silver"],
    "Innova Hycross": ["Blackish Ageha", "Attitude Black", "Silver", "Platinum White", "Super White"],
    "Fortuner": ["Platinum White", "Sparkling Black", "Super White", "Attitude Black", "Avant-Garde Bronze"],
    "Camry": ["Attitude Black", "Cement Grey", "Dark Blue", "Emotional Red", "Platinum White"],
    "Land Cruiser": ["Precious White", "Attitude Black", "Neutral Beige"],
  },
  "Honda": {
    "Amaze": ["Meteoroid Grey", "Radiant Red", "Platinum White", "Lunar Silver", "Golden Brown", "Obsidian Blue", "Crystal Black"],
    "Elevate": ["Nordic Forest", "Crystal Black", "Obsidian Blue", "Radiant Red", "Meteoroid Grey", "Lunar Silver", "Platinum White"],
    "ZR-V": ["Twilight Mist Black", "Meteoroid Grey", "Platinum White", "Crystal Black"],
  },
  "Renault": {
    "Kwid": ["Fiery Red", "Zanskar Blue", "Ice Cool White", "Moonlight Silver"],
    "Kiger": ["Oasis Yellow", "Shadow Grey", "Caspian Blue", "Ice Cool White"],
    "Duster": ["Mountain Jade Green", "Pearl White", "Moonlight Silver", "Stealth Black"],
  },
  "Nissan": {
    "Magnite": ["Sunrise Copper Orange", "Flare Garnet Red", "Olive Bronze", "Metallic Grey", "Onyx Black", "Blade Silver", "Storm White"],
    "Gravite": ["Forest Green", "Onyx Black", "Blade Silver", "Storm White", "Metallic Grey"],
  },
  "Skoda": {
    "Kushaq": ["Carbon Steel", "Lava Blue", "Deep Black", "Candy White", "Brilliant Silver", "Cherry Red", "Shimla Green", "Steel Grey"],
    "Octavia": ["Mamba Green", "Magic Black", "Velvet Red"],
  },
  "Volkswagen": {
    "Taigun": ["Lava Blue", "Carbon Steel Grey", "Deep Black", "Wild Cherry Red", "Reflex Silver", "Candy White", "Steel Grey", "Avocado"],
    "Virtus": ["Candy White", "Carbon Steel Grey", "Wild Cherry Red"],
  },
  "MG": {
    "Astor": ["Aurora Silver", "Glaze Red", "Candy White", "Starry Black", "Havana Grey"],
    "Hector": ["Celadon Blue", "Pearl White", "Glaze Red", "Aurora Silver", "Starry Black"],
    "Majestor": ["Pearl White", "Concrete Grey", "Metal Black", "Metal Ash"],
  },
};

export interface CarColour { name: string; /** Close match for a swatch; left out when the name does not say. */ hex?: string }

/** Plain colours, for older cars and cars without a factory list. Any other colour can still be typed. */
export const CAR_COLOURS: Array<{ name: string; hex: string }> = [
  { name: "White", hex: "#F4F5F6" }, { name: "Silver", hex: "#B9BEC5" }, { name: "Grey", hex: "#6B7078" }, { name: "Black", hex: "#17181B" },
  { name: "Red", hex: "#A5161C" }, { name: "Blue", hex: "#1D3F8C" }, { name: "Brown", hex: "#5B3A29" }, { name: "Green", hex: "#2E4B3A" },
];

/** Factory colours of a listed car first, then the plain ones. */
export function coloursFor(car: { make: string; model: string } | null): CarColour[] {
  const own = (car && FACTORY[car.make]?.[car.model]) || [];
  const added = car ? addedColours().filter((a) => squashCar(a.make) === squashCar(car.make) && squashCar(a.model) === squashCar(car.model) && !own.includes(a.colour)) : [];
  return [...own.map((name) => { const hex = HEX.get(name); return hex ? { name, hex } : { name }; }), ...added.map((a) => ({ name: a.colour, hex: PAINT_HEX[a.paint] })), ...CAR_COLOURS.filter((c) => !own.includes(c.name))];
}
export const FACTORY_CARS: Array<{ make: string; model: string }> = Object.entries(FACTORY).flatMap(([make, models]) => Object.keys(models).map((model) => ({ make, model })));

/** The paints we have car pictures for. Every colour name lands on the closest one. */
export const CAR_PAINTS = ["white", "silver", "grey", "black", "red", "blue", "green", "brown", "orange", "gold"] as const;
export type CarPaint = (typeof CAR_PAINTS)[number];

const PLAIN = new Map(CAR_COLOURS.map((c) => [c.name.toLowerCase(), c.hex] as const));
const ANY_CASE = new Map([...HEX].map(([name, hex]) => [name.toLowerCase(), hex] as const));
const NAMED = new Set(Object.values(FACTORY).flatMap((models) => Object.values(models).flat()).map((n) => n.toLowerCase()));
/** A colour name on any list: factory, plain, or added by the office. */
export function knownColour(name: string): boolean {
  const n = name.trim().toLowerCase();
  return ANY_CASE.has(n) || PLAIN.has(n) || NAMED.has(n) || addedColours().some((a) => a.colour.toLowerCase() === n);
}
/** Words people type when the colour is not on a list; the last word in a name says the most ("Pearl White"). */
const WORDS: Array<[RegExp, CarPaint]> = [
  [/white|ivory|pearl/, "white"], [/silver|platinum/, "silver"], [/gr[ea]y|graphite|gun ?metal|titanium/, "grey"], [/black|ebony/, "black"],
  [/red|maroon|wine|crimson/, "red"], [/blue|navy/, "blue"], [/green|olive|teal/, "green"], [/brown|copper/, "brown"],
  [/orange/, "orange"], [/gold|beige|yellow|bronze|champagne/, "gold"],
];

function paintOfHex(hex: string): CarPaint {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b), min = Math.min(r, g, b), light = (max + min) / 2, spread = max - min;
  const strong = spread === 0 ? 0 : spread / (1 - Math.abs(2 * light - 1));
  if (strong < 0.12) return light < 0.2 ? "black" : light < 0.66 ? "grey" : light < 0.86 ? "silver" : "white";
  const turn = max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  const hue = turn * 60;
  if (hue >= 335 || hue < 12) return "red";
  if (hue < 30) return strong > 0.6 ? "orange" : "brown";
  if (hue < 56) return "gold";
  if (hue < 188) return "green";
  return "blue";
}

/** The car picture to show for a colour name; null when nothing is known about the colour. */
export function carPaint(name: string | null | undefined): CarPaint | null {
  const n = (name ?? "").trim().toLowerCase();
  if (!n) return null;
  const hex = ANY_CASE.get(n) ?? PLAIN.get(n);
  if (hex) return paintOfHex(hex);
  const added = addedColours().find((a) => a.colour.toLowerCase() === n);
  if (added) return added.paint;
  const found = WORDS.map(([word, paint]) => ({ paint, at: n.search(word) })).filter((x) => x.at >= 0).sort((a, b) => b.at - a.at)[0];
  return found?.paint ?? null;
}
