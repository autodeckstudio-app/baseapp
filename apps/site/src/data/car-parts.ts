// Home asks one question: what does your car need? You answer by touching the part. Each part lists what people notice,
// in their words, and the kind of work that answers it. Prices and what is on offer come from the live menu.
import type { ServiceKind } from "../../../../packages/core/src/service-map";
import type { CarPart } from "../../../../packages/core/src/car-parts";

export type PartKey = CarPart | "whole";
export interface Trouble { notice: string; kind: ServiceKind }
export const PARTS: ReadonlyArray<{ key: PartKey; name: string; ask: string; troubles: Trouble[] }> = [
  { key: "paint", name: "Paint", ask: "What is wrong with the paint?", troubles: [
    { notice: "Stones chip it", kind: "film" },
    { notice: "Dirt sticks and the shine is gone", kind: "ceramic" },
    { notice: "I want another colour", kind: "colour-film" },
  ] },
  { key: "glass", name: "Glass", ask: "What is wrong with the glass?", troubles: [
    { notice: "The sun heats the cabin", kind: "tint" },
    { notice: "Rain blurs the view", kind: "glass" },
  ] },
  { key: "cabin", name: "Cabin", ask: "What is wrong inside?", troubles: [
    { notice: "Stains, dust or a smell", kind: "inside" },
    { notice: "Spills soak into the seats", kind: "fabric" },
    { notice: "Leather looks tired", kind: "leather" },
  ] },
  { key: "wheels", name: "Wheels", ask: "What is wrong with the wheels?", troubles: [
    { notice: "Brake dust keeps coming back", kind: "wheels" },
    { notice: "Tyres look grey", kind: "tyres" },
    { notice: "It pulls to one side", kind: "repair" },
  ] },
  { key: "engine", name: "Front", ask: "What is wrong up front?", troubles: [
    { notice: "A sound, a warning light, a weak AC", kind: "repair" },
    { notice: "Headlights are cloudy", kind: "lights" },
  ] },
  { key: "whole", name: "Whole car", ask: "What does the whole car need?", troubles: [
    { notice: "It is dusty", kind: "wash" },
    { notice: "I want it like new, in and out", kind: "full-detail" },
  ] },
];
