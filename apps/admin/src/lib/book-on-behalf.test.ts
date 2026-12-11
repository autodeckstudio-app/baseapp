import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BOOK_ON_BEHALF_NOTE_LABEL } from "./book-on-behalf";

describe("Book on behalf note label (QA-03)", () => {
  it("tells the office the customer will see the note", () => {
    expect(BOOK_ON_BEHALF_NOTE_LABEL).toBe("Note for the customer (they will see this)");
    expect(BOOK_ON_BEHALF_NOTE_LABEL).not.toMatch(/[—–]/);
  });
  it("the Book on behalf page uses that label, not the old optional-note label", () => {
    const page = readFileSync(join(__dirname, "../app/(admin)/customers/[id]/book/page.tsx"), "utf8");
    expect(page).toContain("{BOOK_ON_BEHALF_NOTE_LABEL}");
    expect(page).not.toContain("Note (optional)");
  });
});
