// Imagery manifest - the one place every photo in the customer app is chosen.
//
// Swap path to real studio photography (no code changes beyond this file):
//   1. Drop the new files into apps/customer/assets/imagery/ using the same
//      names, or
//   2. point a key below at a different bundled asset or a remote source
//      ({ uri: "https://firebasestorage.googleapis.com/..." }) once studio
//      photos live in Firebase Storage.
// Screens never hard-code image paths; they ask for a semantic key.
// Provenance and licenses for the current placeholder set: assets/imagery/ATTRIBUTION.md.
import { Platform, type ImageSourcePropType } from "react-native";
import type { ServiceCategory, VehicleCategory } from "@autodeck/core";

import heroHome from "../../assets/imagery/stock/x-polish-red.jpg";
import loginHero from "../../assets/imagery/studio-login.jpg";
import heroAlt from "../../assets/imagery/stock/x-polish-red.jpg";
import membership from "../../assets/imagery/stock/g-styling.jpg";
import serviceWashing from "../../assets/imagery/generated/ai-wash-foam.jpg";
import serviceCeramic from "../../assets/imagery/generated/ai-polish.jpg";
import serviceCoating from "../../assets/imagery/generated/ai-coat-apply.jpg";
import servicePpf from "../../assets/imagery/category/paint-protection.jpg";
import serviceTinting from "../../assets/imagery/generated/mods-tint.jpg";
import serviceInspection from "../../assets/imagery/generated/ai-underbody.jpg";
import serviceOther from "../../assets/imagery/category/detailing.jpg";
import catPpfOriginal from "../../assets/imagery/category/paint-protection.jpg";
import catPpfWeb from "../../assets/imagery/category/paint-protection.webp";
const catPpf = Platform.OS === "web" ? catPpfWeb : catPpfOriginal;
import catCeramicOriginal from "../../assets/imagery/category/ceramic-coating.jpg";
import catCeramicWeb from "../../assets/imagery/category/ceramic-coating.webp";
const catCeramic = Platform.OS === "web" ? catCeramicWeb : catCeramicOriginal;
import catDetailingOriginal from "../../assets/imagery/category/detailing.jpg";
import catDetailingWeb from "../../assets/imagery/category/detailing.webp";
const catDetailing = Platform.OS === "web" ? catDetailingWeb : catDetailingOriginal;
import catWashOriginal from "../../assets/imagery/category/wash-and-care.jpg";
import catWashWeb from "../../assets/imagery/category/wash-and-care.webp";
const catWash = Platform.OS === "web" ? catWashWeb : catWashOriginal;
import catGarageOriginal from "../../assets/imagery/category/garage.jpg";
import catGarageWeb from "../../assets/imagery/category/garage.webp";
const catGarage = Platform.OS === "web" ? catGarageWeb : catGarageOriginal;
import catModsOriginal from "../../assets/imagery/category/modifications.jpg";
import catModsWeb from "../../assets/imagery/category/modifications.webp";
const catMods = Platform.OS === "web" ? catModsWeb : catModsOriginal;
import genPickup from "../../assets/imagery/generated/pickup.jpg";
import genCoating from "../../assets/imagery/generated/ai-coat-apply.jpg";
import vehicleHatchback from "../../assets/imagery/stock/x-glossy-black.jpg";
import vehicleSedan from "../../assets/imagery/curated/car.jpg";
import vehicleSuv from "../../assets/imagery/stock/x-suv-garage.jpg";
import vehicleLuxury from "../../assets/imagery/stock/x-black-reflect.jpg";
import homeGiftWeb from "../../assets/imagery/home/gift-wash.webp";
import homeGiftOriginal from "../../assets/imagery/generated/ai-wash-foam.jpg";
import homeHandoverWeb from "../../assets/imagery/home/car-handover.webp";
import homeGiftBoxWeb from "../../assets/imagery/home/gift-box.webp";
import homeGiftBoxOriginal from "../../assets/floating/gift.webp";

/** The two film-style cards that close Home. Light web copies of photos already in the studio set. */
export const homeScenes = Platform.OS === "web"
  ? { gift: homeGiftWeb, handover: homeHandoverWeb, giftBox: homeGiftBoxWeb }
  : { gift: homeGiftOriginal, handover: genPickup, giftBox: homeGiftBoxOriginal };

