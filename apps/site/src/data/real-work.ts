// Real cars at the studio, photographed by the studio. Number plates and faces are hidden in the files themselves.
// Only say what the pictures show. Ask the owner before adding a customer's car.
export interface Shot { file: string; alt: string; note?: string; clip?: boolean }
export interface Job { id: string; car: string; came: string; did: string; href: string; link: string; shots: Shot[] }
export const DOOR: Shot[] = [
  { file: "door-1", clip: true, alt: "A polishing machine cutting fine scratches out of a black car door", note: "Cut out the scratches" },
  { file: "door-2", clip: true, alt: "A smaller orange machine with a soft pad bringing the shine back", note: "Bring back the shine" },
  { file: "door-3", clip: true, alt: "The same black car, its mirror and door reflecting the studio lights", note: "Look into it" },
];
export const JOBS: Job[] = [
  { id: "carbon", car: "BMW", came: "Black", did: "Carbon fibre film", href: "/services/modifications", link: "Modifications", shots: [
    { file: "carbon", alt: "Carbon fibre film being smoothed by hand on to the boot of a black BMW, inside the studio" }] },
  { id: "calipers", car: "BMW 3 Series", came: "All black", did: "Brake calipers in orange", href: "/services/modifications", link: "Modifications", shots: [
    { file: "calipers", alt: "Orange caliper behind a black BMW wheel" }] },
  { id: "ceramic", car: "Kia Sonet", came: "New, black, with the seat covers still on", did: "Ceramic coating", href: "/services/ceramic-coating", link: "Coating", shots: [
    { file: "sonet-tape", alt: "Black Kia bonnet under the studio lights with a strip of yellow tape", note: "Under the studio lights" }, { file: "sonet", alt: "The finished black Kia Sonet on the studio ramp", note: "Ready" }] },
  { id: "scratches", car: "Maruti Ertiga", came: "Fine scratches all over", did: "Paint protection", href: "/services", link: "Services", shots: [
    { file: "scratches", alt: "Fine scratches on black paint under the studio lights", note: "As it came in" }, { file: "ertiga", alt: "Black Ertiga outside the studio in the sun" }] },
  { id: "service", car: "Kia", came: "For a service", did: "New air filter, old oil filter out", href: "/services/garage", link: "Repair", shots: [
    { file: "air-old", alt: "Air filter grey with dust, held over the open engine bay", note: "Old air filter" }, { file: "air-new", alt: "Clean white air filter with its box, before it goes in", note: "New air filter" }, { file: "oil-old", alt: "Used oil filter, black with oil", note: "Old oil filter" }] },
  { id: "roof", car: "Volkswagen Virtus", came: "White, all over", did: "Gloss black film for the roof", href: "/services/modifications", link: "Modifications", shots: [
    { file: "roof", alt: "White Volkswagen Virtus in the studio with a roll of gloss black film beside it" }] },
  { id: "wash", car: "Mercedes E-Class", came: "For a wash", did: "Foam wash", href: "/services/washing", link: "Washing", shots: [
    { file: "foam", alt: "Mercedes covered in foam under the AutoDeck sign, in the evening sun" }] },
];
/** The real picture for each service. Detailing waits for one: the studio has only long videos of that work. */
export const SERVICE_SHOTS: Partial<Record<string, Shot & { job: string; /** Which part must stay in view when the picture is cropped. */ at: string }>> = {
  "paint-protection": { file: "film", alt: "White Volkswagen beside a box of paint protection film", job: "roof", at: "50% 45%", note: "Volkswagen Virtus, with its film" },
  "ceramic-coating": { file: "sonet", alt: "Black Kia Sonet on the studio ramp", job: "ceramic", at: "50% 66%", note: "Kia Sonet, after its coating" },
  washing: { file: "foam", alt: "Mercedes covered in foam under the AutoDeck sign", job: "wash", at: "50% 45%", note: "Mercedes E-Class, in foam" },
  garage: { file: "garage", alt: "The lit garage sign with two cars inside", job: "service", at: "40% 0%", note: "A Mercedes and a Kia in the garage" },
  modifications: { file: "carbon", alt: "Carbon fibre film going on to the boot of a black BMW", job: "carbon", at: "50% 66%", note: "BMW, in carbon fibre film" },
};
