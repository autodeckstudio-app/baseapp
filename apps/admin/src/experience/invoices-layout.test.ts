import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(p, "utf8");

describe("invoices list: the Issued badge and the amount can never overlap", () => {
  const views = read("src/experience/OfficeViews.tsx");
  const css = read("src/experience/shell.css");
  const narrow = css.slice(css.indexOf("@media (max-width: 860px)"));
  it("the invoices list opts into its own narrow layout", () => {
    expect(views).toContain('listClassName="ax-list--invoices"');
    expect(read("src/experience/Office.tsx")).toContain("listClassName?: string");
  });
  it("on narrow screens the amount sits top right and the badge bottom right, on separate lines", () => {
    expect(narrow).toContain('.ax-list--invoices .ax-list-row > [data-col="total"], .ax-shell .ax-list--money .ax-list-row > [data-col="amt"] { grid-column: 2; grid-row: 1; justify-self: end; }');
    expect(narrow).toContain('.ax-list--invoices .ax-list-row > [data-col="status"], .ax-shell .ax-list--money .ax-list-row > [data-col="status"] { grid-column: 2; grid-row: 2; justify-self: end; }');
  });
  it("desktop status and total columns are unchanged", () => {
    expect(views).toContain('{ key: "status", head: "Status", width: "110px", cell: (i) => <StatusBadge label={i.status} /> }');
    expect(views).toContain('{ key: "total", head: "Total", kind: "data", align: "end", width: "120px", cell: (i) => formatPaise(i.total) }');
  });
});

it("invoice issue status is never presented as evidence of unpaid debt", () => {
 const views=read("src/experience/OfficeViews.tsx");
 const invoices=views.slice(views.indexOf("export function InvoicesView"),views.indexOf("export function AuditView"));
 expect(invoices).toContain("label: `${issued.length} issued`");
 expect(invoices).not.toMatch(/unpaid|outstanding/);
});