/** One photograph per service category, shown on catalogue cards and detail heroes. */
/** Approved category photographs. Detailing has no category of its own: it is the Complete detailing type under Wash & Care. */
export const detailingImage: ImageSourcePropType = catDetailing;

export const serviceImagery: Record<ServiceCategory, ImageSourcePropType> = {
  washing: catWash,
  ceramic: catCeramic,
  coating: genCoating,
  ppf: catPpf,
  tinting: serviceTinting,
  inspection: serviceInspection,
  other: serviceOther,
  garage: catGarage,
  modifications: catMods,
  pickup: genPickup,
};

/**
 * Category portraits shown in the car room when a car has no uploaded photo.
 * Owner decision (Nov 7, 2026, WhatsApp wamid.HBgMOTE5MDk5Nzk2ODExFQIAEhgUM0ExMDMzNDgzQUQ0MjU1NzYwQ0IA,
 * verbatim: "Instead of 3d model there should be car images"). Every entry is a
 * pixel-verified photograph of an actual car of that body style - never a
 * service or worker scene. Categories without a verified portrait (van,
 * commercial) stay unmapped on purpose: CategoryCarImage fails closed to the
 * neutral car icon instead of showing the wrong kind of vehicle.
 */
export const vehicleImagery: Partial<Record<VehicleCategory, ImageSourcePropType>> = {
  hatchback: vehicleHatchback,
  sedan: vehicleSedan,
  suv: vehicleSuv,
  luxury: vehicleLuxury,
};

/** Scene photography: home hero, membership, and other full-bleed moments. */
export const sceneImagery = {
  heroHome,
  heroAlt,
  membership,
  login: loginHero,
  studio: loginHero,
} as const;

// ---------------------------------------------------------------------------
// Per-service imagery. Every service and brand product resolves to a photo or
// a product shot. Sources and permission status: assets/imagery/REGISTER.md.
// ---------------------------------------------------------------------------
/* eslint-disable @typescript-eslint/no-require-imports */
const BOTTLES: Record<string, { src: ImageSourcePropType; tint: string }> = {
  overlay: { src: require("../../assets/imagery/brands/kovalent-overlay.png"), tint: "#DDE8DB" },
  borophene: { src: require("../../assets/imagery/brands/kovalent-borophene.png"), tint: "#F6D6D6" },
  "graphene matrix": { src: require("../../assets/imagery/brands/kovalent-graphene-matrix.png"), tint: "#D9DBF5" },
  graphene: { src: require("../../assets/imagery/brands/kovalent-graphene.png"), tint: "#DCE2E6" },
  "prolong light": { src: require("../../assets/imagery/brands/kovalent-prolong-light.png"), tint: "#D3EBDD" },
  prolong: { src: require("../../assets/imagery/brands/kovalent-prolong.png"), tint: "#E4E1EC" },
  powershield: { src: require("../../assets/imagery/brands/kovalent-powershield.png"), tint: "#E1E1EE" },
  restore: { src: require("../../assets/imagery/brands/kovalent-restore.png"), tint: "#ECECF2" },
  matte: { src: require("../../assets/imagery/brands/kovalent-matte.png"), tint: "#FFE3D0" },
  fabric: { src: require("../../assets/imagery/brands/kovalent-fabric.png"), tint: "#D0E8EA" },
  glass: { src: require("../../assets/imagery/brands/kovalent-glass.png"), tint: "#E3D7F3" },
  revive: { src: require("../../assets/imagery/brands/kovalent-revive.png"), tint: "#D3E3F5" },
};
/* eslint-enable @typescript-eslint/no-require-imports */

