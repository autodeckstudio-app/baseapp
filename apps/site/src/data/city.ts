// What this city does to a car, and what helps. General knowledge, no product claims.
export const CITY_WEAR = [
  { key: "sun", name: "Sun", does: "Heat and light fade paint, dry out trim and bake in bird droppings.", helps: "Shade, a quick wipe the same day, and a coating or film.", href: "/services/ceramic-coating", link: "Coating" },
  { key: "dust", name: "Dust", does: "A dry cloth drags dust over the paint. That is where the fine scratches come from.", helps: "Rinse first, then soft hands.", href: "/services/washing", link: "Washing" },
  { key: "rain", name: "Monsoon", does: "Drops dry into marks, and mud sits where you cannot see it.", helps: "Dry the car after rain, and guard the underside.", href: "/services/paint-protection#underbody", link: "Underbody" },
  { key: "road", name: "Highway", does: "Small stones chip the bonnet and bumper down to the metal.", helps: "Only film takes that hit. A coating does not.", href: "/services/paint-protection", link: "Paint film" },
] as const;
