// What Home shows, read by its two parts: the scene on top (HomeStageScene) and the floor (HomeScene).
import type { CarCut } from "./car-cut";
import type { CarLook } from "@autodeck/core";
import type { AreaKey } from "../lib/services-area";
import type { ReactNode } from "react";
import type { CarListingView } from "@autodeck/core";
import type { Campaign } from "../lib/campaign";
import type { CareRing } from "../lib/home-care";
import type { NavIconName } from "./NavIcon";

export type HomeCar = { id: string; title: string; plate: string; /** Its studio picture, see carLook. */ look: CarLook; /** A real photo of it, see carCut. */ cut?: CarCut | null; /** The colour as written on the car's record. */ colour?: string | null };
export type HomeService = { id: string; area: AreaKey; name: string; price: string };
export type HomeReminder = { title: string; detail: string; chip: string; danger: boolean; /** Where it opens on the car's page. */ tab?: "protection" | "papers"; /** Opens its own page instead of the car's. */ open?: () => void };
export type HomeLive = { kicker: string; title: string; detail: string; onPress: () => void; idle?: boolean; /** Expected ready time, shown only when set and still ahead. */ stays?: boolean; ready?: string | null; /** Minutes until then. */ minutes?: number | null; /** The studio marked it ready. */ done?: boolean; /** "on Friday", for the next visit. */ day?: string | null };
export type HomeViewProps = {
  /** The one big line when nothing is live. */
  headline?: string;
  /** "Good morning, Meet", over the name of the car. */
  hello?: string | null;
  /** What the car is due for, or a first wash. Null offers the services instead. */
  book?: { label: string; onPress: () => void } | null;
  /** True when the car is due for something, from its delivered visits. */
  need?: boolean;
  /** Shine, Protection, Health, from the car's records. */
  care?: CareRing[];
  /** Active Club plan. */
  club?: { left: number; total: number; detail: string; tier?: string | null } | null;
  onUseWash?: (() => void) | undefined;
  /** Real reviews only. */
  reviews?: { average: number | null; count: number; recent: { rating: number; comment: string; date: string }[] } | null;
  onGift?: () => void;
  unread: number;
  cars: HomeCar[];
  activeCarId?: string | undefined;
  services: HomeService[];
  reminders: HomeReminder[];
  live: HomeLive | null;
  studio: { hours: string; openText?: string | null; open?: boolean | undefined };
  /** The studio's own channels. Empty values hide the icon. */
  social?: Array<{ key: string; title: string; icon: NavIconName; onPress: () => void }>;
  /** One-tap studio contact: Call, WhatsApp, Directions. */
  quick?: Array<{ key: string; label: string; icon: NavIconName; onPress: () => void }>;
  banner?: ReactNode;
  /** Today's wash can start a plan. Draws nothing when it cannot. */
  clubToday?: ReactNode;
  /** The story circles: Today first when something was posted in the last 24 hours, then the five areas. */
  stories?: (gutter: number) => ReactNode;
  /** One compact campaign slot. Omit until there is real content. */
  campaign?: Campaign | null;
  carsList?: CarListingView[];
  onBuyCar?: () => void;
  onBell: () => void;
  /** Hidden until the store opens. */
  onStore?: (() => void) | undefined;
  onMessage: () => void;
  onAllServices: () => void;
  onCategory: (category: string | null) => void;
  onCar: (c: HomeCar) => void;
  onAddCar: () => void;
  /** Changes the car Home is about, never just the picture. */
  onSelectCar?: (id: string) => void;
  onReminders: (r: HomeReminder) => void;
  onBook: () => void;
  onStudio: () => void;
  onMembership: () => void;
};
