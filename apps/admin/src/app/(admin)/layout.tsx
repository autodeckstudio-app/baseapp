"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAdminAuth } from "../../lib/auth-context";
import { clearReturning, notePageView, replaceWithoutCounting } from "../../lib/go-back";
import { BOOKINGS_VIEW_KEY, dropListView, viewStillRelevant } from "../../lib/list-view-state";
import { loadCarList } from "../../lib/car-list";
import { canSeeOffice, canVisit, homeFor } from "../../lib/staff-access";
import { Ambient } from "../../experience/Ambient";
import { StaffShell } from "../../experience/StaffShell";
import { ContractUpdateNotice } from "../../experience/ContractUpdateNotice";
import { OfflineNotice } from "../../experience/OfflineNotice";
import "../../experience/shell.css";

// Admin host requires the owner's Admin session.
// Studio staff use the separate Studio app, including when an old Admin tab returns to focus.

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, claims, loading, signOut } = useAdminAuth();
  const router = useRouter();
  const pathname = usePathname() ?? "/";

  useEffect(() => { notePageView(); if (!viewStillRelevant(pathname)) { dropListView(BOOKINGS_VIEW_KEY); clearReturning(); } }, [pathname]);

  const known = Boolean(claims);
  useEffect(() => { if (known) void loadCarList(); }, [known]);

  useEffect(() => {
    if (loading) return;
    if (!user || !claims) {
      router.replace("/login");
    } else if (!canVisit(claims.role, pathname)) {
      replaceWithoutCounting(router, homeFor(claims.role));
    }
  }, [loading, user, claims, pathname, router]);

  if (loading) {
    return (
      <div className="ax-shell">
        <Ambient>
          <p className="ax-label" style={{ padding: "var(--ad-space-section)" }} role="status">
            Loading…
          </p>
        </Ambient>
      </div>
    );
  }
  if (!user || !claims || !canVisit(claims.role, pathname)) return null;
  const office = canSeeOffice(claims.role);
  const who = user.displayName || user.email || "Signed in";

  return (
    <StaffShell
      pathname={pathname}
      office={office}
      role={claims.role}
      who={who}
      home={homeFor(claims.role)}
      onSignOut={() => void signOut()}
    >
      <OfflineNotice />
      <ContractUpdateNotice />
      {children}
    </StaffShell>
  );
}
