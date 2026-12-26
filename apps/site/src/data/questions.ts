import { PHONE_TEXT, STREET, CITY } from "./studio";
/** Answers follow the published Terms. Change both together. */
export const QUESTIONS: ReadonlyArray<{ ask: string; answer: string; link?: { href: string; text: string } }> = [
  { ask: "How do I book?", answer: "Pick the work, your car and a time in the AutoDeck app. It opens in your browser, so there is nothing to download first.", link: { href: "/app", text: "How the app works" } },
  { ask: "Will I know the price before I say yes?", answer: "Yes. The menu shows where prices start, and the app shows the price for your own car before you book. Work that needs a look first gets a written price, and nothing starts until you approve it." },
  { ask: "How do I pay?", answer: "Washes and detailing are paid in full. Coatings, film, repairs and modifications can start with a 20% advance. When we must order the product for your car, you pay 50% first and pick a time once it is here. You get a bill for every job.", link: { href: "/terms", text: "Read the terms" } },
  { ask: "Can I move or cancel a booking?", answer: "Yes, from the booking in the app. Washing and detailing are free until 4 hours before. All other work is free until 24 hours before. If we cancel, everything you paid comes back.", link: { href: "/terms", text: "Read the terms" } },
  { ask: "Do you pick up and drop the car?", answer: "Pickup and drop is optional and priced by distance. The studio confirms the time with you by phone." },
  { ask: "What if you do not have the product for my car?", answer: "We order it. You pay 50%, we tell you when it reaches the studio, and you pick any free day. Until we place the order you can cancel and get everything back.", link: { href: "/services", text: "See the services" } },
  { ask: "What about warranty?", answer: "Film and coating warranties come from the brand, under its own terms. The app keeps the warranty card with your car once it is registered." },
  { ask: "What is AutoDeck Club?", answer: "A plan of washes for 30 days, for any car in your garage. Cancel a wash in time and it goes back to your plan. The first late or missed one is forgiven. You will find the plans in the app." },
  { ask: "Do you buy and sell cars?", answer: "Cars for sale are listed on this site and in the app, and the studio reviews every listing first. Number plates, owner details and prices stay hidden until you sign in.", link: { href: "/cars", text: "See the cars" } },
  { ask: "Where are you, and when are you open?", answer: `${STREET}, ${CITY}. Monday to Saturday 10 am to 9 pm, Sunday 10 am to 7 pm.`, link: { href: "/#visit", text: "Find the right door" } },
  { ask: "I still have a question", answer: `Call or WhatsApp the studio on ${PHONE_TEXT}.` },
];
