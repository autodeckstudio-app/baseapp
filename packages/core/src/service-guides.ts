import type { ServiceHomeKey } from "./service-homes.js";

export interface ServiceGuide {
  /** What to do after the car goes home. General care only: product terms stay with the written care guide. */
  care: readonly string[];
  questions: readonly { ask: string; answer: string }[];
}

const PRICE = { ask: "How much does it cost?", answer: "The menu shows a starting price. Add your car in the app to see its own price before you book. Work that needs a check first is quoted before it starts." };
const BOOK = { ask: "How do I book?", answer: "Pick the service, your car and a time in the AutoDeck app. You can also call the studio on +91 98986 79711." };

/**
 * After care and common questions for each service area, shown on the website
 * and on the customer app's service page. No prices, brand claims or warranty
 * lengths here: those come from the live menu and the written warranty.
 */
export const SERVICE_GUIDES: Readonly<Record<ServiceHomeKey, ServiceGuide>> = {
  paint: {
    care: [
      "Ask at handover when the first wash is safe, and keep the car dry until then.",
      "Wash by hand with a car shampoo and a soft mitt. Avoid brush car washes.",
      "Wipe off bird droppings and tree sap the same day.",
      "Bring the car back if an edge lifts or water stops beading.",
    ],
    questions: [
      { ask: "Coating or film: which one do I need?", answer: "A ceramic coating makes paint easier to clean and helps it shine. Film is a physical layer that takes small stone chips and scuffs. Many owners put film on the front and coating on the rest." },
      { ask: "What is PPC?", answer: "Paint protection coating: one clear layer on the paint, thicker than a ceramic coating. It sits between ceramic and film. For stone chips, film still protects better." },
      { ask: "Does it stop every scratch?", answer: "No. A coating is not scratch proof, and film can be cut by a hard knock. Both reduce everyday wear." },
      { ask: "Can an older car get it?", answer: "Yes. The studio checks the paint first and tells you if it needs polishing before the work." },
      PRICE,
      BOOK,
    ],
  },
  detailing: {
    care: [
      "Keep the windows slightly open in the shade until seats and mats are fully dry.",
      "Wipe spills early with a damp cloth. Do not scrub leather or fabric.",
      "Dust the cabin with a dry microfibre cloth between visits.",
    ],
    questions: [
      { ask: "What is the difference between a wash and detailing?", answer: "A wash cleans the car. Detailing treats one surface at a time, such as leather, fabric, glass, wheels or trim." },
      { ask: "Will every stain come out?", answer: "Most fresh stains do. Old or dyed stains may only fade. The studio looks first and tells you what to expect." },
      PRICE,
      BOOK,
    ],
  },
  washing: {
    care: [
      "Do not leave the car to dry in the sun after rain. Water marks set quickly in the heat.",
      "Remove bird droppings the same day with plenty of water.",
      "Regular washes keep dust from scratching the paint.",
    ],
    questions: [
      { ask: "Is it safe for a coated or filmed car?", answer: "Yes. Tell the studio about the coating or film when you book so the team washes it the right way." },
      { ask: "Can I get a plan for regular washes?", answer: "Yes. AutoDeck Club plans include washes for one month. See Club in the app." },
      PRICE,
      BOOK,
    ],
  },
  garage: {
    care: [
      "Check tyre pressure once a month, and before a long drive.",
      "Do not ignore a warning light. Ask the studio what it means.",
      "Keep your bills in the app so the next check starts from what was done.",
    ],
    questions: [
      { ask: "Will you repair anything without asking?", answer: "No. The studio checks the car and sends a quote. Repair work starts only after you say yes." },
      { ask: "What if the car needs more work once it is open?", answer: "You get a new quote for the extra work, and you decide." },
      { ask: "Can I say no to the quote?", answer: "Yes. The quote stays in your app if you want to come back to it." },
      BOOK,
    ],
  },
  modifications: {
    care: [
      "Do not roll down newly tinted windows until the studio says the film has set.",
      "Hand wash wraps and coloured film. Keep pressure washers away from the edges.",
      "Small bubbles under new film often go as it dries. Show the studio if they stay.",
    ],
    questions: [
      { ask: "Is window film legal?", answer: "Rules limit how dark car windows can be, and they can change. The studio talks you through what your car can have before fitting." },
      { ask: "Can a wrap or coloured film be removed later?", answer: "Yes. Removal is separate work and depends on the paint under it." },
      { ask: "Do I need to tell anyone about a colour change?", answer: "A full colour change usually has to be recorded with the RTO. Check before you book, and ask the studio if you are unsure." },
      PRICE,
      BOOK,
    ],
  },
};
