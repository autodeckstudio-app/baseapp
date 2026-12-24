"use client";

// /menu: the same grouped page list as the Menu sheet, as a real page so the link never 404s.
import { usePathname } from "next/navigation";
import { MenuGrid } from "../../../experience/StaffShell";
import { PageHead } from "../../../experience/Office";
import { SECTIONS } from "../../../experience/nav";

export default function MenuPage() {
  const pathname = usePathname() ?? "/menu";
  return (
    <div className="ax-page ax-menu-page">
      <PageHead eyebrow="AutoDeck" title="All pages" />
      <MenuGrid sections={SECTIONS} pathname={pathname} />
    </div>
  );
}
