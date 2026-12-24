import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { StaffShell } from "./StaffShell";

vi.mock("next/link", () => ({ default: ({ children, ...props }: { children?: unknown }) => React.createElement("a", props, children as never) }));
vi.mock("./PushAlertsButton", () => ({ PushAlertsButton: () => null }));
vi.mock("./FindPanel", () => ({ FindPanel: () => null }));
vi.mock("../lib/push", () => ({ pushState: () => "unavailable", syncPushRegistration: async () => undefined }));

const page = (pathname: string) => renderToStaticMarkup(<StaffShell pathname={pathname} office role="admin" who="Owner" home="/dashboard" onSignOut={() => undefined}><p>page</p></StaffShell>);
const tab = (html: string) => html.match(/<a[^>]*class="of-tab"[^>]*aria-current="page"[^>]*>/)?.[0] ?? "";

it("shows five icons that say their name to a screen reader, on every page", () => {
  const html = page("/dashboard");
  for (const name of ["Today", "Cars", "People", "Money", "Shop"]) expect(html).toContain(`class="of-tab" aria-label="${name}"`);
  expect(html.match(/class="of-tab"/g)).toHaveLength(5);
  for (const name of ["Find anything", "You", "Add something new"]) expect(html).toContain(`aria-label="${name}"`);
});
it("lights the icon and the page name for pages inside it, merged pages included", () => {
  expect(tab(page("/invoices/past"))).toContain('aria-label="Money"');
  expect(tab(page("/store-orders"))).toContain('aria-label="Shop"');
  expect(page("/customers/c1")).toMatch(/class="of-chip" aria-current="page">Customers</);
});
it("lights nothing on a page that belongs to no icon", () => {
  const html = page("/menu");
  expect(tab(html)).toBe("");
  expect(html).not.toContain("of-lamp");
});
