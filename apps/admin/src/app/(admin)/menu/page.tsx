"use client";

// Every page of the Office, by icon.
import { usePathname } from "next/navigation";
import { MenuGrid } from "../../../experience/StaffShell";
import { SECTIONS } from "../../../experience/nav";

export default function MenuPage() {
  return <div className="of-page"><h1 className="of-only-read">All pages</h1><MenuGrid sections={SECTIONS} pathname={usePathname() ?? "/menu"} /></div>;
}
