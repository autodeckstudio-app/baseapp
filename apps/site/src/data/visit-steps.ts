// What happens to a car at the studio, with the same five stage names the app shows.
export const VISIT_STEPS = [
  { name: "Car is here", line: "We check it in with you and take photos. You go on with your day.", screen: "Car is here", sub: "Checked in", shot: "dark", done: 10 },
  { name: "Working on it", line: "See how long is left. No need to call.", screen: "90 min to go", sub: "Working on it", shot: "paint", done: 45 },
  { name: "Final check", line: "We go over the car before we call it done.", screen: "Final check", sub: "Almost there", shot: "front", done: 80 },
  { name: "Ready", line: "You get a message, with photos of the work.", screen: "Ready for you", sub: "Pick it up when you like", shot: "hero", done: 100 },
  { name: "Handed over", line: "The bill, the photos and any brand warranty stay with your car.", screen: "All yours", sub: "Bill and photos saved", shot: "hero", done: 100 },
] as const;
