"use client";

// The Office frame: five icons, and Find, Add and You on every page. Holds no
// auth state; the (admin) layout decides who may see what and passes it in.
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { LOGO_MARK_SVG, logoDataUri } from "@autodeck/ui/theme";
import { PushAlertsButton } from "./PushAlertsButton";
import { OfficeIcon } from "./OfficeIcon";
import { SidePanel } from "./SidePanel";
import { FindPanel } from "./FindPanel";
import { Row, Rows, Sec } from "./office-kit";
import { SECTIONS, activeView, itemActive } from "./nav";
import { pushState, syncPushRegistration } from "../lib/push";
import "./shell.css";
import "./float.css";
import "./orizon.css";
import "./canvas.css";
import "./shell-v2.css";
import "./polish.css";
import "./actions.css";
import "./brief.css";
import "./redesign.css";
import "./audit.css";
import "./dashboard.css";
import "./views.css";
import "./frame.css";

/** Everything the owner can start from any page. */
const ADD = [
  { href: "/bookings/new", title: "Booking", sub: "For someone who called" },
  { href: "/store?sell=1", title: "Sale at the counter", sub: "Shelf items" },
  { href: "/payments?add=out", title: "Money out", sub: "What you spent" },
  { href: "/invoices/past", title: "Past bill", sub: "From before the app" },
  { href: "/offers?add=story", title: "Story", sub: "On the customer Home" },
] as const;

/** Every page, by icon. Find opens it for a page whose name is not remembered. */
export function MenuGrid({ sections, pathname }: { sections: typeof SECTIONS; pathname: string }) {
  return (
    <div className="of-pages">
      {sections.map((s) => (
        <Sec key={s.key} title={s.label}>
          <Rows>{s.links.map((l) => <Row key={l.href} href={l.href} title={l.label} end={itemActive(pathname, l) ? "Here" : "Open"} tone={itemActive(pathname, l) ? "plain" : "act"} />)}</Rows>
        </Sec>
      ))}
    </div>
  );
}

export interface StaffShellProps {
  pathname: string;
  office: boolean;
  role: string;
  who: string;
  home: string;
  onSignOut: () => void;
  children?: ReactNode;
}

/** Pages already in the new look; the rest still need the older styles around them. */
const REBUILT = new Set(["/dashboard", "/jobs", "/coming-in", "/customers", "/staff", "/payments", "/reports", "/invoices", "/services", "/store", "/offers", "/cars", "/studio", "/audit", "/garage-prices", "/pickups", "/reviews", "/office-requests", "/bookings"]);

type Open = "find" | "add" | "you" | null;

export function StaffShell({ pathname, office, role, who, home, onSignOut, children }: StaffShellProps) {
  const [open, setOpen] = useState<Open>(null);
  const shut = () => setOpen(null);
  // Alerts register on every visit; a small dot on You shows they are not on yet on this device.
  const [alertsOff, setAlertsOff] = useState(false);
  useEffect(() => { void syncPushRegistration(); }, []);
  useEffect(() => { setAlertsOff(pushState() === "prompt"); }, [open]);
  // A panel closes as soon as a page is chosen (the route changes).
  useEffect(() => { setOpen(null); }, [pathname]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen("find"); } };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const sections = SECTIONS.map((s) => ({ ...s, links: s.links.filter((l) => office || !l.office) })).filter((s) => s.links.length > 0);
  const at = sections.findIndex((s) => s.links.some((l) => itemActive(pathname, l)));
  const section = sections[at];
  const item = section?.links.find((l) => itemActive(pathname, l));
  const viewNow = item ? activeView(pathname, item) : undefined;

  // On a phone the open page's name can sit past the edge of the row; bring it in without moving the page.
  const chips = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = chips.current, now = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && now) row.scrollLeft = now.offsetLeft - 16;
  }, [item?.href]);

  return (
    <div className="of-app" data-band={pathname === "/dashboard" || undefined}>
      <main className="of-main" id="office-page">
        <header className="of-bar">
          <Link href={home} className="of-logo" aria-label="AutoDeck, first page"><img src={logoDataUri(LOGO_MARK_SVG)} alt="" /></Link>
          {section && section.links.length > 1 ? (
            <nav key={section.key} ref={chips} className="of-chips" aria-label={section.label}>
              {section.links.map((l) => <Link key={l.href} href={l.href} className="of-chip" aria-current={l === item ? "page" : undefined}>{l.label}</Link>)}
            </nav>
          ) : <span className="of-chips" />}
          <div className="of-tools">
            <button type="button" className="of-round" aria-label="Find anything" title="Find" onClick={() => setOpen("find")}><OfficeIcon name="find" size={21} /></button>
            <button type="button" className="of-round" aria-label={alertsOff ? "You, alerts are off" : "You"} title={who} onClick={() => setOpen("you")}><OfficeIcon name="you" size={21} />{alertsOff ? <i className="of-dot" /> : null}</button>
            <button type="button" className="of-round of-round--main" aria-label="Add something new" title="Add" onClick={() => setOpen("add")}><OfficeIcon name="plus" size={21} /></button>
          </div>
        </header>
        {REBUILT.has(pathname) ? children : (
        <div className="ax-shell"><div className="ax-shell-frame"><div className="ax-main">
          {item?.views && viewNow ? (
            <nav className="ax-views" aria-label={`${item.label} views`}>
              {item.views.map((v) => <Link key={v.href} href={v.href} className="ax-view" aria-current={viewNow === v.href ? "page" : undefined}>{v.label}</Link>)}
            </nav>
          ) : null}
          {children}
        </div></div></div>
        )}
      </main>
      <nav className="of-nav" aria-label="Main">
        {at >= 0 ? <span className="of-lamp" data-at={at} aria-hidden="true" /> : null}
        {sections.map((s, i) => (
          <Link key={s.key} href={s.links[0]!.href} className="of-tab" aria-label={s.label} aria-current={i === at ? "page" : undefined}>
            <OfficeIcon name={s.icon} />
            <span className="of-tip" aria-hidden="true">{s.label}</span>
          </Link>
        ))}
      </nav>
      <FindPanel open={open === "find"} onClose={shut} />
      <SidePanel open={open === "add"} title="Add" onClose={shut}>
        <Rows>{ADD.map((a) => <Row key={a.href} href={a.href} onPress={shut} title={a.title} sub={a.sub} end="Add" />)}</Rows>
      </SidePanel>
      <SidePanel open={open === "you"} title={who} sub={role === "admin" ? "Owner" : "Staff"} onClose={shut}>
        <div className="of-alerts"><PushAlertsButton /></div>
        <Rows><Row onPress={onSignOut} title="Sign out" sub="On this device" /></Rows>
      </SidePanel>
    </div>
  );
}
