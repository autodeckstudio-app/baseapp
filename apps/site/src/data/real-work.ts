// Real cars at the studio, photographed by the studio. Number plates and faces are hidden in the files themselves.
// Only say what the pictures show. Ask the owner before adding a customer's car.
export interface Shot { file: string; alt: string; /** Written on the tape in the corner. */ note?: string }
export interface Job { id: string; car: string; did: string; href: string; shots: Shot[] }
/** One black door, three clips, in the order the work happens. */
export const DOOR: ReadonlyArray<Shot & { note: string }> = [
  { file: "door-1", alt: "A polishing machine cutting fine scratches out of a black car door", note: "Cut out the scratches" },
  { file: "door-2", alt: "A smaller orange machine with a soft pad bringing the shine back", note: "Bring back the shine" },
  { file: "door-3", alt: "The same black car, its mirror and door reflecting the studio lights", note: "Look into it" },
];
export const JOBS: readonly Job[] = [
  { id: "carbon", car: "BMW", did: "Carbon fibre film on the boot", href: "/services/modifications", shots: [
    { file: "carbon", alt: "Carbon fibre film being smoothed by hand on to a black BMW" }] },
  { id: "ceramic", car: "Kia Sonet", did: "Ceramic coating", href: "/services/ceramic-coating", shots: [
    { file: "sonet", alt: "The finished black Kia Sonet on the studio ramp", note: "ready" }, { file: "sonet-tape", alt: "Black Kia bonnet under the studio lights with a strip of yellow tape", note: "taped up" }] },
  { id: "ertiga", car: "Maruti Ertiga", did: "Paint protection", href: "/services/ceramic-coating", shots: [
    { file: "ertiga", alt: "Black Ertiga outside the studio in the sun", note: "ready" }, { file: "scratches", alt: "Fine scratches on black paint under the studio lights", note: "as it came in" }] },
  { id: "wash", car: "Mercedes E-Class", did: "Foam wash", href: "/services/washing", shots: [
    { file: "foam", alt: "Mercedes covered in foam under the AutoDeck sign, in the evening sun" }] },
  { id: "calipers", car: "BMW 3 Series", did: "Brake calipers in orange", href: "/services/modifications", shots: [
    { file: "calipers", alt: "Orange caliper behind a black BMW wheel" }] },
  { id: "porsche", car: "Porsche Cayman S", did: "PPC", href: "/services/paint-protection-coating", shots: [
    { file: "porsche-out", alt: "Blue Porsche paint with the AutoDeck sign reflected in it", note: "after" }, { file: "porsche-in", alt: "Fine round scratches in the blue paint, in the sun", note: "before" }] },
  { id: "service", car: "Kia", did: "Service, with a new air filter", href: "/services/garage", shots: [
    { file: "air-old", alt: "Air filter grey with dust, held over the open engine bay", note: "what came out" }, { file: "air-new", alt: "Clean white air filter before it goes in", note: "what went in" }] },
  { id: "roof", car: "Volkswagen Virtus", did: "Gloss black film for the roof", href: "/services/modifications", shots: [
    { file: "roof", alt: "White Volkswagen Virtus in the studio with a roll of gloss black film beside it" }] },
];
export const jobOf = (id: string): Job => JOBS.find((j) => j.id === id)!;
