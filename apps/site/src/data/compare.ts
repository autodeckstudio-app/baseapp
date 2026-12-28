// The four protections next to each other, in one order everywhere. The first rows are the ones the app shows.
import { PROTECTION_ASKS, PROTECTION_LEVELS } from "../../../../packages/core/src/paint-protection";
export const WAYS = PROTECTION_LEVELS.map((l) => l.name);
export const COMPARE: ReadonlyArray<{ ask: string; says: string[] }> = [
  ...PROTECTION_ASKS.map((ask, i) => ({ ask, says: PROTECTION_LEVELS.map((l) => l.says[i]!) })),
  { ask: "How it goes on", says: ["Wiped on in thin layers", "One thick layer", "Sprayed, then left to dry", "Cut and laid by hand"] },
  { ask: "Pick it when", says: ["It parks outside", "More than ceramic, no film", "Curves, or you may take it off", "New car, highways"] },
];
