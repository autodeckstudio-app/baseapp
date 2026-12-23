// The photo behind each main page. One studio set, one different picture per page, so a page is known at a glance.
// Light web copies of photos already in the app (assets/imagery/REGISTER.md); a page only loads its own.
import type { ImageSourcePropType } from "react-native";
import type { FloatingObjectName } from "../ui/FloatingObject";
import bookings from "../../assets/imagery/pages/bookings.webp";
import you from "../../assets/imagery/pages/you.webp";
import club from "../../assets/imagery/pages/club.webp";
import cars from "../../assets/imagery/pages/cars.webp";
import garage from "../../assets/imagery/pages/garage.webp";
import offers from "../../assets/imagery/pages/offers.webp";
import quotes from "../../assets/imagery/pages/quotes.webp";
import final from "../../assets/imagery/pages/final.webp";
import protection from "../../assets/imagery/pages/protection.webp";
import gifts from "../../assets/imagery/home/gift-wash.webp";
import sell from "../../assets/imagery/pages/sell.webp";

export type PageSceneName = "bookings" | "you" | "club" | "cars" | "sell" | "garage" | "gifts" | "offers" | "quotes" | "protection";
export const pageScenes: Record<PageSceneName, { image: ImageSourcePropType; object?: FloatingObjectName }> = {
  bookings: { image: bookings },
  you: { image: you },
  club: { image: club, object: "club" },
  cars: { image: cars, object: "garage" },
  sell: { image: sell },
  garage: { image: garage, object: "tools" },
  gifts: { image: gifts, object: "gift" },
  offers: { image: offers, object: "surface" },
  quotes: { image: quotes },
  protection: { image: protection },
};

/** The live booking card changes its picture with the stage: arrived, being worked on, final check, ready. */
export const stageScene = (index: number): ImageSourcePropType => [cars, bookings, final, you][Math.min(Math.max(index, 0), 3)] ?? bookings;
