import { PROTECTION_ASKS, PROTECTION_LEVELS } from "../../../../packages/core/src/paint-protection";
// Short, honest guides. They must read true for any studio, not only ours, and never name a price or a warranty length.
export interface GuideStep { name: string; line: string; shot?: string; clip?: boolean }
export interface Guide { slug: string; name: string; title: string; line: string; description: string; picture: string; alt: string; steps?: GuideStep[]; ordered?: boolean; compare?: { ways: string[]; rows: Array<{ ask: string; says: string[] }> }; end: { text: string; href: string; link: string } }
export const GUIDES: Guide[] = [
  { slug: "film-coating-or-sprayed-film", name: "Which protection?", title: "Ceramic, PPC, PPS or PPF: which one for your car", line: "They do different jobs. Start with what worries you.", description: "Paint protection film, sprayed film, PPC and ceramic coating compared in plain words: what each one stops, what it does not, and whether it comes off again.", picture: "sonet", alt: "Black Kia Sonet on the studio ramp",
    // The four in one order everywhere. The first rows are the ones the app shows, from the shared rulebook.
    compare: { ways: ["Ceramic", "PPC", "PPS", "PPF"], rows: [
      ...PROTECTION_ASKS.map((ask, i) => ({ ask, says: PROTECTION_LEVELS.map((l) => l.says[i]!) })),
      { ask: "How it goes on", says: ["Wiped on in thin layers", "One thick layer", "Sprayed, then left to dry", "Cut and laid by hand"] },
      { ask: "Pick it when", says: ["It parks outside", "More than ceramic, no film", "Curves, or you may take it off", "New car, highways"] } ] },
    end: { text: "Many cars wear both: film where stones hit, coating on the rest.", href: "/services/paint-protection", link: "See film" } },
  { slug: "inside-a-ceramic-job", name: "Inside a ceramic job", title: "How ceramic coating is done, step by step", line: "The coating takes minutes. Getting the paint ready takes the day.", description: "Every step of a ceramic coating at AutoDeck in Ahmedabad: wash, clay, masking, cutting, polishing, wiping clean, coating and drying.", picture: "door-2", alt: "Polishing machine on black paint", ordered: true, steps: [
      { name: "Wash", line: "Loose dust goes first, so nothing drags on the paint." },
      { name: "Clay", line: "A clay bar lifts what washing leaves behind." },
      { name: "Cover", line: "Trim and rubber are taped, to keep compound off them." },
      { name: "Cut", line: "A machine and compound level the fine scratches.", shot: "door-1", clip: true },
      { name: "Polish", line: "A softer pad brings the shine back.", shot: "door-2", clip: true },
      { name: "Wipe clean", line: "Every trace of oil comes off, or the coating will not hold." },
      { name: "Coat", line: "Thin layers, panel by panel, levelled by hand." },
      { name: "Leave it", line: "It hardens in the open air. No wash for seven days.", shot: "door-3", clip: true } ],
    end: { text: "You can follow the work from your phone.", href: "/services/ceramic-coating", link: "See coating" } },
  { slug: "wash-without-scratches", name: "Wash without scratches", title: "How to wash a car without scratching it", line: "Most fine scratches are made while cleaning. These habits stop them.", description: "How to wash a car at home in Ahmedabad without making fine scratches: rinse first, two buckets, a soft mitt, top to bottom, and a clean towel to dry.", picture: "foam", alt: "Mercedes covered in foam under the AutoDeck sign", ordered: true, steps: [
      { name: "Find shade", line: "On hot paint, soap dries into marks." },
      { name: "Rinse first", line: "Let water carry the dust away before anything touches the car." },
      { name: "Use two buckets", line: "One for shampoo, one to rinse the mitt." },
      { name: "Start at the top", line: "Wheels and sills last. That is where the grit is." },
      { name: "Dry it", line: "A clean, soft towel. Air drying leaves spots." } ],
    end: { text: "Just coated or filmed? Wait seven days after a coating and three after film.", href: "/services/washing", link: "See washing" } },
  { slug: "before-you-pay-for-film", name: "Before you pay for film", title: "What to ask before you pay for PPF", line: "Ask any studio these. Ask us too.", description: "Six questions to ask any studio before you pay for paint protection film: the exact film, the roll, the panels, the edges, the paint and the warranty.", picture: "wall", alt: "The tool wall at AutoDeck with a box of paint protection film", steps: [
      { name: "Which film, exactly?", line: "The brand and the name of the film, written on the quote." },
      { name: "Can I see the box?", line: "Look at the roll before it goes on your car." },
      { name: "Which panels are covered?", line: "Bonnet only, front, or the whole car. Ask what is left out." },
      { name: "What about the edges?", line: "Wrapped where they can be, or cut at the line." },
      { name: "What happens to the paint first?", line: "Film locks in what is under it, so the paint is cleaned and corrected first." },
      { name: "Who gives the warranty?", line: "The film maker or the studio, for what, and on which card." } ],
    end: { text: "Send us a photo of your car and ask all six.", href: "whatsapp", link: "Ask on WhatsApp" } },
];
