import React from "react";
import { describe, expect, it } from "vitest";
// @ts-expect-error workspace lacks react-dom server types
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { OfflineBanner } from "@autodeck/ui/native";

const setOnline = (on: boolean) => Object.defineProperty(globalThis.navigator, "onLine", { value: on, configurable: true });

describe("Studio says plainly when the internet drops", () => {
  it("shows the bar only while offline", () => {
    setOnline(false);
    const html = renderToStaticMarkup(<OfflineBanner message="No internet. Check-ups are kept on this phone; other updates wait until you reconnect." />);
    expect(html).toContain("offline-banner");
    expect(html).toContain("Check-ups are kept on this phone");
    setOnline(true);
    expect(renderToStaticMarkup(<OfflineBanner />)).toBe("");
  });
  it("is mounted once for every studio screen", () => {
    const layout = readFileSync(new URL("../app/_layout.tsx", import.meta.url), "utf8");
    expect(layout.match(/<OfflineBanner /g)?.length).toBe(1);
  });
});
