// Screens merged in the owner-approved cleanup (23 Dec 2026): each pair shows a
// small switch under its title, and the Me screen lists one row per pair.
export type ScreenView = { route: string; label: string };
export const VIEW_GROUPS = {
  comingIn: [{ route: "/(tabs)/expected", label: "Coming in" }, { route: "/(tabs)/calendar", label: "Later days" }],
  quotes: [{ route: "/(tabs)/service-quotes", label: "Waiting for a price" }, { route: "/(tabs)/estimates", label: "Estimates" }],
  counter: [{ route: "/(tabs)/store-orders", label: "Store orders" }, { route: "/(tabs)/gift-check", label: "Gift check" }],
} as const satisfies Record<string, readonly ScreenView[]>;
export type ViewGroup = keyof typeof VIEW_GROUPS;
