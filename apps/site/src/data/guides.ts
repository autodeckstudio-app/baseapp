// Short, honest guides. They must read true for any studio, not only ours, and never name a price or a warranty length.
export interface GuideStep { name: string; line: string; shot?: string }
export interface Guide { slug: string; name: string; title: string; line: string; description: string; picture: string; alt: string; steps?: GuideStep[]; ordered?: boolean; compare?: true; end: { text: string; href: string; link: string } }
export const GUIDES: Guide[] = [
  { slug: "film-coating-or-sprayed-film", name: "Which protection suits your car", title: "Ceramic, PPC, PPS or PPF: which one for your car", line: "They do different jobs. Start with what worries you.", description: "Paint protection film, sprayed film, PPC and ceramic coating compared in plain words: what each one stops, what it does not, and whether it comes off again.", picture: "sonet", alt: "Black Kia Sonet on the studio ramp",
    compare: true,
    end: { text: "Many cars wear both: film where stones hit, coating on the rest.", href: "/services/paint-protection", link: "See film" } },
  { slug: "inside-a-ceramic-job", name: "How a ceramic coating is done", title: "How ceramic coating is done, step by step", line: "The coating takes minutes. Getting the paint ready takes the day.", description: "Every step of a ceramic coating at AutoDeck in Ahmedabad: wash, clay, masking, cutting, polishing, wiping clean, coating and drying.", picture: "door-2", alt: "Polishing machine on black paint", ordered: true, steps: [
      { name: "Wash", line: "Loose dust goes first, so nothing drags on the paint." },
      { name: "Clay", line: "A clay bar lifts what washing leaves behind." },
      { name: "Cover", line: "Trim and rubber are taped, to keep compound off them." },
      { name: "Cut", line: "A machine and compound level the fine scratches.", shot: "door-1" },
      { name: "Polish", line: "A softer pad brings the shine back.", shot: "door-2" },
      { name: "Wipe clean", line: "Every trace of oil comes off, or the coating will not hold." },
      { name: "Coat", line: "Thin layers, panel by panel, levelled by hand." },
      { name: "Leave it", line: "It hardens in the open air. No wash for seven days.", shot: "door-3" } ],
    end: { text: "You can follow the work from your phone.", href: "/services/ceramic-coating", link: "See coating" } },
  { slug: "wash-without-scratches", name: "Wash your car without scratching it", title: "How to wash a car without scratching it", line: "Most fine scratches are made while cleaning. These habits stop them.", description: "How to wash a car at home in Ahmedabad without making fine scratches: rinse first, two buckets, a soft mitt, top to bottom, and a clean towel to dry.", picture: "foam", alt: "Mercedes covered in foam under the AutoDeck sign", ordered: true, steps: [
      { name: "Find shade", line: "On hot paint, soap dries into marks." },
      { name: "Rinse first", line: "Let water carry the dust away before anything touches the car." },
      { name: "Use two buckets", line: "One for shampoo, one to rinse the mitt." },
      { name: "Start at the top", line: "Wheels and sills last. That is where the grit is." },
      { name: "Dry it", line: "A clean, soft towel. Air drying leaves spots." } ],
    end: { text: "Just coated or filmed? Wait seven days after a coating and three after film.", href: "/services/washing", link: "See washing" } },
  { slug: "before-you-pay-for-film", name: "What to ask before you pay for film", title: "What to ask before you pay for PPF", line: "Ask any studio these. Ask us too.", description: "Six questions to ask any studio before you pay for paint protection film: the exact film, the roll, the panels, the edges, the paint and the warranty.", picture: "tools", alt: "Polishers, drills, sprays and bottles in their places on the lit studio wall", steps: [
      { name: "Which film, exactly?", line: "The brand and the name of the film, written on the quote." },
      { name: "Can I see the box?", line: "Look at the roll before it goes on your car." },
      { name: "Which panels are covered?", line: "Bonnet only, front, or the whole car. Ask what is left out." },
      { name: "What about the edges?", line: "Wrapped where they can be, or cut at the line." },
      { name: "What happens to the paint first?", line: "Film locks in what is under it, so the paint is cleaned and corrected first." },
      { name: "Who gives the warranty?", line: "The film maker or the studio, for what, and on which card." } ],
    end: { text: "Send us a photo of your car and ask all six.", href: "whatsapp", link: "Ask on WhatsApp" } },
];
