// The studio's own facts, in one place. The full street address is the only spot that names the neighbourhood.
import { studioOpenStatus } from "../../../../packages/core/src/studio-clock";

export const APP = "https://app.autodeck.in";
export const SITE = "https://www.autodeck.in";
export const PHONE = "+919898679711";
export const PHONE_TEXT = "+91 98986 79711";
export const STREET = "Sunbeam Complex, Old Sharda Mandir Rd, Ellisbridge";
export const CITY = "Ahmedabad 380006";
export const MAPS = "https://www.google.com/maps/dir/?api=1&destination=AutoDeck%2C+Sunbeam+Complex%2C+Old+Sharda+Mandir+Rd%2C+Ahmedabad&destination_place_id=ChIJlxvTfm6FXjkRdQPBdKyeFzE";
export const INSTAGRAM = "https://instagram.com/autodeck.studio";
export const whatsapp = (text: string): string => `https://wa.me/${PHONE.slice(1)}?text=${encodeURIComponent(text)}`;

type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6;
const day = (dayOfWeek: Day, close: string) => ({ dayOfWeek, open: "10:00", close, closed: false });
export const HOURS = [day(1, "21:00"), day(2, "21:00"), day(3, "21:00"), day(4, "21:00"), day(5, "21:00"), day(6, "21:00"), day(0, "19:00")];
export const openNow = (now = new Date()) => studioOpenStatus(HOURS, [], "Asia/Kolkata", now);