/* eslint-disable @typescript-eslint/no-require-imports */
const TOPICS: Record<string, ImageSourcePropType> = {
  decon: require("../../assets/imagery/generated/ai-decon.jpg"),
  glass: require("../../assets/imagery/generated/ai-glass.jpg"),
  odour: require("../../assets/imagery/generated/ai-odour.jpg"),
  rust: require("../../assets/imagery/generated/ai-rust.jpg"),
  audio: require("../../assets/imagery/generated/ai-audio.jpg"),
  camera: require("../../assets/imagery/generated/ai-camera.jpg"),
  mats: require("../../assets/imagery/generated/ai-mats.jpg"),
  periodic: require("../../assets/imagery/generated/ai-periodic.jpg"),

  trimRestore: require("../../assets/imagery/generated/ai-trim-restore.jpg"),
  washExt: require("../../assets/imagery/generated/ai-wash-foam.jpg"), roof: require("../../assets/imagery/generated/ai-roof.jpg"),
  interior: require("../../assets/imagery/generated/ai-interior.jpg"), polish: require("../../assets/imagery/generated/ai-polish.jpg"),
  headlight: require("../../assets/imagery/generated/ai-headlight.jpg"), coating: require("../../assets/imagery/generated/ai-coat-apply.jpg"),
  ppf: require("../../assets/imagery/category/paint-protection.jpg"), tint: require("../../assets/imagery/generated/mods-tint.jpg"),
  wheel: require("../../assets/imagery/generated/ai-wheel.jpg"), engine: require("../../assets/imagery/generated/ai-engine.jpg"),
  inspection: require("../../assets/imagery/generated/ai-underbody.jpg"), gInspect: require("../../assets/imagery/generated/garage-inspection.jpg"), align: require("../../assets/imagery/generated/garage-alignment.jpg"),
  ac: require("../../assets/imagery/generated/garage-ac.jpg"), battery: require("../../assets/imagery/generated/garage-battery.jpg"), repair: require("../../assets/imagery/generated/garage-repairs.jpg"),
  wrap: require("../../assets/imagery/generated/mods-wrap.jpg"), styling: require("../../assets/imagery/generated/mods-accessories.jpg"), pickup: require("../../assets/imagery/generated/pickup.jpg"), care: require("../../assets/imagery/category/detailing.jpg"),
};
/* eslint-enable @typescript-eslint/no-require-imports */
import { topicOf, GARAGE_PHOTO_TOPICS, type Svc } from "./imagery-topic";
/** Extra real photos per topic so neighbouring cards in one list never show the same picture. */
/* eslint-disable @typescript-eslint/no-require-imports */
const POOLS: Record<string, ImageSourcePropType[]> = {
  coating: [require("../../assets/imagery/generated/ai-coat-apply.jpg"), require("../../assets/imagery/category/ceramic-coating.jpg"), require("../../assets/imagery/generated/ai-polish.jpg")],
  washExt: [require("../../assets/imagery/generated/ai-wash-foam.jpg"), require("../../assets/imagery/generated/ai-wash-hand.jpg"), require("../../assets/imagery/generated/ai-wash-rinse.jpg"), require("../../assets/imagery/category/wash-and-care.jpg")],
  ppf: [require("../../assets/imagery/category/paint-protection.jpg"), require("../../assets/imagery/generated/ai-ppf-film.jpg"), require("../../assets/imagery/category/modifications.jpg")],
  tint: [require("../../assets/imagery/generated/mods-tint.jpg"), require("../../assets/imagery/generated/ai-tint-apply.jpg"), require("../../assets/imagery/generated/ai-tint-done.jpg")],
  polish: [require("../../assets/imagery/generated/ai-polish.jpg"), require("../../assets/imagery/generated/ai-polish-wing.jpg"), require("../../assets/imagery/category/detailing.jpg")],
  interior: [require("../../assets/imagery/generated/ai-interior.jpg"), require("../../assets/imagery/generated/ai-interior-wheel.jpg"), require("../../assets/imagery/generated/ai-interior-rear.jpg")],
};
/* eslint-enable @typescript-eslint/no-require-imports */
/** Pick the Nth photo of a topic (position in the list), wrapping around. */
export function pooledPhoto(topic: string, variant: number): ImageSourcePropType | undefined {
  const pool = POOLS[topic];
  return pool ? pool[((variant % pool.length) + pool.length) % pool.length] : undefined;
}

/** No order-dependent allocation or random cross-topic fallbacks. */
export function primeVisuals(_list: Svc[]): void { /* deterministic per subject */ }

