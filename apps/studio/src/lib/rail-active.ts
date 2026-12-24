// Screens with no side-rail entry of their own light up the page they belong to, so the rail never goes blank.
const PARENT: Record<string, string> = { jobs: "bays", walkin: "bays", memberships: "lookup", alerts: "index", pickups: "account", "service-quotes": "account", estimates: "account", "store-orders": "account" };
export const railActive = (name: string | undefined) => (name ? PARENT[name] ?? name : undefined);
