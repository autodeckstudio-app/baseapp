// Who is really on the app, and who only came to the studio (owner, 25 Dec 2026). A walk-in added with an email gets a
// login made for them, so having a login does not mean they ever opened the app. Signing in does.
import type { Customer } from "./types/customer.js";

type Who = Partial<Pick<Customer, "authUid" | "appSince">>;
/** True once the customer has signed in themselves. A record not checked yet counts by its login. */
export const onTheApp = (c: Who): boolean => (c.appSince === undefined ? Boolean(c.authUid) : c.appSince !== null);
export const customerKind = (c: Who): "App customer" | "Walk-in" => (onTheApp(c) ? "App customer" : "Walk-in");
