// The building, room by room, in the order you walk it on the website.
export const ROOMS = [
  { name: "Studio", line: "Upstairs. Coating, film and detailing, under even light.", short: "Coating, film, detailing", file: "room-hall", alt: "The dark studio hall under bright light frames, a deep blue sedan in the middle" },
  { name: "Garage", line: "Below. Service, repairs, and the parts we take out.", short: "Service and repairs", file: "room-garage", alt: "The lit garage with two cars inside" },
  { name: "Wash bays", line: "Beside the ramp. Foam, soft hands and a vacuum.", short: "Foam, hand wash, vacuum", file: "room-foam", alt: "A Mercedes in foam under the AutoDeck sign" },
] as const;
