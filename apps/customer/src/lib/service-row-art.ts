// The small picture on a service row, for every area. Light copies of our own type illustrations, never a product
// photo and never proof of studio work. Protection products are left out on purpose: they show the product or its brand.
import { Asset } from "expo-asset";
import type { ImageSourcePropType } from "react-native";
import acCare from "../../assets/imagery/service-types/small/ac-care.webp";
import accessories from "../../assets/imagery/service-types/small/accessories.webp";
import assessment from "../../assets/imagery/service-types/small/assessment.webp";
import battery from "../../assets/imagery/service-types/small/battery.webp";
import brakes from "../../assets/imagery/service-types/small/brakes.webp";
import colourPpf from "../../assets/imagery/service-types/small/colour-ppf.webp";
import coolant from "../../assets/imagery/service-types/small/coolant.webp";
import filmAftercare from "../../assets/imagery/service-types/small/film-aftercare.webp";
import lights from "../../assets/imagery/service-types/small/lights-plastics.webp";
import oil from "../../assets/imagery/service-types/small/oil-filter.webp";
import sealant from "../../assets/imagery/service-types/small/paint-sealant.webp";
import tyres from "../../assets/imagery/service-types/small/tyres-rubber.webp";
import { catalogueAsset } from "./catalogue-assets";
import { serviceTypeImage } from "./service-type-images";
import type { ServiceHomeKey } from "@autodeck/core";

const uri = (v: ImageSourcePropType): string => typeof v === "string" ? v : typeof v === "number" ? Asset.fromModule(v).uri : Array.isArray(v) ? v[0]?.uri ?? "" : v.uri ?? "";
const small: Record<string, ImageSourcePropType> = {
  "Routine service": oil, "AC care": acCare, Brakes: brakes, "Battery & electrical": battery, Assessment: assessment, "Cooling system": coolant,
  "Tyres & rubber": tyres, "Lights & plastics": lights, "Film aftercare": filmAftercare, "Paint sealant": sealant, "Colour PPF": colourPpf, "Accessories & styling": accessories,
};

export function serviceRowArt(id: string, home: ServiceHomeKey, family: string): string | null {
  if (home === "paint") return null;
  const own = catalogueAsset({ id });
  return uri((own && !own.product ? own.thumbnail : undefined) ?? small[family] ?? serviceTypeImage(home, family)) || null;
}
