import { describe, it, expect } from "vitest";
import { APP_PAGES, forgivingSearch, searchItems, type SearchItem } from "./app-search";

const items: SearchItem[] = [
  { kind: "service", id: "ppf", title: "Paint protection film", detail: "Protection", words: "ppf", href: "/x" },
  { kind: "service", id: "foam", title: "Foam wash", detail: "Washing", words: "", href: "/x" },
  { kind: "store", id: "scent", title: "Studio scent No. 1", detail: "Scent", words: "", href: "/x" },
  ...APP_PAGES,
];

describe("searchItems", () => {
  it("needs two letters, matches every word, and ranks title starts first", () => {
    expect(searchItems(items, "w")).toEqual([]);
    expect(searchItems(items, "wash").map((i) => i.id)).toEqual(["foam", "club"]);
    expect(searchItems(items, "ppf").map((i) => i.id)).toEqual(["ppf"]);
    expect(searchItems(items, "protection film")[0]!.id).toBe("ppf");
  });
  it("finds pages by everyday words, ignoring case and punctuation", () => {
    expect(searchItems(items, "INVOICE").map((i) => i.id)).toContain("bookings");
    expect(searchItems(items, "check-up").map((i) => i.id)).toContain("garage");
    expect(searchItems(items, "scent").map((i) => i.id)[0]).toBe("scent");
  });
});

describe("forgivingSearch", () => {
  it("shows the closest word when the typed one finds nothing, and says so", () => {
    expect(forgivingSearch(items, "protecton")).toMatchObject({ showing: "protection" });
    expect(forgivingSearch(items, "protecton").results[0]!.id).toBe("ppf");
  });
  it("says nothing when the word was right or is not close to anything", () => {
    expect(forgivingSearch(items, "wash").showing).toBeNull();
    expect(forgivingSearch(items, "helicopter")).toEqual({ results: [], showing: null });
  });
});