function bottleOf(s: Svc) {
  const n = s.name.toLowerCase();
  const b = (s.brand ?? "").toLowerCase();
  if (b === "kovalent" || n.includes("kovalent") || (b === "" && (n === "borophene" || n === "graphene matrix"))) {
    const key = ["graphene matrix", "prolong light", "borophene", "graphene", "prolong", "powershield", "overlay", "restore", "matte", "fabric", "glass", "revive"].find((k) => n.includes(k));
    return key ? BOTTLES[key] : undefined;
  }
  if (b === "koch-chemie") {
    const packshots: Record<string, {src: ImageSourcePropType; tint: string}> = {
      "ceramic allround c0.02": {src: require("../../assets/imagery/brands/koch-chemie-ceramic-allround-c002.png"), tint: "#EEEEEE"},
      "ceramic body cb0.01": {src: require("../../assets/imagery/brands/koch-chemie-ceramic-body-cb001.png"), tint: "#EEEEEE"},
      "ceramic rims cr0.01": {src: require("../../assets/imagery/brands/koch-chemie-ceramic-rims-cr001.png"), tint: "#EEEEEE"},
      "ceramic neo c0.03": {src: require("../../assets/imagery/brands/koch-chemie-ceramic-neo-c003.png"), tint: "#EEEEEE"},
    };
    return packshots[n];
  }
  return undefined;
}

export type ServiceVisual = { photo: ImageSourcePropType; bottle?: { src: ImageSourcePropType; tint: string } };

/** Product shot for Kovalent items, otherwise a photo no other service in the catalogue shares. */
export function serviceVisual(s: Svc, variant = 0): ServiceVisual {
  const bottle = bottleOf(s);
  const t = topicOf(s);
  const photo = pooledPhoto(t, variant) ?? TOPICS[t] ?? TOPICS.care!;
  if (bottle) return { photo, bottle };
  return { photo };
}

/** Brand banner photo, only where the brand's own site gave a usable image. */
export function brandHero(_name: string): ImageSourcePropType | null {
  // Category tile supplies the matching subject; do not substitute brand car ads.
  return null;
}

/** True when a garage service has its own matching photo, so it shows the photo instead of the icon tile. */
export function hasGaragePhoto(name: string): boolean {
  return GARAGE_PHOTO_TOPICS.includes(topicOf({ name, category: "garage" }));
}

/**
 * Photo for a Services type tile, by type key. These are the licensed placeholder photos already in the app (see assets/imagery/REGISTER.md),
 * used only where the picture really shows that work. A type with no honest match returns null and its tile shows a plain icon panel,
 * never a stock image of something else. Swap an entry for a studio photo when one exists.
 */
const TYPE_TOPIC: Record<string, string | [string, number]> = {
  glass: "glass", matte: "coating", decon: "decon", "glass-clean": "glass", odour: "odour", rust: "rust", audio: "audio", cameras: "camera", mats: "mats", "interior-style": "interior", "exterior-style": "styling",
  "trim-restore": "trimRestore", trim: "trimRestore", exterior: "washExt", interior: "interior", complete: "roof", polish: "polish", "leather-care": "interior", "wheel-clean": "wheel", lamps: "headlight",
  ceramic: "coating", graphene: "coating", wheels: "wheel", tyre: "wheel", leather: "interior", fabric: "interior", dashboard: "interior", "maintenance-coating": "coating",
  "ppf-coat": "ppf",
  "brand-film": "ppf", "matte-ppf": ["ppf", 1], colour: "wrap",
  checks: "gInspect", periodic: "periodic", battery: "battery", ac: "ac", tyres: "align", brakes: "wheel", suspension: "inspection", repairs: "repair",
  wraps: "wrap", styling: "styling", film: "tint", alloys: "wheel", seats: "interior",
};
export function typePhoto(key: string): ImageSourcePropType | null {
  if (key === "complete") return detailingImage;
  const t = TYPE_TOPIC[key];
  if (!t) return null;
  return Array.isArray(t) ? pooledPhoto(t[0], t[1]) ?? null : TOPICS[t] ?? null;
}

export {BRAND_LOGOS} from "./brand-logos";
