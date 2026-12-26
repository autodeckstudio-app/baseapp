import { describe, expect, it } from "vitest";
import { daysLeftLabel, docSaveErrorMessage, numberClash, numberKey, paperName } from "./documents";
const d = (id: string, o: Record<string, unknown> = {}) => ({ id, kind: "INSURANCE", reference: `R${id}`, expiresOn: null as string | null, days: null as number | null, ...o });
describe("documents helpers", () => {
  it("OTHER shows its name; an old OTHER without a name still renders", () => {
    expect(paperName({ kind: "OTHER", title: " Warranty card " })).toBe("Warranty card");
    expect(paperName({ kind: "OTHER" })).toBe("Other");
    expect(paperName({ kind: "RC", title: "ignored" })).toBe("Registration Certificate");
  });
  it("number match ignores case and spaces, spans every car, never flags the edited paper, ignores replaced RCs", () => {
    const all = [d("a", { reference: "gj 01 ab 1234" }), d("b", { reference: "POL9", supersededAt: "2026-01-01" })];
    expect(numberKey("gj01ab 1234")).toBe("GJ01AB1234");
    expect(numberClash(all, "GJ01AB1234")).toMatch(/already saved/);
    expect(numberClash(all, "GJ01AB1234", "a")).toBeNull();
    expect(numberClash(all, "POL9")).toBeNull();
    expect(numberClash(all, "  ")).toBeNull();
  });
  it("days-left labels", () => {
    expect(daysLeftLabel(-3)).toBe("Expired");
    expect(daysLeftLabel(0)).toBe("Expires today");
    expect(daysLeftLabel(1)).toBe("1 day left");
    expect(daysLeftLabel(12)).toBe("12 days left");
  });
  });

describe("docSaveErrorMessage", () => {
  it("translates raw network TypeErrors into safe-retry copy, keeps known and genuine messages", () => {
    expect(docSaveErrorMessage(new TypeError("Failed to fetch"))).toBe("Couldn't confirm the save. Check your documents, then retry if it isn't there.");
    expect(docSaveErrorMessage(new TypeError("Load failed"))).toContain("Check your documents");
    expect(docSaveErrorMessage(new Error("Network request failed"))).toContain("Check your documents");
    expect(docSaveErrorMessage(new Error("This number is already saved on one of your documents."))).toBe("This number is already saved on one of your documents.");
    expect(docSaveErrorMessage(new Error("Saved, but the photo did not upload (403)."))).toBe("Saved, but the photo did not upload (403).");
    expect(docSaveErrorMessage(new Error("permission-denied: not yours"))).toBe("permission-denied: not yours");
    expect(docSaveErrorMessage("weird")).toBe("Could not save the document.");
  });
});
